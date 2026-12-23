<?php
/**
 * Carpeta del sitio para los comandos (Cron, terminal): GASTALDI_WEB → la que anotó el panel la última vez que se abrió
 * (data/web-path.txt: sirve cuando el sitio no es la public_html de al lado, p. ej. un subdominio creado como carpeta) → public_html hermana.
 */
function cli_web(): string {
  $env = getenv('GASTALDI_WEB');
  if ($env) return rtrim($env, '/\\');
  $f = dirname(__DIR__, 2) . '/data/web-path.txt';
  $p = is_file($f) ? trim((string)file_get_contents($f)) : '';
  if ($p !== '' && is_file($p . '/api/_lib/mailer.php')) return $p;
  return dirname(__DIR__, 2) . '/../public_html';
}
