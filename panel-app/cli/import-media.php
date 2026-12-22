<?php
/**
 * Importa fotos ya elegidas al panel, por SSH (o local), y las asigna a su rubro o producto. Uso:
 *   php import-media.php /ruta/a/fotos [--dry-run] [--force]
 * Estructura esperada (la misma que media-raw/fotos del repo):
 *   rubros/<slug-del-rubro>.jpg     (+ opcional rubros/<slug>.alt.txt con la descripción de la foto)
 *   productos/<id-del-producto>.jpg (+ .alt.txt)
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
date_default_timezone_set('America/Argentina/Buenos_Aires');
mb_internal_encoding('UTF-8');

$args = array_slice($argv, 1);
$dry = in_array('--dry-run', $args, true); $force = in_array('--force', $args, true);
$dir = rtrim((string)(array_values(array_filter($args, fn($a) => !str_starts_with($a, '--')))[0] ?? ''), '/\\');
if ($dir === '' || !is_dir($dir)) { fwrite(STDERR, "Uso: php import-media.php /ruta/a/fotos [--dry-run] [--force]\n"); exit(1); }

$who = ['id' => null, 'email' => 'importación (consola)'];
$n = ['ok' => 0, 'skip' => 0, 'err' => 0];
cat_ensure();
foreach (['rubros' => 'rubro', 'productos' => 'producto'] as $sub => $kind) {
  foreach (glob("$dir/$sub/*.{jpg,jpeg,JPG,JPEG,png,PNG,webp,WEBP}", GLOB_BRACE) ?: [] as $file) {
    $key = strtolower(pathinfo($file, PATHINFO_FILENAME));
    $row = $kind === 'rubro' ? (p_db()->query('SELECT * FROM rubros WHERE slug=' . p_db()->quote($key))->fetch() ?: null) : cat_producto($key);
    if (!$row) { echo "· $sub/" . basename($file) . ": no hay $kind con ese nombre, se saltea\n"; $n['skip']++; continue; }
    if (!empty($row['media_id']) && !$force) { echo "· $sub/" . basename($file) . ": «{$row['nombre']}» ya tiene foto en el panel (usá --force para reemplazarla)\n"; $n['skip']++; continue; }
    $sha = hash_file('sha256', $file);
    $prev = p_db()->query("SELECT v FROM meta WHERE k=" . p_db()->quote("import:$sha"))->fetchColumn();
    $altFile = preg_replace('/\.[^.]+$/', '.alt.txt', $file);
    $alt = is_file($altFile) ? trim((string)file_get_contents($altFile)) : '';
    if ($dry) { echo "✔ (simulado) $sub/" . basename($file) . " → «{$row['nombre']}»" . ($alt !== '' ? " · alt: $alt" : '') . "\n"; $n['ok']++; continue; }
    try {
      if ($prev && pm_row((string)$prev)) $mid = (string)$prev;
      else {
        $tmp = pm_dir('tmp') . '/import-' . bin2hex(random_bytes(6));
        copy($file, $tmp);
        $m = pm_register($tmp, basename($file), false, $alt, $who['email']);
        @unlink($tmp);
        $mid = $m['id'];
        p_db()->prepare('INSERT OR REPLACE INTO meta (k, v) VALUES (?,?)')->execute(["import:$sha", $mid]);
      }
      $set = ['media_id' => $mid, 'alt' => mb_substr($alt, 0, 140), 'updated_at' => time(), 'updated_by' => $who['email']];
      p_db()->prepare('UPDATE ' . ($kind === 'rubro' ? 'rubros' : 'productos') . ' SET media_id=?, alt=?, updated_at=?, updated_by=? WHERE id=?')->execute([...array_values($set), $row['id']]);
      p_audit("$kind.save", $row['nombre'] . ' (foto importada)', $who);
      echo "✔ $sub/" . basename($file) . " → «{$row['nombre']}»\n"; $n['ok']++;
    } catch (Throwable $e) { echo "✘ $sub/" . basename($file) . ': ' . $e->getMessage() . "\n"; $n['err']++; }
  }
}
echo "\nImportadas: {$n['ok']} · salteadas: {$n['skip']} · con error: {$n['err']}" . ($dry ? ' (simulación: no se cambió nada)' : '') . "\n";
exit($n['err'] ? 1 : 0);
