<?php
/**
 * Arma la base del panel para el paquete de instalación (lo llama scripts/pack.mjs, no hace falta en el servidor):
 * crea las tablas, importa el catálogo actual (rubros y productos del seed), deja todo como «publicado» (la web ya muestra
 * ese contenido) y, si llega INSTALL_KEY, habilita el instalador web de un solo uso (data/instalar.json con el hash de la clave).
 * Los demás textos se leen del seed (app/seed) hasta que el cliente los edite.
 *
 *   GASTALDI_CONFIG=.../gastaldi-private/config.php GASTALDI_WEB=.../out INSTALL_KEY=... php init-db.php
 */
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
define('G_PANEL', true);
define('G_WEB', rtrim(getenv('GASTALDI_WEB') ?: dirname(__DIR__, 2) . '/../public_html', '/\\'));
require dirname(__DIR__) . '/core.php';
require dirname(__DIR__) . '/content.php';
require dirname(__DIR__) . '/catalog.php';
require dirname(__DIR__) . '/publicar.php';

if (is_file(p_dir() . '/panel.sqlite')) { fwrite(STDERR, "Ya existe una base en " . p_dir() . ". No la piso.\n"); exit(1); }
$db = p_db();
cat_ensure();
p_meta_set('published_at', (string)time());
foreach (['uploads/media', 'uploads/tmp', 'backups', 'sessions'] as $d) p_dir($d);
$key = (string)getenv('INSTALL_KEY');
if ($key !== '') file_put_contents(p_dir() . '/instalar.json', json_encode(['hash' => password_hash($key, PASSWORD_DEFAULT), 'creado' => date('c')]) . "\n");
// Un solo archivo, sin -wal/-shm: el servidor vuelve a WAL al abrirla.
$db->exec('PRAGMA journal_mode=DELETE');
$db->exec('VACUUM');
$r = $db->query('SELECT (SELECT COUNT(*) FROM rubros), (SELECT COUNT(*) FROM productos)')->fetch(PDO::FETCH_NUM);
echo "✔ base lista: {$r[0]} rubros, {$r[1]} productos" . ($key !== '' ? ', instalador habilitado' : '') . "\n";
