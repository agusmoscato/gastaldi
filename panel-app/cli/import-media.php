<?php
/**
 * Importa fotos ya elegidas al panel, por SSH (o local), y las asigna a su rubro o producto. Uso:
 *   php import-media.php /ruta/a/fotos [--dry-run] [--force] [--seleccion=/ruta/SELECCION.json]
 * Estructura esperada (la misma que media-raw/fotos del repo):
 *   rubros/<slug-del-rubro>.jpg     (+ opcional rubros/<slug>.alt.txt con la descripción de la foto)
 *   productos/<id-del-producto>.jpg (+ .alt.txt)
 *   galeria/*.jpg  → Inicio, galería «Conocé el corralón» (en orden de nombre)
 *   dron/*.jpg     → Nosotros, fotos aéreas (las 3 primeras) y la primera también de fondo en la franja «Ruta 7 km 98» de Inicio
 *   local/, deposito/ → Nosotros, foto del local y del depósito (la primera)
 *   laser/, cta/   → Inicio, foto del corte láser y del cierre (la primera)
 *   equipo/*.jpg   → Nosotros, el equipo
 * - Los videos NO se importan: la web sigue con los ya procesados (public/media/video-*) hasta que el cliente suba uno desde el panel.
 * - En Inicio y Nosotros solo se completa lo que todavía no tiene fotos propias (con --force se reemplaza).
 * - Texto alternativo de cada foto, en este orden: <foto>.alt.txt → SELECCION.json (por carpeta y nombre; por defecto el que está
 *   junto a la carpeta de fotos) → el alt que ya publica la web (content/media.generated.json). Si no hay ninguno queda vacío y la
 *   foto se marca «Revisar: falta la descripción» en el panel (aviso en el inicio del panel y en la foto).
 * - Cada foto pasa por el mismo proceso que una subida (orientación, máx. 3000 px, sin metadatos).
 * - No se importa dos veces la misma foto (se recuerda su huella). Sin --force no pisa una foto ya cargada en el panel.
 * - Antes de importar en producción: hacer el backup (ver README, «Backup antes de importar»).
 */
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
define('G_PANEL', true);
define('G_WEB', rtrim(getenv('GASTALDI_WEB') ?: dirname(__DIR__, 2) . '/../public_html', '/\\'));
require dirname(__DIR__) . '/core.php';
require dirname(__DIR__) . '/catalog.php';
require dirname(__DIR__) . '/pages_site.php';
date_default_timezone_set('America/Argentina/Buenos_Aires');
mb_internal_encoding('UTF-8');
ini_set('memory_limit', '768M');   // fotos originales de hasta ~25 MP (desde el navegador ya llegan achicadas a 3000 px)

$args = array_slice($argv, 1);
$dry = in_array('--dry-run', $args, true); $force = in_array('--force', $args, true);
$dir = rtrim((string)(array_values(array_filter($args, fn($a) => !str_starts_with($a, '--')))[0] ?? ''), '/\\');
$selFile = ''; foreach ($args as $a) if (str_starts_with($a, '--seleccion=')) $selFile = substr($a, 12);
if ($dir === '' || !is_dir($dir)) { fwrite(STDERR, "Uso: php import-media.php /ruta/a/fotos [--dry-run] [--force]\n"); exit(1); }

$who = ['id' => null, 'email' => 'importación (consola)'];
$n = ['ok' => 0, 'skip' => 0, 'err' => 0];
cat_ensure();
/** Registra el archivo como si se hubiera subido (o reusa el de una importación anterior). Devuelve el id. */
function imp_media(string $file, string $alt, string $by): string {
  $sha = hash_file('sha256', $file);
  $prev = p_db()->query("SELECT v FROM meta WHERE k=" . p_db()->quote("import:$sha"))->fetchColumn();
  if ($prev && pm_row((string)$prev)) return (string)$prev;
  $tmp = pm_dir('tmp') . '/import-' . bin2hex(random_bytes(6));
  copy($file, $tmp);
  $m = pm_register($tmp, basename($file), false, $alt, $by);
  @unlink($tmp);
  p_db()->prepare('INSERT OR REPLACE INTO meta (k, v) VALUES (?,?)')->execute(["import:$sha", $m['id']]);
  return $m['id'];
}
/** Alts de SELECCION.json: [carpeta][nombre] => alt. */
function imp_seleccion(string $file): array {
  $j = is_file($file) ? json_decode((string)file_get_contents($file), true) : null; $out = [];
  if (!is_array($j)) return $out;
  foreach (['frames', 'fotos'] as $k) foreach ((array)($j[$k] ?? []) as $e) if (is_array($e) && !empty($e['dest']) && !empty($e['name']) && trim((string)($e['alt'] ?? '')) !== '') $out[strtolower((string)$e['dest'])][strtolower((string)$e['name'])] = trim((string)$e['alt']);
  return $out;
}
/** Alts que ya publica la web (npm run media): [carpeta][nombre] => alt. */
function imp_site_alts(): array {
  $m = p_seed('media.generated.json') ?? []; $out = [];
  foreach ((array)($m['fotos'] ?? []) as $g => $list) foreach ((array)$list as $img) if (!empty($img['alt'])) $out[strtolower($g)][strtolower(basename((string)$img['base']))] = (string)$img['alt'];
  foreach (['rubros', 'productos'] as $g) foreach ((array)($m[$g] ?? []) as $k => $img) if (!empty($img['alt'])) $out[$g][strtolower((string)$k)] = (string)$img['alt'];
  return $out;
}
$SEL = imp_seleccion($selFile !== '' ? $selFile : dirname($dir) . '/SELECCION.json'); $SITE_ALTS = imp_site_alts(); $REVISAR = [];
/** Texto alternativo de una foto (ver el orden arriba). '' = no hay: queda para revisar. */
function imp_alt(string $file): string {
  global $SEL, $SITE_ALTS, $REVISAR;
  $f = preg_replace('/\.[^.]+$/', '.alt.txt', $file); $a = is_file($f) ? trim((string)file_get_contents($f)) : '';
  $g = strtolower(basename(dirname($file))); $n = strtolower(pathinfo($file, PATHINFO_FILENAME));
  if ($a === '') $a = $SEL[$g][$n] ?? '';
  if ($a === '') $a = $SITE_ALTS[$g][$n] ?? '';
  if ($a === '') $REVISAR[] = "$g/" . basename($file);
  return mb_substr($a, 0, 140);
}
foreach (['rubros' => 'rubro', 'productos' => 'producto'] as $sub => $kind) {
  foreach (glob("$dir/$sub/*.{jpg,jpeg,JPG,JPEG,png,PNG,webp,WEBP}", GLOB_BRACE) ?: [] as $file) {
    $key = strtolower(pathinfo($file, PATHINFO_FILENAME));
    $row = $kind === 'rubro' ? (p_db()->query('SELECT * FROM rubros WHERE slug=' . p_db()->quote($key))->fetch() ?: null) : cat_producto($key);
    if (!$row) { echo "· $sub/" . basename($file) . ": no hay $kind con ese nombre, se saltea\n"; $n['skip']++; continue; }
    if (!empty($row['media_id']) && !$force) { echo "· $sub/" . basename($file) . ": «{$row['nombre']}» ya tiene foto en el panel (usá --force para reemplazarla)\n"; $n['skip']++; continue; }
    $alt = imp_alt($file);
    if ($dry) { echo "✔ (simulado) $sub/" . basename($file) . " → «{$row['nombre']}»" . ($alt !== '' ? " · alt: $alt" : '') . "\n"; $n['ok']++; continue; }
    try {
      $mid = imp_media($file, $alt, $who['email']);
      $set = ['media_id' => $mid, 'alt' => mb_substr($alt, 0, 140), 'updated_at' => time(), 'updated_by' => $who['email']];
      p_db()->prepare('UPDATE ' . ($kind === 'rubro' ? 'rubros' : 'productos') . ' SET media_id=?, alt=?, updated_at=?, updated_by=? WHERE id=?')->execute([...array_values($set), $row['id']]);
      p_audit("$kind.save", $row['nombre'] . ' (foto importada)', $who);
      echo "✔ $sub/" . basename($file) . " → «{$row['nombre']}»\n"; $n['ok']++;
    } catch (Throwable $e) { echo "✘ $sub/" . basename($file) . ': ' . $e->getMessage() . "\n"; $n['err']++; }
  }
}
/* ---------- Inicio y Nosotros ---------- */
// [carpeta, clave de contenido, campo, tipo (una|galeria), máximo, lleva alt (false = foto de fondo)]
$targets = [
  ['galeria', 'inicio.galeria', 'fotos', 'galeria', 30, true],
  ['dron', 'nosotros.fotos', 'aereas', 'galeria', 3, true],
  ['dron', 'inicio.ventana', 'imagen', 'una', 1, false],
  ['local', 'nosotros.fotos', 'local', 'una', 1, true],
  ['deposito', 'nosotros.fotos', 'deposito', 'una', 1, true],
  ['laser', 'inicio.laser', 'imagen', 'una', 1, true],
  ['cta', 'inicio.cta', 'imagen', 'una', 1, false],
  ['equipo', 'nosotros.equipo', 'fotos', 'galeria', 12, true],
];
foreach ($targets as [$sub, $key, $field, $type, $max, $withAlt]) {
  $files = glob("$dir/$sub/*.{jpg,jpeg,JPG,JPEG,png,PNG,webp,WEBP}", GLOB_BRACE) ?: [];
  sort($files, SORT_NATURAL | SORT_FLAG_CASE);
  $files = array_slice($files, 0, $max);
  if (!$files) continue;
  $val = p_content_get($key); $val = is_array($val) ? $val : [];
  if (!empty($val[$field]) && !$force) { echo "· $sub → $key.$field: ya tiene fotos propias en el panel (usá --force para reemplazarlas)\n"; $n['skip'] += count($files); continue; }
  if ($dry) { echo "✔ (simulado) $sub (" . count($files) . ") → $key.$field\n"; $n['ok'] += count($files); continue; }
  try {
    $refs = [];
    foreach ($files as $f) { $alt = $withAlt ? imp_alt($f) : ''; $id = imp_media($f, $alt, $who['email']); $refs[] = $withAlt && $alt !== '' ? ['media' => $id, 'alt' => $alt] : ['media' => $id]; }
    $val[$field] = $type === 'una' ? $refs[0] : $refs;
    p_content_save($key, $val, 'Fotos importadas');
    p_audit('content.save', "$key.$field (fotos importadas)", $who);
    echo "✔ $sub (" . count($files) . ") → $key.$field\n"; $n['ok'] += count($files);
  } catch (Throwable $e) { echo "✘ $sub → $key.$field: " . $e->getMessage() . "\n"; $n['err']++; }
}

if ($REVISAR) echo "\n⚠ Sin descripción (quedan marcadas «Revisar» en el panel): " . implode(', ', array_unique($REVISAR)) . "\n";
echo "\nImportadas: {$n['ok']} · salteadas: {$n['skip']} · con error: {$n['err']}" . ($dry ? ' (simulación: no se cambió nada)' : '') . "\n";
exit($n['err'] ? 1 : 0);
