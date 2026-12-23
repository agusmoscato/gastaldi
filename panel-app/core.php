<?php
/**
 * Núcleo del panel: configuración, base SQLite, sesión, CSRF, límite de intentos, auditoría.
 * Todo lo sensible (base, sesiones, uploads) vive en la carpeta privada, FUERA de public_html.
 * Sin acceso web directo: _inc/ está bloqueada por .htaccess y cada archivo corta si no viene del panel.
 */
declare(strict_types=1);

defined('G_PANEL') or exit;

defined('G_PRIVATE') or define('G_PRIVATE', dirname(__DIR__));   // carpeta privada = padre de app/
const P_APP = __DIR__;

require_once G_WEB . '/api/_lib/mailer.php';   // g_config, g_data_dir, g_client_ip, g_send

const P_BASE = '/admin/';
const P_MIN_PASS = 10;
const P_MAX_USERS = 3;                 // sin contar al usuario de soporte (moscode)
const P_LOCK_MAX = 5;                  // intentos fallidos...
const P_LOCK_WINDOW = 900;             // ...cada 15 minutos
const P_SESSION_ABS = 8 * 3600;        // la sesión vence a las 8 h
const P_SESSION_IDLE = 3600;           // o a los 60 min sin uso
const P_RESET_TTL = 1800;              // link de recuperación: 30 min
const P_INVITE_TTL = 172800;           // link de alta de usuario nuevo: 48 h

function h(?string $s): string { return htmlspecialchars((string)$s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }

function p_cfg(): array { return g_config(); }
function p_is_https(): bool {
  return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https' && !empty(p_cfg()['trust_forwarded_for']));
}
/** Carpeta privada del panel (junto a config.php, fuera de la web). */
function p_dir(string $sub = ''): string {
  $dir = rtrim(g_data_dir(), '/\\') . ($sub !== '' ? '/' . $sub : '');
  if (!is_dir($dir)) @mkdir($dir, 0750, true);
  return $dir;
}
/** URL absoluta del panel para links en mails. Se toma de la config, nunca del encabezado Host (anti host-header injection). */
function p_public_url(): string {
  $c = p_cfg();
  return rtrim((string)($c['panel_url'] ?? (rtrim((string)($c['site_url'] ?? ''), '/') . P_BASE)), '/') . '/';
}
function p_url(string $page = '', array $q = []): string {
  $q = $page !== '' ? ['p' => $page] + $q : $q;
  return P_BASE . ($q ? '?' . http_build_query($q) : '');
}
/** Build de prueba (npm run paquetes → staging): marcador junto al mailer. El panel lo muestra y lo aclara en los mails. */
function p_is_staging(): bool { return is_file(G_WEB . '/api/_lib/staging.flag'); }
function p_ip(): string { return g_client_ip(p_cfg()); }
function p_hash(string $v): string { return hash_hmac('sha256', strtolower($v), (string)(p_cfg()['hmac_secret'] ?? '')); }

/* ---------- Base de datos ---------- */
function p_db(): PDO {
  static $db = null;
  if ($db) return $db;
  $file = p_dir() . '/panel.sqlite';
  $new = !is_file($file);
  $db = new PDO('sqlite:' . $file, null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
  if ($new) @chmod($file, 0640);
  $db->exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');
  p_migrate($db);
  return $db;
}
function p_migrate(PDO $db): void {
  $v = (int)$db->query('PRAGMA user_version')->fetchColumn();
  $steps = [
    1 => "
      CREATE TABLE users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        email TEXT NOT NULL UNIQUE COLLATE NOCASE,
        name TEXT NOT NULL DEFAULT '',
        role TEXT NOT NULL CHECK (role IN ('owner','staff','moscode')),
        pass_hash TEXT NOT NULL,
        pw_version INTEGER NOT NULL DEFAULT 1,
        must_change INTEGER NOT NULL DEFAULT 0,
        active INTEGER NOT NULL DEFAULT 1,
        created_at INTEGER NOT NULL,
        last_login INTEGER
      );
      CREATE TABLE reset_tokens (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        token_hash TEXT NOT NULL UNIQUE,
        kind TEXT NOT NULL DEFAULT 'reset',
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        used_at INTEGER
      );
      CREATE TABLE attempts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        kind TEXT NOT NULL,
        ip_hash TEXT NOT NULL,
        ident_hash TEXT NOT NULL DEFAULT '',
        at INTEGER NOT NULL
      );
      CREATE INDEX attempts_ip ON attempts(kind, ip_hash, at);
      CREATE INDEX attempts_ident ON attempts(kind, ident_hash, at);
      CREATE TABLE audit_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        at INTEGER NOT NULL,
        user_id INTEGER,
        user_email TEXT NOT NULL DEFAULT '',
        action TEXT NOT NULL,
        detail TEXT NOT NULL DEFAULT '',
        ip_hash TEXT NOT NULL DEFAULT ''
      );
      CREATE INDEX audit_at ON audit_log(at);
    ",
    2 => "
      CREATE TABLE content (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at INTEGER NOT NULL,
        updated_by TEXT NOT NULL DEFAULT ''
      );
      CREATE TABLE content_versions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        key TEXT NOT NULL,
        value TEXT NOT NULL,
        saved_at INTEGER NOT NULL,
        saved_by TEXT NOT NULL DEFAULT '',
        note TEXT NOT NULL DEFAULT ''
      );
      CREATE INDEX content_versions_key ON content_versions(key, id);
      CREATE TABLE meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);
    ",
    3 => "
      CREATE TABLE media (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL CHECK (kind IN ('image','video')),
        orig_name TEXT NOT NULL DEFAULT '',
        ext TEXT NOT NULL,
        mime TEXT NOT NULL,
        size INTEGER NOT NULL,
        w INTEGER NOT NULL DEFAULT 0,
        h INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'ready',      -- ready | needs_convert (HEIC que el navegador no pudo convertir)
        processed INTEGER NOT NULL DEFAULT 0,      -- 1 = ya optimizado (no se recodifica al publicar)
        alt TEXT NOT NULL DEFAULT '',
        sha256 TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL,
        created_by TEXT NOT NULL DEFAULT ''
      );
      CREATE TABLE rubros (
        id TEXT PRIMARY KEY,
        slug TEXT NOT NULL UNIQUE,
        nombre TEXT NOT NULL,
        descripcion TEXT NOT NULL DEFAULT '',
        media_id TEXT REFERENCES media(id) ON DELETE SET NULL,
        alt TEXT NOT NULL DEFAULT '',
        foco_x REAL, foco_y REAL,
        orden INTEGER NOT NULL DEFAULT 0,
        activo INTEGER NOT NULL DEFAULT 1,
        deleted_at INTEGER,
        updated_at INTEGER NOT NULL,
        updated_by TEXT NOT NULL DEFAULT ''
      );
      CREATE TABLE productos (
        id TEXT PRIMARY KEY,
        rubro_id TEXT NOT NULL REFERENCES rubros(id),
        nombre TEXT NOT NULL,
        descripcion TEXT NOT NULL DEFAULT '',
        variantes TEXT NOT NULL DEFAULT '[]',
        media_id TEXT REFERENCES media(id) ON DELETE SET NULL,
        alt TEXT NOT NULL DEFAULT '',
        foco_x REAL, foco_y REAL,
        orden INTEGER NOT NULL DEFAULT 0,
        activo INTEGER NOT NULL DEFAULT 1,
        destacado INTEGER NOT NULL DEFAULT 0,
        deleted_at INTEGER,
        updated_at INTEGER NOT NULL,
        updated_by TEXT NOT NULL DEFAULT ''
      );
      CREATE INDEX productos_rubro ON productos(rubro_id, orden);
      CREATE TABLE item_versions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        kind TEXT NOT NULL,
        item_id TEXT NOT NULL,
        value TEXT NOT NULL,
        saved_at INTEGER NOT NULL,
        saved_by TEXT NOT NULL DEFAULT '',
        note TEXT NOT NULL DEFAULT ''
      );
      CREATE INDEX item_versions_k ON item_versions(kind, item_id, id);
    ",
    // 4: error de conversión al publicar (p. ej. HEIC que no se pudo convertir) → status 'convert_failed' + mensaje
    4 => "ALTER TABLE media ADD COLUMN error TEXT NOT NULL DEFAULT '';",
  ];
  foreach ($steps as $n => $sql) {
    if ($n <= $v) continue;
    $db->beginTransaction();
    $db->exec($sql);
    $db->exec('PRAGMA user_version = ' . $n);
    $db->commit();
  }
}

/* ---------- Auditoría ---------- */
function p_audit(string $action, string $detail = '', ?array $user = null): void {
  $user ??= p_user();
  p_db()->prepare('INSERT INTO audit_log (at, user_id, user_email, action, detail, ip_hash) VALUES (?,?,?,?,?,?)')
    ->execute([time(), $user['id'] ?? null, $user['email'] ?? '', $action, mb_substr($detail, 0, 500), p_hash(p_ip())]);
}

/* ---------- Sesión ---------- */
function p_headers(): void {
  header_remove('X-Powered-By');
  header('Content-Type: text/html; charset=utf-8');
  header('Cache-Control: no-store, max-age=0');
  header('Pragma: no-cache');
  header('X-Robots-Tag: noindex, nofollow, noarchive');
  header('X-Content-Type-Options: nosniff');
  header('X-Frame-Options: DENY');
  header('Referrer-Policy: same-origin');   // con no-referrer Chrome manda Origin: null en los POST y el chequeo anti-CSRF fallaría
  header('Cross-Origin-Opener-Policy: same-origin');
  header('Permissions-Policy: camera=(self), microphone=(), geolocation=(), payment=(), usb=()');
  header("Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'" . (p_is_https() ? '; upgrade-insecure-requests' : ''));
  if (p_is_https()) header('Strict-Transport-Security: max-age=31536000; includeSubDomains');
}

function p_session_start(): void {
  if (session_status() === PHP_SESSION_ACTIVE) return;
  $dir = p_dir('sessions');
  ini_set('session.use_strict_mode', '1');
  ini_set('session.use_only_cookies', '1');
  ini_set('session.use_trans_sid', '0');
  ini_set('session.gc_maxlifetime', (string)P_SESSION_ABS);
  ini_set('session.sid_length', '48');
  session_save_path($dir);
  session_name('gast_admin');
  session_set_cookie_params([
    'lifetime' => 0,                       // cookie de sesión: se va al cerrar el navegador
    'path' => P_BASE,
    'secure' => p_is_https(),
    'httponly' => true,
    'samesite' => 'Strict',
  ]);
  session_start();
  $now = time();
  if (isset($_SESSION['born'])) {
    if ($now - (int)$_SESSION['born'] > P_SESSION_ABS || $now - (int)($_SESSION['last'] ?? 0) > P_SESSION_IDLE) {
      $expired = !empty($_SESSION['uid']);
      p_session_destroy();
      session_start();
      if ($expired) p_flash('err', 'Tu sesión venció por seguridad. Volvé a ingresar.');
    }
  }
  if (!isset($_SESSION['born'])) $_SESSION['born'] = $now;
  $_SESSION['last'] = $now;
  if (random_int(1, 50) === 1) p_session_gc($dir);
}
function p_session_gc(string $dir): void {
  foreach (glob($dir . '/sess_*') ?: [] as $f) if (@filemtime($f) < time() - P_SESSION_ABS) @unlink($f);
}
function p_session_destroy(): void {
  $_SESSION = [];
  if (session_status() === PHP_SESSION_ACTIVE) session_destroy();
  $p = session_get_cookie_params();
  setcookie(session_name(), '', ['expires' => time() - 3600, 'path' => $p['path'], 'secure' => $p['secure'], 'httponly' => true, 'samesite' => 'Strict']);
}
function p_flash(string $type, string $msg): void { $_SESSION['flash'][] = [$type, $msg]; }
function p_flashes(): array { $f = $_SESSION['flash'] ?? []; unset($_SESSION['flash']); return $f; }

/* ---------- CSRF ---------- */
function p_csrf(): string {
  if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(32));
  return $_SESSION['csrf'];
}
function p_csrf_field(): string { return '<input type="hidden" name="_csrf" value="' . h(p_csrf()) . '">'; }
/** Corta con 403 si la petición POST no trae el token o viene de otro origen. */
function p_csrf_check(): void {
  $ok = ($_SERVER['REQUEST_METHOD'] ?? '') === 'POST'
    && isset($_POST['_csrf']) && is_string($_POST['_csrf']) && !empty($_SESSION['csrf'])
    && hash_equals($_SESSION['csrf'], $_POST['_csrf']);
  if ($ok) {   // defensa extra: Origin/Referer, si vienen, tienen que ser de este mismo host
    $o = $_SERVER['HTTP_ORIGIN'] ?? $_SERVER['HTTP_REFERER'] ?? null;
    if ($o) { $oh = parse_url($o); $host = ($oh['host'] ?? '') . (isset($oh['port']) ? ':' . $oh['port'] : ''); $ok = strcasecmp($host, (string)($_SERVER['HTTP_HOST'] ?? '')) === 0; }
  }
  if (!$ok) {
    http_response_code(403);
    p_render_error('La página venció o la petición no es válida', 'Por seguridad no se hizo ningún cambio. Volvé al panel y probá de nuevo.');
  }
}

/* ---------- Límite de intentos ---------- */
/** Segundos que faltan para poder reintentar (0 = libre). Mira por IP y por usuario. */
function p_lock_remaining(string $kind, string $ident = '', int $max = P_LOCK_MAX): int {
  $db = p_db(); $now = time(); $until = 0;
  foreach ([['ip_hash', p_hash(p_ip())], ['ident_hash', $ident !== '' ? p_hash($ident) : null]] as [$col, $val]) {
    if ($val === null) continue;
    $st = $db->prepare("SELECT at FROM attempts WHERE kind=? AND $col=? AND at > ? ORDER BY at DESC LIMIT ?");
    $st->bindValue(1, $kind); $st->bindValue(2, $val); $st->bindValue(3, $now - P_LOCK_WINDOW, PDO::PARAM_INT); $st->bindValue(4, $max, PDO::PARAM_INT);
    $st->execute();
    $rows = $st->fetchAll(PDO::FETCH_COLUMN);
    if (count($rows) >= $max) $until = max($until, (int)end($rows) + P_LOCK_WINDOW);
  }
  return max(0, $until - $now);
}
function p_lock_hit(string $kind, string $ident = ''): void {
  $db = p_db();
  $db->prepare('INSERT INTO attempts (kind, ip_hash, ident_hash, at) VALUES (?,?,?,?)')->execute([$kind, p_hash(p_ip()), $ident !== '' ? p_hash($ident) : '', time()]);
  if (random_int(1, 40) === 1) $db->prepare('DELETE FROM attempts WHERE at < ?')->execute([time() - 86400]);
}
function p_lock_clear(string $kind, string $ident): void {
  p_db()->prepare('DELETE FROM attempts WHERE kind=? AND ident_hash=?')->execute([$kind, p_hash($ident)]);
}
function p_wait_text(int $secs): string {
  $m = max(1, (int)ceil($secs / 60));
  return $m === 1 ? '1 minuto' : "$m minutos";
}

/* ---------- Contraseñas ---------- */
function p_hash_password(string $pw): string {
  return password_hash($pw, defined('PASSWORD_ARGON2ID') ? PASSWORD_ARGON2ID : PASSWORD_BCRYPT, defined('PASSWORD_ARGON2ID') ? [] : ['cost' => 12]);
}
function p_password_error(string $pw, string $email = ''): ?string {
  if (mb_strlen($pw) < P_MIN_PASS) return 'La contraseña tiene que tener al menos ' . P_MIN_PASS . ' caracteres.';
  if (mb_strlen($pw) > 200) return 'La contraseña es demasiado larga (máximo 200 caracteres).';
  if ($email !== '' && strcasecmp($pw, $email) === 0) return 'La contraseña no puede ser igual al email.';
  if (preg_match('/^(.)\1+$/u', $pw) || preg_match('/^(0123456789|1234567890|contraseña|password|gastaldi)/i', $pw)) return 'Esa contraseña es muy fácil de adivinar. Elegí otra.';
  return null;
}

/* ---------- Usuario actual ---------- */
function p_user(): ?array {
  static $cache = [];
  $uid = (int)($_SESSION['uid'] ?? 0);
  if (!$uid) return null;
  if (array_key_exists($uid, $cache)) return $cache[$uid];
  $st = p_db()->prepare('SELECT * FROM users WHERE id=? AND active=1');
  $st->execute([$uid]);
  $u = $st->fetch() ?: null;
  if ($u && (int)$u['pw_version'] !== (int)($_SESSION['pwv'] ?? 0)) $u = null;   // la contraseña cambió: sesión inválida
  if (!$u) { $_SESSION = ['born' => time(), 'last' => time()]; }
  return $cache[$uid] = $u;
}
function p_login_session(array $u): void {
  session_regenerate_id(true);
  $_SESSION = ['uid' => (int)$u['id'], 'pwv' => (int)$u['pw_version'], 'born' => time(), 'last' => time(), 'csrf' => bin2hex(random_bytes(32))];
}
function p_find_user(string $email): ?array {
  $st = p_db()->prepare('SELECT * FROM users WHERE email=? COLLATE NOCASE');
  $st->execute([trim($email)]);
  return $st->fetch() ?: null;
}
function p_is_owner(?array $u): bool { return $u && in_array($u['role'], ['owner', 'moscode'], true); }
function p_role_label(string $r): string { return ['owner' => 'Dueño', 'staff' => 'Empleado', 'moscode' => 'Soporte Moscode'][$r] ?? $r; }

/** Intenta ingresar. Devuelve [usuario|null, mensaje de error|null]. */
function p_try_login(string $email, string $pass): array {
  $email = trim($email);
  $wait = p_lock_remaining('login', $email);
  if ($wait > 0) return [null, 'Demasiados intentos. Por seguridad, probá de nuevo en ' . p_wait_text($wait) . '.'];
  $u = $email !== '' && mb_strlen($email) <= 200 ? p_find_user($email) : null;
  static $dummy = null;
  $dummy ??= p_hash_password('dummy-password-for-timing');
  $ok = password_verify($pass, $u['pass_hash'] ?? $dummy) && $u && (int)$u['active'] === 1;
  if (!$ok) {
    p_lock_hit('login', $email);
    p_audit('auth.login_fail', 'Intento fallido para ' . mb_substr($email, 0, 100), $u ?: ['id' => null, 'email' => '']);
    $left = p_lock_remaining('login', $email);
    return [null, $left > 0 ? 'Demasiados intentos. Por seguridad, probá de nuevo en ' . p_wait_text($left) . '.' : 'El email o la contraseña no son correctos.'];
  }
  if (password_needs_rehash($u['pass_hash'], defined('PASSWORD_ARGON2ID') ? PASSWORD_ARGON2ID : PASSWORD_BCRYPT)) {
    p_db()->prepare('UPDATE users SET pass_hash=? WHERE id=?')->execute([p_hash_password($pass), $u['id']]);
  }
  p_lock_clear('login', $email);
  p_db()->prepare('UPDATE users SET last_login=? WHERE id=?')->execute([time(), $u['id']]);
  p_login_session($u);
  p_audit('auth.login', 'Ingresó al panel', $u);
  return [$u, null];
}

/* ---------- Tokens de un solo uso (recuperar contraseña / alta) ---------- */
function p_token_create(int $userId, string $kind, int $ttl): string {
  $db = p_db();
  $db->prepare('UPDATE reset_tokens SET used_at=? WHERE user_id=? AND used_at IS NULL')->execute([time(), $userId]);   // un solo link vigente por usuario
  $tok = bin2hex(random_bytes(32));
  $db->prepare('INSERT INTO reset_tokens (user_id, token_hash, kind, created_at, expires_at) VALUES (?,?,?,?,?)')->execute([$userId, hash('sha256', $tok), $kind, time(), time() + $ttl]);
  return $tok;
}
function p_token_lookup(string $tok): ?array {
  if (!preg_match('/^[a-f0-9]{64}$/', $tok)) return null;
  $st = p_db()->prepare('SELECT t.*, u.email, u.name, u.active FROM reset_tokens t JOIN users u ON u.id=t.user_id WHERE t.token_hash=? AND t.used_at IS NULL AND t.expires_at > ?');
  $st->execute([hash('sha256', $tok), time()]);
  $r = $st->fetch();
  return $r && (int)$r['active'] === 1 ? $r : null;
}
function p_set_password(int $userId, string $pw): void {
  $db = p_db();
  $db->prepare('UPDATE users SET pass_hash=?, pw_version=pw_version+1, must_change=0 WHERE id=?')->execute([p_hash_password($pw), $userId]);
  $db->prepare('UPDATE reset_tokens SET used_at=? WHERE user_id=? AND used_at IS NULL')->execute([time(), $userId]);
}
function p_mail(string $to, string $subject, string $text): bool {
  $body = preg_replace('~(https?://[^\s<]+)~', '<a href="$1">$1</a>', nl2br(h($text)));   // links clickeables (ya escapados)
  $html = '<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#111">' . $body . '</div>';
  if (p_is_staging()) $subject = '[PRUEBA] ' . $subject;
  return g_send(p_cfg(), $to, $subject, $text, $html);
}

function p_render_error(string $title, string $msg): never {
  p_headers();
  echo '<!doctype html><html lang="es-AR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>' . h($title) . '</title><link rel="stylesheet" href="' . P_BASE . 'assets/admin.css"></head><body class="auth"><main class="auth-card"><h1>' . h($title) . '</h1><p>' . h($msg) . '</p><p><a class="btn" href="' . P_BASE . '">Volver al panel</a></p></main></body></html>';
  exit;
}
