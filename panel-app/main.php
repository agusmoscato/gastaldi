<?php
/** Panel de administración de Gastaldi: lógica principal. Vive en la carpeta privada (fuera de public_html); lo carga public_html/admin/index.php. */
declare(strict_types=1);
defined('G_PANEL') or exit;
ini_set('display_errors', '0');
ini_set('log_errors', '1');
require __DIR__ . '/core.php';
ini_set('error_log', g_data_dir() . '/php-errors.log');
mb_internal_encoding('UTF-8');
date_default_timezone_set('America/Argentina/Buenos_Aires');
require __DIR__ . '/ui.php';
require __DIR__ . '/pages_auth.php';
require __DIR__ . '/pages_app.php';
require __DIR__ . '/pages_content.php';
require __DIR__ . '/catalog.php';
require __DIR__ . '/pages_site.php';
require __DIR__ . '/publicar.php';

if (empty(p_cfg()['hmac_secret'])) { http_response_code(500); p_render_error('Falta la configuración', 'El panel no encuentra gastaldi-private/config.php. Avisá a Moscode.'); }
if (!in_array($_SERVER['REQUEST_METHOD'] ?? '', ['GET', 'HEAD', 'POST'], true)) { http_response_code(405); header('Allow: GET, POST'); exit; }

$page = (string)($_GET['p'] ?? '');
// API firmada para la Action de publicación (apagada sin publish_hmac_secret): sin sesión ni plantilla.
if ($page === 'api-paquete' || $page === 'api-publicado') pub_api($page);

p_headers();
p_session_start();
// Anota dónde está el sitio, para los comandos del Cron (cli/_web.php) cuando no es la public_html de al lado.
{ $wp = p_dir() . '/web-path.txt'; $w = str_replace('\\', '/', realpath(G_WEB) ?: G_WEB); if (@file_get_contents($wp) !== $w) @file_put_contents($wp, $w); }

// Instalador de un solo uso (app/instalar.php): solo existe hasta que se crea el primer usuario; después se borra solo.
if (is_file(__DIR__ . '/instalar.php') && ($page === 'instalar' || !p_db()->query('SELECT 1 FROM users LIMIT 1')->fetchColumn())) { require __DIR__ . '/instalar.php'; page_instalar(); exit; }
$public = ['login', 'forgot', 'reset'];
$private = ['inicio', 'cuenta', 'usuarios', 'historial', 'pronto', 'contacto', 'seo', 'productos', 'producto', 'rubro', 'home', 'nosotros', 'mayoristas', 'lista', 'avisar', 'paquete', 'publicado'];

if ($page === 'logout') page_logout();
if (in_array($page, $public, true)) { ('page_' . $page)(); exit; }
// API de subida y archivos subidos: responden JSON / el archivo, sin plantilla. Controlan la sesión ellas mismas.
if ($page === 'upload') page_upload();
if ($page === 'media') page_media();

$user = p_user();
if (!$user) p_redirect(p_url('login'));
if ((int)$user['must_change'] && $page !== 'cuenta') p_redirect(p_url('cuenta'));
if ($page === '') $page = 'inicio';
if (!in_array($page, $private, true)) { http_response_code(404); p_render_error('No encontramos esa página', 'Puede que el link esté mal o que la sección todavía no exista.'); }
('page_' . $page)();
