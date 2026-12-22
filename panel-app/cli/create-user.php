<?php
/**
 * Crea (o resetea) un usuario del panel desde SSH. Imprime una contraseña temporal UNA sola vez;
 * el usuario tiene que cambiarla al primer ingreso.
 *
 *   php ~/domains/egastaldi.com.ar/gastaldi-private/app/cli/create-user.php dueño@mail.com "Nombre" owner
 *   php ~/domains/egastaldi.com.ar/gastaldi-private/app/cli/create-user.php soporte@moscode.com.ar "Moscode" moscode
 *   php ... create-user.php email --reset      (nueva contraseña temporal para un usuario existente)
 * Roles: owner | staff | moscode
 */
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
define('G_PANEL', true);
// Raíz web: GASTALDI_WEB, o la carpeta public_html hermana de la privada (donde vive este código).
define('G_WEB', rtrim(getenv('GASTALDI_WEB') ?: dirname(__DIR__, 2) . '/../public_html', '/\\'));
require dirname(__DIR__) . '/core.php';
date_default_timezone_set('America/Argentina/Buenos_Aires');

[$self, $email, $name, $role] = array_pad($argv, 4, null);
if (!$email || !filter_var($email, FILTER_VALIDATE_EMAIL)) { fwrite(STDERR, "Uso: php create-user.php email \"Nombre\" owner|staff|moscode   |   php create-user.php email --reset\n"); exit(1); }
$pw = substr(strtr(base64_encode(random_bytes(18)), '+/=', 'xyz'), 0, 16);
$db = p_db();
$u = p_find_user($email);
if ($name === '--reset') {
  if (!$u) { fwrite(STDERR, "No existe ese usuario.\n"); exit(1); }
  $db->prepare('UPDATE users SET pass_hash=?, pw_version=pw_version+1, must_change=1, active=1 WHERE id=?')->execute([p_hash_password($pw), $u['id']]);
  p_audit('user.reset_cli', $email, ['id' => null, 'email' => 'consola']);
} else {
  if ($u) { fwrite(STDERR, "Ya existe. Para resetear la contraseña: create-user.php $email --reset\n"); exit(1); }
  if (!in_array($role, ['owner', 'staff', 'moscode'], true)) { fwrite(STDERR, "Rol inválido (owner | staff | moscode).\n"); exit(1); }
  if ($role !== 'moscode' && (int)$db->query("SELECT COUNT(*) FROM users WHERE role<>'moscode' AND active=1")->fetchColumn() >= P_MAX_USERS) { fwrite(STDERR, "Ya hay " . P_MAX_USERS . " usuarios.\n"); exit(1); }
  $db->prepare('INSERT INTO users (email, name, role, pass_hash, must_change, created_at) VALUES (?,?,?,?,1,?)')->execute([strtolower($email), (string)$name, $role, p_hash_password($pw), time()]);
  p_audit('user.create_cli', "$email ($role)", ['id' => null, 'email' => 'consola']);
}
echo "\nUsuario: $email\nContraseña temporal (se muestra una sola vez): $pw\nVa a pedir elegir una propia al ingresar.\n\n";
