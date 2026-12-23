<?php
/**
 * Router para `php -S` que imita lo esencial de Apache para las pruebas:
 *  - index.html en carpetas, 404.html con status 404 (ErrorDocument)
 *  - bloqueo de /api/_lib/ y archivos ocultos
 *  - headers de seguridad leídos de public/.htaccess (para validar la CSP en el navegador)
 * NO ejecuta las reglas de redirección de .htaccess (eso solo se verifica en el hosting real).
 */
$root = $_SERVER['DOCUMENT_ROOT'];
$path = rawurldecode(parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH));

static $headers = null;
$isAdmin = (bool)preg_match('~^/admin(/|$)~', $path);
$ht = __DIR__ . ($isAdmin ? '/../public/admin/.htaccess' : '/../public/.htaccess');   // el panel lleva su propia CSP
if (is_file($ht) && preg_match_all('/^\s*Header always set (\S+) "(.*)"\s*$/m', file_get_contents($ht), $m, PREG_SET_ORDER)) {
  foreach ($m as $h) header($h[1] . ': ' . str_replace('\"', '"', $h[2]));
}
// Sin HTTPS local: no mandamos HSTS ni upgrade-insecure-requests (rompería http://127.0.0.1)
header_remove('Strict-Transport-Security');
foreach (headers_list() as $line) {
  if (stripos($line, 'Content-Security-Policy:') === 0) { header_remove('Content-Security-Policy'); header(str_replace('; upgrade-insecure-requests', '', $line)); }
}

if ($isAdmin && (preg_match('~\.(php|phtml|phar)$~i', $path) && $path !== '/admin/index.php')) { http_response_code(403); readfile("$root/404.html"); return true; }   // como el .htaccess del panel
if (preg_match('~(^|/)\.(?!well-known)|^/api/_lib(/|$)|\.(log|md|env|ini|sql|bak)$~i', $path)) { http_response_code(403); readfile("$root/404.html"); return true; }

$file = $root . $path;
if (is_dir($file)) $file = rtrim($file, '/') . (is_file(rtrim($file, '/') . '/index.php') ? '/index.php' : '/index.html');
if (!is_file($file)) { http_response_code(404); header('Content-Type: text/html; charset=utf-8'); readfile("$root/404.html"); return true; }
if (str_ends_with($file, '.php')) { chdir(dirname($file)); require $file; return true; }

$mime = ['html' => 'text/html; charset=utf-8', 'css' => 'text/css', 'js' => 'text/javascript', 'json' => 'application/json', 'txt' => 'text/plain; charset=utf-8', 'xml' => 'application/xml',
  'svg' => 'image/svg+xml', 'png' => 'image/png', 'jpg' => 'image/jpeg', 'webp' => 'image/webp', 'avif' => 'image/avif', 'woff2' => 'font/woff2', 'mp4' => 'video/mp4', 'webm' => 'video/webm', 'ico' => 'image/x-icon'];
$ext = strtolower(pathinfo($file, PATHINFO_EXTENSION));
$type = $mime[$ext] ?? 'application/octet-stream';
header('Content-Type: ' . $type);
header('Accept-Ranges: none');
// Compresión como en el hosting: los mismos tipos que «AddOutputFilterByType DEFLATE» de public/.htaccess.
// Sin esto, Lighthouse simula la carga con HTML, CSS y JS sin comprimir y el resultado no se parece al real.
static $gz = null;
if ($gz === null) { $gz = []; $main = @file_get_contents(__DIR__ . '/../public/.htaccess') ?: ''; if (preg_match('/AddOutputFilterByType DEFLATE (.+)$/m', $main, $g)) $gz = preg_split('/\s+/', trim($g[1])); }
if (in_array(strtok($type, ';'), $gz, true) && str_contains($_SERVER['HTTP_ACCEPT_ENCODING'] ?? '', 'gzip')) {
  header('Content-Encoding: gzip'); header('Vary: Accept-Encoding');
  echo gzencode(file_get_contents($file), 6);
  return true;
}
readfile($file);
return true;
