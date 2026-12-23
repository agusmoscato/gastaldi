<?php
/**
 * Instalador web de un solo uso: crea el primer usuario del panel sin terminal.
 *  - Solo funciona si la base no tiene usuarios Y existe data/instalar.json (lo arma `npm run paquetes`, con el hash de la clave).
 *  - Pide la clave de instalación (CLAVE-INSTALACION.txt, queda en la compu de Moscode; nunca se sube) + los datos del usuario.
 *  - Al crear el usuario borra data/instalar.json y este archivo, e inicia la sesión. Si alguien entra después: 404.
 *  - Intentos con clave equivocada: 5 cada 15 minutos por IP (mismo límite que el ingreso).
 */
declare(strict_types=1);
defined('G_PANEL') or exit;

function inst_token_file(): string { return p_dir() . '/instalar.json'; }
function inst_cleanup(): void { @unlink(inst_token_file()); @unlink(__FILE__); }
/** Dónde quedó cada cosa, para chequear que nada privado esté adentro de public_html. */
function inst_checks(): array {
  $web = realpath(G_WEB) ?: G_WEB; $priv = realpath(G_PRIVATE) ?: G_PRIVATE; $cfg = (string)(p_cfg()['_path'] ?? ''); $data = realpath(p_dir()) ?: p_dir();
  // Fuera del sitio y fuera de CUALQUIER public_html (si el sitio es una carpeta del public_html de otro dominio, la de al lado se vería desde ese dominio).
  $inside = fn(string $p) => $p !== '' && (str_starts_with(str_replace('\\', '/', $p) . '/', rtrim(str_replace('\\', '/', $web), '/') . '/') || str_contains(str_replace('\\', '/', $p) . '/', '/public_html/'));
  return [
    ['Carpeta del sitio', $web, true],
    ['Carpeta privada', $priv, !$inside($priv)],
    ['config.php', $cfg, $cfg !== '' && !$inside($cfg)],
    ['Base y fotos (data)', $data, !$inside($data) && is_writable($data)],
    inst_mail_check($cfg),
  ];
}

/** Los mails de config.php: ninguno puede seguir en «COMPLETAR» y tienen que estar los que se usan en este sitio. */
function inst_mail_check(string $cfg): array {
  $raw = is_file($cfg) ? (require $cfg) : [];
  $raw = is_array($raw) ? $raw : [];
  $falta = [];
  foreach (['mail_to', 'mail_to_staging', 'mail_from', 'aviso_to'] as $k) if (stripos((string)($raw[$k] ?? ''), 'COMPLETAR') !== false) $falta[] = $k;
  foreach ([p_is_staging() ? 'mail_to_staging' : 'mail_to', 'mail_from'] as $k) if (!in_array($k, $falta, true) && !filter_var(trim(explode(',', (string)($raw[$k] ?? ''))[0]), FILTER_VALIDATE_EMAIL)) $falta[] = $k;
  return ['Mails de config.php', $falta ? 'falta completar: ' . implode(', ', $falta) : 'completos', !$falta];
}

function page_instalar(): never {
  if (p_db()->query('SELECT 1 FROM users LIMIT 1')->fetchColumn()) { inst_cleanup(); http_response_code(404); p_render_error('No encontramos esa página', 'El panel ya está instalado. Ingresá con tu usuario.'); }
  $tf = inst_token_file();
  $tok = is_file($tf) ? json_decode((string)file_get_contents($tf), true) : null;
  if (!is_array($tok) || empty($tok['hash'])) { http_response_code(403); p_render_error('El instalador no está habilitado', 'Falta data/instalar.json en la carpeta privada. Volvé a subir gastaldi-private desde el paquete o creá el usuario por consola (INSTALAR.md).'); }
  $checks = inst_checks(); $allOk = !in_array(false, array_column($checks, 2), true);
  $v = ['email' => '', 'name' => '', 'role' => 'moscode'];
  if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    p_csrf_check();
    $v = ['email' => mb_strtolower(mb_substr(trim((string)($_POST['email'] ?? '')), 0, 200)), 'name' => mb_substr(trim((string)($_POST['name'] ?? '')), 0, 80), 'role' => ($_POST['role'] ?? '') === 'owner' ? 'owner' : 'moscode'];
    $pw = (string)($_POST['password'] ?? '');
    $wait = p_lock_remaining('install');
    if ($wait > 0) p_flash('err', 'Demasiados intentos. Probá de nuevo en ' . p_wait_text($wait) . '.');
    elseif (!$allOk) p_flash('err', 'Primero corregí lo marcado en «Dónde quedó cada cosa».');
    elseif (!password_verify((string)($_POST['clave'] ?? ''), (string)$tok['hash'])) { p_lock_hit('install'); p_flash('err', 'La clave de instalación no es correcta. Está en CLAVE-INSTALACION.txt, junto a los paquetes.'); }
    elseif (!filter_var($v['email'], FILTER_VALIDATE_EMAIL)) p_flash('err', 'Revisá el email.');
    elseif ($err = p_password_error($pw, $v['email'])) p_flash('err', $err);
    elseif (!hash_equals($pw, (string)($_POST['password2'] ?? ''))) p_flash('err', 'Las dos contraseñas no coinciden.');
    else {
      $db = p_db();
      $db->exec('BEGIN IMMEDIATE');
      if ($db->query('SELECT 1 FROM users LIMIT 1')->fetchColumn()) { $db->exec('ROLLBACK'); inst_cleanup(); p_redirect(p_url('login')); }
      $db->prepare('INSERT INTO users (email, name, role, pass_hash, must_change, created_at) VALUES (?,?,?,?,0,?)')->execute([$v['email'], $v['name'], $v['role'], p_hash_password($pw), time()]);
      $db->exec('COMMIT');
      $u = p_find_user($v['email']);
      p_lock_clear('install', '');
      p_audit('install.user', $v['email'] . ' (' . p_role_label($v['role']) . ')', $u);
      inst_cleanup();
      p_login_session($u);
      p_flash('ok', 'Panel instalado. El instalador ya se borró solo. ' . ($v['role'] === 'moscode' ? 'Desde Usuarios invitá al dueño.' : ''));
      p_redirect(p_url());
    }
    p_redirect(p_url('instalar'));
  }
  p_auth_page('Instalar el panel', function () use ($checks, $allOk, $v) {
    echo '<h1>Instalar el panel</h1><p class="muted">Se usa una sola vez: crea el primer usuario y después se borra solo.</p>';
    echo '<h2 class="h3">Dónde quedó cada cosa</h2><ul class="checks">';
    foreach ($checks as [$label, $path, $ok]) echo '<li class="' . ($ok ? 'ok' : 'bad') . '"><strong>' . ($ok ? '✔ ' : '✖ ') . h($label) . '</strong><code>' . h($path ?: '(no encontrado)') . '</code></li>';
    echo '</ul>';
    if (!$allOk) echo '<p class="alert alert-err" role="alert">La carpeta privada, config.php y data tienen que estar FUERA de public_html (al lado, no adentro), y data tiene que poder escribirse. Revisá INSTALAR.md.</p>';
    echo '<form method="post" action="' . p_url('instalar') . '" class="form" autocomplete="off">' . p_csrf_field()
       . '<label for="clave">Clave de instalación</label><input id="clave" name="clave" type="password" maxlength="200" required autocomplete="off"><small class="hint">Está en CLAVE-INSTALACION.txt, junto a los paquetes.</small>'
       . '<label for="email">Email del primer usuario</label><input id="email" name="email" type="email" maxlength="200" required autocomplete="username" value="' . h($v['email']) . '">'
       . '<label for="name">Nombre</label><input id="name" name="name" type="text" maxlength="80" value="' . h($v['name']) . '">'
       . '<label for="role">Rol</label><select id="role" name="role"><option value="moscode"' . ($v['role'] === 'moscode' ? ' selected' : '') . '>Soporte Moscode (después invitás al dueño desde Usuarios)</option><option value="owner"' . ($v['role'] === 'owner' ? ' selected' : '') . '>Dueño</option></select>'
       . '<label for="password">Contraseña</label><input id="password" name="password" type="password" minlength="' . P_MIN_PASS . '" maxlength="200" required autocomplete="new-password"><small class="hint">Mínimo ' . P_MIN_PASS . ' caracteres.</small>'
       . '<label for="password2">Repetí la contraseña</label><input id="password2" name="password2" type="password" minlength="' . P_MIN_PASS . '" maxlength="200" required autocomplete="new-password">'
       . '<button class="btn block" type="submit"' . ($allOk ? '' : ' disabled') . '>Crear usuario e instalar</button></form>';
  });
  exit;
}
