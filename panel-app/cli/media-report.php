<?php
/**
 * Aplica el reporte de scripts/panel-media.mjs: las fotos que no se pudieron convertir quedan marcadas con error
 * en el panel (y el export deja de usarlas). Lo corre la publicación (etapa 6) por SSH o el callback firmado. Uso:
 *   php media-report.php /ruta/reporte.json
 */
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
define('G_PANEL', true);
define('G_WEB', rtrim(getenv('GASTALDI_WEB') ?: dirname(__DIR__, 2) . '/../public_html', '/\\'));
require dirname(__DIR__) . '/core.php';
require dirname(__DIR__) . '/catalog.php';
date_default_timezone_set('America/Argentina/Buenos_Aires');
$f = $argv[1] ?? '';
$rep = is_file($f) ? json_decode((string)file_get_contents($f), true) : null;
if (!is_array($rep)) { fwrite(STDERR, "Uso: php media-report.php /ruta/reporte.json\n"); exit(1); }
$n = pm_apply_report($rep);
echo "✔ " . count((array)($rep['ok'] ?? [])) . " fotos publicadas · $n marcadas con error\n";
