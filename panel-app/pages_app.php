<?php
/** Pantallas con sesión: inicio, mi cuenta, usuarios, historial. */
declare(strict_types=1);
defined('G_PANEL') or exit;

function p_action_label(string $a): string {
  static $m = [
    'auth.login' => 'Ingresó al panel', 'auth.logout' => 'Cerró sesión', 'auth.login_fail' => 'Intento de ingreso fallido',
    'auth.reset_request' => 'Pidió recuperar la contraseña', 'auth.reset_done' => 'Cambió la contraseña (link de recuperación)',
    'auth.invite_accept' => 'Creó su contraseña', 'auth.password_change' => 'Cambió su contraseña',
    'rubro.create' => 'Creó el rubro', 'rubro.save' => 'Editó el rubro', 'rubro.pause' => 'Pausó el rubro', 'rubro.activate' => 'Activó el rubro', 'rubro.trash' => 'Mandó a la papelera el rubro', 'rubro.restore' => 'Recuperó el rubro', 'rubro.purge' => 'Borró para siempre el rubro', 'rubro.order' => 'Cambió el orden de los rubros', 'rubro.restore_version' => 'Restauró una versión del rubro',
    'producto.create' => 'Creó el producto', 'producto.save' => 'Editó el producto', 'producto.pause' => 'Pausó el producto', 'producto.activate' => 'Activó el producto', 'producto.trash' => 'Mandó a la papelera el producto', 'producto.restore' => 'Recuperó el producto', 'producto.purge' => 'Borró para siempre el producto', 'producto.order' => 'Ordenó los productos de', 'producto.restore_version' => 'Restauró una versión del producto',
    'media.upload' => 'Subió', 'media.reject' => 'Se rechazó un archivo:', 'media.convert_failed' => 'No se pudo convertir una foto al publicar:',
    'content.save' => 'Guardó cambios en', 'content.restore' => 'Restauró una versión de', 'user.create' => 'Agregó un usuario', 'user.create_cli' => 'Se creó un usuario (por consola)', 'user.reset_cli' => 'Se reseteó una contraseña (por consola)', 'user.delete' => 'Eliminó un usuario', 'user.invite_resend' => 'Reenvió una invitación',
  ];
  return $m[$a] ?? $a;
}

function page_inicio(): void {
  $u = p_user();
  $recent = p_db()->query("SELECT * FROM audit_log WHERE action NOT LIKE 'auth.%' ORDER BY id DESC LIMIT 8")->fetchAll();
  p_app_page('Inicio', 'inicio', function () use ($u, $recent) {
    $pend = p_content_pending(); $names = [];
    foreach (ct_sections() as $sec) if (in_array($sec['key'], $pend, true)) $names[] = $sec['title'];
    if (in_array('catalogo', $pend, true)) $names[] = 'Rubros y productos';
    echo '<section class="card status"><h2>Estado de la web</h2>';
    if ($pend) echo '<p class="big">Tenés ' . count($pend) . ' ' . (count($pend) === 1 ? 'sección editada' : 'secciones editadas') . ' sin publicar.</p><p class="muted">' . h(implode(' · ', $names)) . '</p><p><button class="btn" type="button" disabled>Publicar cambios</button> <small class="muted">La publicación se habilita en una próxima etapa.</small></p>';
    else echo '<p class="big">No hay cambios pendientes.</p><p class="muted">Cuando edites algo vas a ver acá si se está publicando, cuándo fue la última vez y si hubo algún error.</p>';
    echo '</section>';
    $bad = array_merge(function_exists('cat_failed_items') ? cat_failed_items() : [], function_exists('ps_failed_items') ? ps_failed_items() : []);
    if ($bad) {
      echo '<section class="card alert-card" role="alert"><h2>Hay ' . count($bad) . ' ' . (count($bad) === 1 ? 'foto que no se pudo' : 'fotos o videos que no se pudieron') . ' publicar</h2><p class="muted">En la web sigue la foto anterior. Volvé a subirlas (desde el iPhone con «Elegir foto», o guardadas como JPG).</p><ul class="plain">';
      foreach ($bad as $b) echo '<li><a href="' . (isset($b['sid']) ? p_url($b['page']) . '#' . h($b['sid']) : p_url($b['kind'], ['id' => $b['id']])) . '">' . h($b['nombre']) . '</a></li>';
      echo '</ul></section>';
    }
    $rev = function_exists('ps_review_items') ? ps_review_items() : [];
    if ($rev) {
      echo '<section class="card warn-card"><h2>Fotos para revisar</h2><p class="muted">Estas fotos no tienen descripción (el texto que leen Google y quienes no ven la imagen). Escribí en pocas palabras qué se ve en cada una.</p><ul class="plain">';
      foreach (array_slice($rev, 0, 15) as $r) echo '<li><a href="' . $r['href'] . '">' . h($r['nombre']) . '</a></li>';
      echo '</ul>' . (count($rev) > 15 ? '<p class="muted">Y ' . (count($rev) - 15) . ' más.</p>' : '') . '</section>';
    }
    echo '<section class="quick" aria-label="Accesos rápidos"><h2>Accesos rápidos</h2><div class="quick-grid">'
       . '<a class="qa" href="' . p_url('producto', ['nuevo' => 1]) . '">' . p_icon('box') . 'Agregar producto</a>'
       . '<a class="qa" href="' . p_url('contacto') . '#horarios">' . p_icon('clock') . 'Cambiar horario</a>'
       . '<a class="qa" href="' . p_url('home') . '#galeria">' . p_icon('upload') . 'Subir fotos a la galería</a>'
       . '<a class="qa" href="' . p_url('cuenta') . '">' . p_icon('user') . 'Cambiar mi contraseña</a></div></section>';
    echo '<section class="card"><h2>Últimos cambios</h2>';
    if (!$recent) echo '<p class="muted">Todavía no hay cambios registrados.</p>';
    else { echo '<ul class="feed">'; foreach ($recent as $r) echo '<li><strong>' . h($r['user_email'] ?: 'Sistema') . '</strong> ' . h(p_action_label($r['action'])) . ($r['detail'] ? ' — ' . h($r['detail']) : '') . '<time>' . h(p_fmt_date((int)$r['at'])) . '</time></li>'; echo '</ul>'; }
    echo '</section>';
  }, 'Hola' . ($u['name'] ? ', ' . $u['name'] : '') . '. Desde acá administrás el contenido de la web.');
}

function page_pronto(): void {
  $key = (string)($_GET['s'] ?? '');
  $label = 'Esta sección';
  foreach (p_sections() as $s) if ($s[0] === $key) $label = $s[1];
  p_app_page($label, $key, function () {
    echo '<section class="card"><p class="big">Esta sección se habilita en una próxima etapa.</p><p class="muted">Por ahora el panel permite administrar tu cuenta, los usuarios y ver el historial. Mientras tanto, los cambios de contenido se siguen pidiendo a Moscode.</p><p><a class="btn" href="' . p_url() . '">Volver al inicio</a></p></section>';
  });
}

function page_cuenta(): void {
  $u = p_user();
  if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    p_csrf_check();
    $wait = p_lock_remaining('pwchange', $u['email']);
    $cur = (string)($_POST['current'] ?? ''); $new = (string)($_POST['password'] ?? '');
    if ($wait > 0) p_flash('err', 'Demasiados intentos. Probá de nuevo en ' . p_wait_text($wait) . '.');
    elseif (!password_verify($cur, $u['pass_hash'])) { p_lock_hit('pwchange', $u['email']); p_flash('err', 'La contraseña actual no es correcta.'); }
    elseif ($err = p_password_error($new, $u['email'])) p_flash('err', $err);
    elseif (!hash_equals($new, (string)($_POST['password2'] ?? ''))) p_flash('err', 'Las dos contraseñas nuevas no coinciden.');
    elseif (hash_equals($cur, $new)) p_flash('err', 'La contraseña nueva tiene que ser distinta de la actual.');
    else {
      p_set_password((int)$u['id'], $new);
      $st = p_db()->prepare('SELECT pw_version FROM users WHERE id=?'); $st->execute([$u['id']]);
      session_regenerate_id(true);
      $_SESSION['pwv'] = (int)$st->fetchColumn();   // esta sesión sigue válida; las demás quedan cerradas
      p_lock_clear('pwchange', $u['email']);
      p_audit('auth.password_change', 'Cambió su contraseña', $u);
      p_flash('ok', 'Cambiaste tu contraseña. Se cerraron las demás sesiones abiertas.');
    }
    p_redirect(p_url('cuenta'));
  }
  p_app_page('Mi cuenta', 'cuenta', function () use ($u) {
    echo '<section class="card"><h2>Mis datos</h2><dl class="kv"><dt>Email</dt><dd>' . h($u['email']) . '</dd><dt>Nombre</dt><dd>' . h($u['name'] ?: '—') . '</dd><dt>Rol</dt><dd>' . h(p_role_label($u['role'])) . '</dd></dl></section>';
    echo '<section class="card"><h2>Cambiar contraseña</h2><form method="post" action="' . p_url('cuenta') . '" class="form narrow">' . p_csrf_field()
       . '<label for="current">Contraseña actual</label><input id="current" name="current" type="password" autocomplete="current-password" maxlength="200" required>'
       . '<label for="password">Contraseña nueva</label><input id="password" name="password" type="password" autocomplete="new-password" minlength="' . P_MIN_PASS . '" maxlength="200" required><small class="hint">Mínimo ' . P_MIN_PASS . ' caracteres. Una frase larga es más segura que una palabra con números.</small>'
       . '<label for="password2">Repetí la contraseña nueva</label><input id="password2" name="password2" type="password" autocomplete="new-password" minlength="' . P_MIN_PASS . '" maxlength="200" required>'
       . '<button class="btn" type="submit">Guardar contraseña</button></form></section>';
  }, !empty($u['must_change']) ? 'Antes de seguir, elegí una contraseña propia.' : null);
}

function page_usuarios(): void {
  $me = p_user();
  if (!p_is_owner($me)) { http_response_code(403); p_render_error('No tenés permiso', 'Esta sección es solo para el dueño de la cuenta.'); }
  $db = p_db();
  $count = fn() => (int)$db->query("SELECT COUNT(*) FROM users WHERE role<>'moscode' AND active=1")->fetchColumn();
  if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    p_csrf_check();
    $act = (string)($_POST['action'] ?? '');
    if ($act === 'create') {
      $email = mb_strtolower(trim((string)($_POST['email'] ?? ''))); $name = trim(preg_replace('/\s+/', ' ', (string)($_POST['name'] ?? '')));
      $role = ($_POST['role'] ?? '') === 'owner' ? 'owner' : 'staff';
      if (!filter_var($email, FILTER_VALIDATE_EMAIL) || mb_strlen($email) > 200) p_flash('err', 'Escribí un email válido.');
      elseif (mb_strlen($name) > 80) p_flash('err', 'El nombre es demasiado largo (máximo 80 caracteres).');
      elseif ($count() >= P_MAX_USERS) p_flash('err', 'Ya hay ' . P_MAX_USERS . ' usuarios. Para sumar otro, primero eliminá uno.');
      elseif (p_find_user($email)) p_flash('err', 'Ya existe un usuario con ese email.');
      else {
        $db->prepare('INSERT INTO users (email, name, role, pass_hash, must_change, created_at) VALUES (?,?,?,?,1,?)')->execute([$email, $name, $role, p_hash_password(bin2hex(random_bytes(24))), time()]);
        $id = (int)$db->lastInsertId();
        $tok = p_token_create($id, 'invite', P_INVITE_TTL);
        p_mail($email, 'Te invitaron al panel de Gastaldi', "Hola" . ($name ? " $name" : '') . ",\n\nTe dieron acceso al panel para administrar la web de Gastaldi. Entrá a este link para crear tu contraseña (sirve una sola vez y vence en 48 horas):\n\n" . p_public_url() . "?p=reset&token=$tok\n");
        p_audit('user.create', "$email ({$role})");
        p_flash('ok', "Listo. Le mandamos un mail a $email para que cree su contraseña.");
      }
    } elseif ($act === 'delete' || $act === 'resend') {
      $st = $db->prepare('SELECT * FROM users WHERE id=?'); $st->execute([(int)($_POST['id'] ?? 0)]); $t = $st->fetch();
      if (!$t) p_flash('err', 'No encontramos ese usuario.');
      elseif ($t['role'] === 'moscode') p_flash('err', 'Ese usuario es el soporte técnico y no se puede modificar desde acá.');
      elseif ((int)$t['id'] === (int)$me['id'] && $act === 'delete') p_flash('err', 'No podés eliminar tu propio usuario.');
      elseif ($act === 'delete') { $db->prepare('DELETE FROM users WHERE id=?')->execute([$t['id']]); p_audit('user.delete', $t['email']); p_flash('ok', 'Se eliminó el usuario ' . $t['email'] . '.'); }
      else {
        $tok = p_token_create((int)$t['id'], 'invite', P_INVITE_TTL);
        p_mail($t['email'], 'Tu acceso al panel de Gastaldi', "Hola,\n\nEntrá a este link para crear tu contraseña (sirve una sola vez y vence en 48 horas):\n\n" . p_public_url() . "?p=reset&token=$tok\n");
        p_audit('user.invite_resend', $t['email']); p_flash('ok', 'Reenviamos la invitación a ' . $t['email'] . '.');
      }
    }
    p_redirect(p_url('usuarios'));
  }
  $users = $db->query("SELECT * FROM users WHERE role<>'moscode' ORDER BY id")->fetchAll();
  $n = count($users);
  p_app_page('Usuarios', 'usuarios', function () use ($users, $n, $me) {
    echo '<section class="card"><h2>Quiénes pueden entrar (' . $n . ' de ' . P_MAX_USERS . ')</h2><ul class="rows">';
    foreach ($users as $x) {
      echo '<li><div><strong>' . h($x['name'] ?: $x['email']) . '</strong><small>' . h($x['email']) . ' · ' . h(p_role_label($x['role'])) . ($x['last_login'] ? ' · último ingreso ' . h(p_fmt_date((int)$x['last_login'])) : ' · todavía no ingresó') . '</small></div><div class="row-actions">';
      if ($x['must_change']) echo '<form method="post" action="' . p_url('usuarios') . '">' . p_csrf_field() . '<input type="hidden" name="action" value="resend"><input type="hidden" name="id" value="' . (int)$x['id'] . '"><button class="btn btn-ghost sm" type="submit">Reenviar invitación</button></form>';
      if ((int)$x['id'] !== (int)$me['id']) echo '<form method="post" action="' . p_url('usuarios') . '" data-confirm="¿Eliminar a ' . h($x['email']) . '? Ya no va a poder entrar al panel.">' . p_csrf_field() . '<input type="hidden" name="action" value="delete"><input type="hidden" name="id" value="' . (int)$x['id'] . '"><button class="btn btn-danger sm" type="submit">Eliminar</button></form>';
      echo '</div></li>';
    }
    echo '<li class="locked"><div><strong>Soporte Moscode</strong><small>Acceso técnico del proveedor. No se puede eliminar.</small></div></li></ul></section>';
    if ($n < P_MAX_USERS) {
      echo '<section class="card"><h2>Agregar un usuario</h2><p class="muted">Le llega un mail para que cree su propia contraseña.</p><form method="post" action="' . p_url('usuarios') . '" class="form narrow">' . p_csrf_field() . '<input type="hidden" name="action" value="create">'
         . '<label for="name">Nombre</label><input id="name" name="name" maxlength="80" autocomplete="off">'
         . '<label for="email">Email</label><input id="email" name="email" type="email" maxlength="200" required autocomplete="off">'
         . '<label for="role">Rol</label><select id="role" name="role"><option value="staff">Empleado (edita contenido)</option><option value="owner">Dueño (también administra usuarios)</option></select>'
         . '<button class="btn" type="submit">Agregar y enviar invitación</button></form></section>';
    } else echo '<p class="muted">Se alcanzó el máximo de ' . P_MAX_USERS . ' usuarios. Para sumar otro, eliminá uno.</p>';
  }, 'Hasta ' . P_MAX_USERS . ' personas pueden entrar al panel.');
}

function page_historial(): void {
  $pg = max(1, (int)($_GET['n'] ?? 1)); $per = 40;
  $db = p_db();
  $total = (int)$db->query('SELECT COUNT(*) FROM audit_log')->fetchColumn();
  $st = $db->prepare('SELECT * FROM audit_log ORDER BY id DESC LIMIT ? OFFSET ?');
  $st->bindValue(1, $per, PDO::PARAM_INT); $st->bindValue(2, ($pg - 1) * $per, PDO::PARAM_INT); $st->execute();
  $rows = $st->fetchAll();
  p_app_page('Historial', 'historial', function () use ($rows, $pg, $per, $total) {
    echo '<section class="card">';
    if (!$rows) echo '<p class="muted">Todavía no hay movimientos.</p>';
    else {
      echo '<div class="table-wrap"><table><thead><tr><th>Cuándo</th><th>Quién</th><th>Qué</th></tr></thead><tbody>';
      foreach ($rows as $r) echo '<tr><td>' . h(p_fmt_date((int)$r['at'])) . '</td><td>' . h($r['user_email'] ?: 'Sistema') . '</td><td>' . h(p_action_label($r['action'])) . ($r['detail'] ? '<small>' . h($r['detail']) . '</small>' : '') . '</td></tr>';
      echo '</tbody></table></div><nav class="pager">';
      if ($pg > 1) echo '<a class="btn btn-ghost sm" href="' . p_url('historial', ['n' => $pg - 1]) . '">← Más nuevos</a>';
      if ($pg * $per < $total) echo '<a class="btn btn-ghost sm" href="' . p_url('historial', ['n' => $pg + 1]) . '">Más viejos →</a>';
      echo '</nav>';
    }
    echo '</section>';
  }, 'Quién hizo qué y cuándo.');
}
