<?php
/**
 * Importa fotos ya elegidas al panel, por SSH (o local), y las asigna a su rubro o producto. Uso:
 *   php import-media.php /ruta/a/fotos [--dry-run] [--force]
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
function imp_alt(string $file, string $def): string { $f = preg_replace('/\.[^.]+$/', '.alt.txt', $file); $a = is_file($f) ? trim((string)file_get_contents($f)) : ''; return mb_substr($a !== '' ? $a : $def, 0, 140); }
foreach (['rubros' => 'rubro', 'productos' => 'producto'] as $sub => $kind) {
  foreach (glob("$dir/$sub/*.{jpg,jpeg,JPG,JPEG,png,PNG,webp,WEBP}", GLOB_BRACE) ?: [] as $file) {
    $key = strtolower(pathinfo($file, PATHINFO_FILENAME));
    $row = $kind === 'rubro' ? (p_db()->query('SELECT * FROM rubros WHERE slug=' . p_db()->quote($key))->fetch() ?: null) : cat_producto($key);
    if (!$row) { echo "· $sub/" . basename($file) . ": no hay $kind con ese nombre, se saltea\n"; $n['skip']++; continue; }
    if (!empty($row['media_id']) && !$force) { echo "· $sub/" . basename($file) . ": «{$row['nombre']}» ya tiene foto en el panel (usá --force para reemplazarla)\n"; $n['skip']++; continue; }
    $altFile = preg_replace('/\.[^.]+$/', '.alt.txt', $file);
    $alt = is_file($altFile) ? trim((string)file_get_contents($altFile)) : '';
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
// [carpeta, clave de contenido, campo, tipo (una|galeria), máximo, alt por defecto (null = foto de fondo, sin alt)]
$targets = [
  ['galeria', 'inicio.galeria', 'fotos', 'galeria', 30, 'Foto del corralón Gastaldi'],
  ['dron', 'nosotros.fotos', 'aereas', 'galeria', 3, 'Vista aérea de Gastaldi'],
  ['dron', 'inicio.ventana', 'imagen', 'una', 1, null],
  ['local', 'nosotros.fotos', 'local', 'una', 1, 'El local de Gastaldi'],
  ['deposito', 'nosotros.fotos', 'deposito', 'una', 1, 'El depósito de Gastaldi'],
  ['laser', 'inicio.laser', 'imagen', 'una', 1, 'Chapa decorativa calada'],
  ['cta', 'inicio.cta', 'imagen', 'una', 1, null],
  ['equipo', 'nosotros.equipo', 'fotos', 'galeria', 12, 'El equipo de Gastaldi'],
];
foreach ($targets as [$sub, $key, $field, $type, $max, $defAlt]) {
  $files = glob("$dir/$sub/*.{jpg,jpeg,JPG,JPEG,png,PNG,webp,WEBP}", GLOB_BRACE) ?: [];
  sort($files, SORT_NATURAL | SORT_FLAG_CASE);
  $files = array_slice($files, 0, $max);
  if (!$files) continue;
  $val = p_content_get($key); $val = is_array($val) ? $val : [];
  if (!empty($val[$field]) && !$force) { echo "· $sub → $key.$field: ya tiene fotos propias en el panel (usá --force para reemplazarlas)\n"; $n['skip'] += count($files); continue; }
  if ($dry) { echo "✔ (simulado) $sub (" . count($files) . ") → $key.$field\n"; $n['ok'] += count($files); continue; }
  try {
    $refs = [];
    foreach ($files as $f) { $alt = $defAlt === null ? '' : imp_alt($f, $defAlt); $id = imp_media($f, $alt, $who['email']); $refs[] = $defAlt === null ? ['media' => $id] : ['media' => $id, 'alt' => $alt]; }
    $val[$field] = $type === 'una' ? $refs[0] : $refs;
    p_content_save($key, $val, 'Fotos importadas');
    p_audit('content.save', "$key.$field (fotos importadas)", $who);
    echo "✔ $sub (" . count($files) . ") → $key.$field\n"; $n['ok'] += count($files);
  } catch (Throwable $e) { echo "✘ $sub → $key.$field: " . $e->getMessage() . "\n"; $n['err']++; }
}

echo "\nImportadas: {$n['ok']} · salteadas: {$n['skip']} · con error: {$n['err']}" . ($dry ? ' (simulación: no se cambió nada)' : '') . "\n";
exit($n['err'] ? 1 : 0);
