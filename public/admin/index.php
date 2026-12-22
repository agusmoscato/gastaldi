<?php
/** Panel de administración de Gastaldi. Punto de entrada único (/admin/?p=...). */
declare(strict_types=1);
define('G_PANEL', true);
ini_set('display_errors', '0');
ini_set('log_errors', '1');
require __DIR__ . '/_inc/core.php';
ini_set('error_log', g_data_dir() . '/php-errors.log');
mb_internal_encoding('UTF-8');
date_default_timezone_set('America/Argentina/Buenos_Aires');
require __DIR__ . '/_inc/ui.php';
require __DIR__ . '/_inc/pages_auth.php';
require __DIR__ . '/_inc/pages_app.php';

if (empty(p_cfg()['hmac_secret'])) { http_response_code(500); p_render_error('Falta la configuración', 'El panel no encuentra gastaldi-private/config.php. Avisá a Moscode.'); }
if (!in_array($_SERVER['REQUEST_METHOD'] ?? '', ['GET', 'HEAD', 'POST'], true)) { http_response_code(405); header('Allow: GET, POST'); exit; }

p_headers();
p_session_start();

$page = (string)($_GET['p'] ?? '');
$public = ['login', 'forgot', 'reset'];
$private = ['inicio', 'cuenta', 'usuarios', 'historial', 'pronto'];

if ($page === 'logout') page_logout();
if (in_array($page, $public, true)) { ('page_' . $page)(); exit; }

$user = p_user();
if (!$user) p_redirect(p_url('login'));
if ((int)$user['must_change'] && $page !== 'cuenta') p_redirect(p_url('cuenta'));
if ($page === '') $page = 'inicio';
if (!in_array($page, $private, true)) { http_response_code(404); p_render_error('No encontramos esa página', 'Puede que el link esté mal o que la sección todavía no exista.'); }
('page_' . $page)();
