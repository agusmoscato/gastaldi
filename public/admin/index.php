<?php
/**
 * Panel de Gastaldi: punto de entrada. Solo ubica la carpeta privada y le cede el control.
 * Toda la lógica (sesión, base de datos, pantallas) está en gastaldi-private/app/, FUERA de public_html.
 */
declare(strict_types=1);
define('G_PANEL', true);
define('G_WEB', dirname(__DIR__));

/**
 * Carpeta privada: GASTALDI_PRIVATE (pruebas) → api/_lib/private-path.php (opcional) → si el sitio es una carpeta dentro del
 * public_html de otro dominio (…/domains/otro/public_html/gastaldi), al lado de ESE public_html → hermana de public_html.
 */
function g_private_dir(): ?string {
  $c = [getenv('GASTALDI_PRIVATE') ?: null];
  $ptr = G_WEB . '/api/_lib/private-path.php';
  if (is_file($ptr)) { $p = require $ptr; if (is_string($p)) $c[] = $p; }
  $w = str_replace('\\', '/', G_WEB); $i = strrpos($w, '/public_html/');
  if ($i !== false) $c[] = substr($w, 0, $i) . '/gastaldi-private';
  $c[] = dirname(G_WEB) . '/gastaldi-private';
  foreach ($c as $d) if ($d && is_file(rtrim($d, '/\\') . '/app/main.php')) return rtrim($d, '/\\');
  return null;
}
$priv = g_private_dir();
if (!$priv) { http_response_code(500); header('Content-Type: text/plain; charset=utf-8'); header('Cache-Control: no-store'); echo "El panel no está instalado en el servidor (falta gastaldi-private/app). Avisá a Moscode."; exit; }
define('G_PRIVATE', $priv);
require $priv . '/app/main.php';
