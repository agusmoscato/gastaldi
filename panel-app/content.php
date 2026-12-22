<?php
/**
 * Contenido editable: guardado en la base con sus últimas 10 versiones, valores iniciales (seed) y exportación
 * a content/data/*.json, que es lo que lee el build del sitio.
 */
declare(strict_types=1);
defined('G_PANEL') or exit;

const P_KEEP_VERSIONS = 10;
/** Claves que NO pasan por el build (tienen efecto inmediato): los mails de destino los lee directo el formulario PHP. */
const P_NO_PUBLISH = ['mails'];

/* ---------- Valores iniciales (copia de content/data/*.json que se despliega con el panel) ---------- */
function p_seed(string $file): mixed {
  static $c = [];
  if (!array_key_exists($file, $c)) {
    $f = P_APP . '/seed/' . $file;
    $c[$file] = is_file($f) ? json_decode((string)file_get_contents($f), true) : null;
  }
  return $c[$file];
}
/** Valor de fábrica de una clave del panel. */
function p_key_default(string $key): mixed {
  $site = p_seed('site.json') ?? [];
  return match ($key) {
    'site.direccion' => $site['direccion'] ?? [],
    'site.horarios' => ['general' => $site['horarios']['general'] ?? '', 'dias' => $site['horarios']['dias'] ?? []],
    'site.whatsapp' => $site['whatsapp'] ?? [],
    'site.redes' => ($site['redes'] ?? []) + ['googleBusinessUrl' => $site['googleBusinessUrl'] ?? ''],
    'site.aviso' => $site['aviso'] ?? [],
    'faq' => p_seed('faq.json') ?? [],
    'seo' => p_seed('seo.json') ?? [],
    'mails' => ['contacto' => '', 'mayoristas' => ''],   // vacío = se usa mail_to de config.php
    default => function_exists('ps_default') ? ps_default($key) : null,
  };
}

/* ---------- Lectura / escritura con versiones ---------- */
function p_content_get(string $key): mixed {
  $st = p_db()->prepare('SELECT value FROM content WHERE key=?');
  $st->execute([$key]);
  $v = $st->fetchColumn();
  return $v === false ? p_key_default($key) : json_decode((string)$v, true);
}
function p_content_updated(string $key): ?array {
  $st = p_db()->prepare('SELECT updated_at, updated_by FROM content WHERE key=?'); $st->execute([$key]);
  return $st->fetch() ?: null;
}
function p_content_save(string $key, mixed $value, string $note = ''): void {
  $db = p_db(); $u = p_user(); $json = json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES); $now = time(); $by = $u['email'] ?? '';
  $db->beginTransaction();
  $db->prepare('INSERT INTO content (key, value, updated_at, updated_by) VALUES (?,?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at, updated_by=excluded.updated_by')->execute([$key, $json, $now, $by]);
  $db->prepare('INSERT INTO content_versions (key, value, saved_at, saved_by, note) VALUES (?,?,?,?,?)')->execute([$key, $json, $now, $by, $note]);
  $db->prepare('DELETE FROM content_versions WHERE key=? AND id NOT IN (SELECT id FROM content_versions WHERE key=? ORDER BY id DESC LIMIT ' . P_KEEP_VERSIONS . ')')->execute([$key, $key]);
  $db->commit();
}
function p_content_versions(string $key): array {
  $st = p_db()->prepare('SELECT id, saved_at, saved_by, note FROM content_versions WHERE key=? ORDER BY id DESC'); $st->execute([$key]);
  return $st->fetchAll();
}
function p_content_version(string $key, int $id): mixed {
  $st = p_db()->prepare('SELECT value FROM content_versions WHERE key=? AND id=?'); $st->execute([$key, $id]);
  $v = $st->fetchColumn();
  return $v === false ? null : json_decode((string)$v, true);
}
/** Claves editadas desde la última publicación. */
function p_content_pending(): array {
  $pub = (int)(p_db()->query("SELECT v FROM meta WHERE k='published_at'")->fetchColumn() ?: 0);
  $st = p_db()->prepare('SELECT key FROM content WHERE updated_at > ? ORDER BY updated_at DESC'); $st->execute([$pub]);
  $keys = array_values(array_diff($st->fetchAll(PDO::FETCH_COLUMN), P_NO_PUBLISH));
  if (function_exists('cat_pending') && cat_pending()) $keys[] = 'catalogo';
  return $keys;
}

/* ---------- Horarios: de la grilla por día al texto y a los datos estructurados ---------- */
const P_DIAS = ['lunes' => ['Lunes', 'Monday'], 'martes' => ['Martes', 'Tuesday'], 'miercoles' => ['Miércoles', 'Wednesday'], 'jueves' => ['Jueves', 'Thursday'], 'viernes' => ['Viernes', 'Friday'], 'sabado' => ['Sábado', 'Saturday'], 'domingo' => ['Domingo', 'Sunday']];

function p_hora_corta(string $h): string { [$a, $b] = explode(':', $h); return (int)$a . ':' . $b; }
/** Grilla vacía: los 7 días cerrados. No se asume ningún día hasta que el cliente lo cargue. */
function p_horarios_vacios(): array { return array_map(fn($d) => ['dia' => $d, 'tramos' => []], array_keys(P_DIAS)); }

/** Agrupa días consecutivos con los mismos tramos. Devuelve ['resumen' => [['dias','horas']], 'schema' => [['dias'=>[Monday..],'abre','cierra']]]. */
function p_horarios_derive(array $dias): array {
  $byDay = [];
  foreach ($dias as $d) $byDay[$d['dia']] = array_values($d['tramos'] ?? []);
  $groups = []; $cur = null;
  foreach (array_keys(P_DIAS) as $k) {
    $t = $byDay[$k] ?? [];
    if (!$t) { $cur = null; continue; }
    $sig = json_encode($t);
    if ($cur !== null && $groups[$cur]['sig'] === $sig) $groups[$cur]['dias'][] = $k;
    else { $groups[] = ['sig' => $sig, 'dias' => [$k], 'tramos' => $t]; $cur = array_key_last($groups); }
  }
  $resumen = []; $schema = [];
  foreach ($groups as $g) {
    $n = count($g['dias']); $name = fn($k) => P_DIAS[$k][0];
    $label = $n === 1 ? $name($g['dias'][0]) : ($n === 2 ? $name($g['dias'][0]) . ' y ' . mb_strtolower($name($g['dias'][1])) : $name($g['dias'][0]) . ' a ' . mb_strtolower($name($g['dias'][$n - 1])));
    $resumen[] = ['dias' => $label, 'horas' => implode(' y ', array_map(fn($t) => p_hora_corta($t['abre']) . ' a ' . p_hora_corta($t['cierra']), $g['tramos'])) . ' hs'];
    foreach ($g['tramos'] as $t) $schema[] = ['dias' => array_map(fn($k) => P_DIAS[$k][1], $g['dias']), 'abre' => $t['abre'], 'cierra' => $t['cierra']];
  }
  return ['resumen' => $resumen, 'schema' => $schema];
}

/* ---------- Exportación: lo que lee el build (content/data/*.json) ---------- */
/** @return array<string,mixed> nombre de archivo => datos */
function p_export(): array {
  $site = p_seed('site.json') ?? [];
  $site['direccion'] = p_content_get('site.direccion');
  $h = p_content_get('site.horarios');
  $site['horarios'] = ['general' => (string)($h['general'] ?? ''), 'dias' => $h['dias'] ?? p_horarios_vacios()] + p_horarios_derive($h['dias'] ?? []);
  $site['whatsapp'] = p_content_get('site.whatsapp');
  $redes = p_content_get('site.redes');
  $site['googleBusinessUrl'] = (string)($redes['googleBusinessUrl'] ?? ''); unset($redes['googleBusinessUrl']);
  $site['redes'] = $redes;
  $site['aviso'] = p_content_get('site.aviso');
  $out = ['site.json' => $site, 'faq.json' => p_content_get('faq'), 'seo.json' => p_content_get('seo')] + (function_exists('cat_export') ? cat_export() : []);
  if (function_exists('ps_export')) {   // Inicio y Nosotros: sus fotos y videos se suman a la lista que procesa el build
    [$files, $imgs, $videos, $crops] = ps_export();
    $media = $out['panel-media.json'] ?? []; $have = array_flip(array_column($media, 'id'));
    foreach ($imgs as $m) if (!isset($have[$m['id']])) $media[] = ['id' => $m['id'], 'ext' => $m['ext'], 'w' => (int)$m['w'], 'h' => (int)$m['h'], 'sha256' => $m['sha256'], 'status' => $m['status'], 'processed' => (bool)$m['processed']];
    foreach ($media as &$e) if (isset($crops[$e['id']])) $e['crops'] = $crops[$e['id']];   // recortes fijos (imagen para compartir 1200×630)
    unset($e);
    usort($media, fn($a, $b) => strcmp($a['id'], $b['id']));
    $out = $files + $out; $out['panel-media.json'] = array_merge($media, $videos);
  }
  return $out;
}
function p_export_to(string $dir): array {
  if (!is_dir($dir) && !@mkdir($dir, 0750, true)) throw new RuntimeException("No se pudo crear $dir");
  $written = [];
  foreach (p_export() as $file => $data) {
    $path = rtrim($dir, '/\\') . '/' . $file;
    file_put_contents($path, json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT) . "\n");
    $written[] = $file;
  }
  return $written;
}
