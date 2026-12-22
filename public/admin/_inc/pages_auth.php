<?php
/** Pantallas sin sesión: ingresar, recuperar contraseña, crear contraseña (link de un solo uso), salir. */
declare(strict_types=1);
defined('G_PANEL') or exit;

function p_redirect(string $url): never { header('Location: ' . $url, true, 303); exit; }

function page_login(): void {
  if (p_user()) p_redirect(p_url());
  $email = '';
  if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    p_csrf_check();
    $email = mb_substr(trim((string)($_POST['email'] ?? '')), 0, 200);
    [$u, $err] = p_try_login($email, (string)($_POST['password'] ?? ''));
    if ($u) {
      if ((int)$u['must_change']) { p_flash('ok', 'Es tu primer ingreso: elegí una contraseña nueva para continuar.'); p_redirect(p_url('cuenta')); }
      p_redirect(p_url());
    }
    p_flash('err', (string)$err);
  }
  p_auth_page('Ingresar', function () use ($email) {
    echo '<h1>Panel de Gastaldi</h1><p class="muted">Ingresá con tu email y tu contraseña.</p>'
       . '<form method="post" action="' . p_url('login') . '" class="form" autocomplete="on">' . p_csrf_field()
       . '<label for="email">Email</label><input id="email" name="email" type="email" inputmode="email" autocomplete="username" maxlength="200" required autofocus value="' . h($email) . '">'
       . '<label for="password">Contraseña</label><div class="pw"><input id="password" name="password" type="password" autocomplete="current-password" maxlength="200" required><button type="button" class="pw-toggle" data-toggle-pw="password" aria-pressed="false">Ver</button></div>'
       . '<button class="btn block" type="submit">Ingresar</button></form>'
       . '<p class="center"><a href="' . p_url('forgot') . '">Olvidé mi contraseña</a></p>';
  });
}

function page_forgot(): void {
  if (p_user()) p_redirect(p_url('cuenta'));
  $sent = false;
  if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    p_csrf_check();
    $email = mb_substr(trim((string)($_POST['email'] ?? '')), 0, 200);
    $wait = p_lock_remaining('forgot', $email);
    if ($wait > 0) { p_flash('err', 'Hiciste muchos pedidos seguidos. Probá de nuevo en ' . p_wait_text($wait) . '.'); p_redirect(p_url('forgot')); }
    p_lock_hit('forgot', $email);                 // cuenta SIEMPRE, exista o no el email (no se puede averiguar quién tiene cuenta)
    $u = filter_var($email, FILTER_VALIDATE_EMAIL) ? p_find_user($email) : null;
    if ($u && (int)$u['active'] === 1) {
      $tok = p_token_create((int)$u['id'], 'reset', P_RESET_TTL);
      $link = p_public_url() . '?p=reset&token=' . $tok;
      p_mail($u['email'], 'Recuperar tu contraseña · Panel Gastaldi',
        "Hola" . ($u['name'] ? ' ' . $u['name'] : '') . ",\n\nPediste cambiar tu contraseña del panel de Gastaldi. Entrá a este link para elegir una nueva (sirve una sola vez y vence en 30 minutos):\n\n$link\n\nSi no fuiste vos, ignorá este mail: tu contraseña actual sigue funcionando.");
      p_audit('auth.reset_request', 'Pidió recuperar la contraseña', $u);
    }
    $sent = true;
  }
  p_auth_page('Recuperar contraseña', function () use ($sent) {
    echo '<h1>Recuperar contraseña</h1>';
    if ($sent) {
      echo '<div class="alert alert-ok" role="status">Si el email corresponde a un usuario del panel, te mandamos un link para elegir una contraseña nueva. Vence en 30 minutos. Revisá también la carpeta de spam.</div>';
    } else {
      echo '<p class="muted">Escribí tu email y te mandamos un link para elegir una contraseña nueva.</p>'
         . '<form method="post" action="' . p_url('forgot') . '" class="form">' . p_csrf_field()
         . '<label for="email">Email</label><input id="email" name="email" type="email" inputmode="email" autocomplete="username" maxlength="200" required autofocus>'
         . '<button class="btn block" type="submit">Enviarme el link</button></form>';
    }
    echo '<p class="center"><a href="' . p_url('login') . '">Volver a ingresar</a></p>';
  });
}

function page_reset(): void {
  $tok = (string)($_POST['token'] ?? $_GET['token'] ?? '');
  $row = p_token_lookup($tok);
  if ($_SERVER['REQUEST_METHOD'] === 'POST' && $row) {
    p_csrf_check();
    $pw = (string)($_POST['password'] ?? '');
    $err = p_password_error($pw, $row['email']);
    if (!$err && !hash_equals($pw, (string)($_POST['password2'] ?? ''))) $err = 'Las dos contraseñas no coinciden.';
    if ($err) p_flash('err', $err);
    else {
      p_set_password((int)$row['user_id'], $pw);
      p_audit($row['kind'] === 'invite' ? 'auth.invite_accept' : 'auth.reset_done', $row['kind'] === 'invite' ? 'Creó su contraseña' : 'Cambió su contraseña con el link de recuperación', ['id' => $row['user_id'], 'email' => $row['email']]);
      p_session_destroy(); p_session_start();
      p_flash('ok', 'Listo, ya podés ingresar con tu contraseña nueva.');
      p_redirect(p_url('login'));
    }
  }
  p_auth_page($row && $row['kind'] === 'invite' ? 'Crear contraseña' : 'Nueva contraseña', function () use ($row, $tok) {
    if (!$row) {
      echo '<h1>Link vencido</h1><p class="muted">Este link ya se usó o pasaron más de 30 minutos. Pedí uno nuevo, es rápido.</p><p><a class="btn block" href="' . p_url('forgot') . '">Pedir un link nuevo</a></p>';
      return;
    }
    echo '<h1>' . ($row['kind'] === 'invite' ? 'Creá tu contraseña' : 'Elegí una contraseña nueva') . '</h1><p class="muted">Para <strong>' . h($row['email']) . '</strong>. Mínimo ' . P_MIN_PASS . ' caracteres.</p>'
       . '<form method="post" action="' . p_url('reset') . '" class="form">' . p_csrf_field() . '<input type="hidden" name="token" value="' . h($tok) . '">'
       . '<label for="password">Contraseña nueva</label><div class="pw"><input id="password" name="password" type="password" autocomplete="new-password" minlength="' . P_MIN_PASS . '" maxlength="200" required autofocus><button type="button" class="pw-toggle" data-toggle-pw="password" aria-pressed="false">Ver</button></div>'
       . '<label for="password2">Repetila</label><input id="password2" name="password2" type="password" autocomplete="new-password" minlength="' . P_MIN_PASS . '" maxlength="200" required>'
       . '<button class="btn block" type="submit">Guardar contraseña</button></form>';
  });
}

function page_logout(): void {
  if ($_SERVER['REQUEST_METHOD'] !== 'POST') p_redirect(p_url());
  p_csrf_check();
  if (p_user()) p_audit('auth.logout', 'Cerró sesión');
  p_session_destroy();
  p_session_start();
  p_flash('ok', 'Cerraste sesión.');
  p_redirect(p_url('login'));
}
