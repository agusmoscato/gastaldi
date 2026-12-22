<?php
/**
 * Escribe el contenido del panel como JSON (lo que lee el build). Uso:
 *   php export-content.php /ruta/de/salida        (en el repo: content/data)
 */
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
define('G_PANEL', true);
define('G_WEB', rtrim(getenv('GASTALDI_WEB') ?: dirname(__DIR__, 2) . '/../public_html', '/\\'));
require dirname(__DIR__) . '/core.php';
require dirname(__DIR__) . '/content.php';
require dirname(__DIR__) . '/catalog.php';
require dirname(__DIR__) . '/pages_site.php';
$out = $argv[1] ?? null;
if (!$out) { fwrite(STDERR, "Uso: php export-content.php /carpeta/de/salida\n"); exit(1); }
foreach (p_export_to($out) as $f) echo "✔ $f\n";
