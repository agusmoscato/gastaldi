<?php
/**
 * Backup del panel. Pensado para el Cron diario de hPanel (INSTALAR.md):
 *   /usr/bin/php /home/USUARIO/domains/egastaldi.com.ar/gastaldi-private/app/cli/backup.php
 *
 *  - Todos los días: copia consistente de la base (VACUUM INTO, sirve aunque el panel esté en uso), comprimida con gzip.
 *    Se guardan las últimas 14.
 *  - Los domingos (o si el último tiene más de 7 días): zip de las fotos y videos originales (data/uploads/media). Se guardan los últimos 4.
 *  - Todo queda en gastaldi-private/data/backups (fuera de la web). Solo escribe en pantalla si algo falla (así el Cron no manda mails de más);
 *    con --ver muestra el detalle.
 */
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
define('G_PANEL', true);
define('G_WEB', rtrim(getenv('GASTALDI_WEB') ?: dirname(__DIR__, 2) . '/../public_html', '/\\'));
require dirname(__DIR__) . '/core.php';
date_default_timezone_set('America/Argentina/Buenos_Aires');

const KEEP_DB = 14, KEEP_UPLOADS = 4;
$verbose = in_array('--ver', $argv, true);
$say = function (string $m) use ($verbose) { if ($verbose) echo $m, "\n"; };
$fail = function (string $m) { fwrite(STDERR, "Backup del panel de Gastaldi: $m\n"); exit(1); };

try {
  $dir = p_dir('backups');
  if (!is_file("$dir/.htaccess")) @file_put_contents("$dir/.htaccess", "Require all denied\n");
  $stamp = date('Ymd-His');
  // 1) Base
  $tmp = "$dir/panel-$stamp.sqlite";
  p_db()->exec('VACUUM INTO ' . p_db()->quote($tmp));
  $gz = "$tmp.gz";
  $in = fopen($tmp, 'rb'); $out = gzopen($gz, 'wb6');
  if (!$in || !$out) $fail('no se pudo escribir en ' . $dir);
  while (!feof($in)) gzwrite($out, (string)fread($in, 1 << 20));
  fclose($in); gzclose($out); @unlink($tmp);
  @chmod($gz, 0640);
  $say('✔ base: ' . basename($gz) . ' (' . round(filesize($gz) / 1024) . ' KB)');
  $dbs = glob("$dir/panel-*.sqlite.gz") ?: []; sort($dbs);
  foreach (array_slice($dbs, 0, max(0, count($dbs) - KEEP_DB)) as $old) @unlink($old);

  // 2) Originales (semanal)
  $ups = glob("$dir/uploads-*.zip") ?: []; sort($ups);
  $last = $ups ? filemtime(end($ups)) : 0;
  $media = p_dir('uploads') . '/media';
  if (is_dir($media) && (date('N') === '7' || time() - $last > 7 * 86400)) {
    if (!class_exists('ZipArchive')) $fail('falta la extensión zip de PHP para copiar las fotos');
    $zf = "$dir/uploads-$stamp.zip"; $z = new ZipArchive(); $n = 0;
    if ($z->open($zf, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) $fail('no se pudo crear ' . basename($zf));
    foreach (new DirectoryIterator($media) as $f) {
      if (!$f->isFile()) continue;
      $z->addFile($f->getPathname(), 'media/' . $f->getFilename()); $z->setCompressionName('media/' . $f->getFilename(), ZipArchive::CM_STORE); $n++;
    }
    if (!$z->close()) $fail('no se pudo cerrar ' . basename($zf));
    if ($n === 0) @unlink($zf); else { @chmod($zf, 0640); $say("✔ originales: " . basename($zf) . " ($n archivos)"); }
    $ups = glob("$dir/uploads-*.zip") ?: []; sort($ups);
    foreach (array_slice($ups, 0, max(0, count($ups) - KEEP_UPLOADS)) as $old) @unlink($old);
  }
} catch (Throwable $e) {
  $fail($e->getMessage());
}
