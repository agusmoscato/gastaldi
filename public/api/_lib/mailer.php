<?php
/**
 * Núcleo de los formularios: seguridad, validación, antispam y envío con mail() nativo.
 * Sin dependencias. Acceso directo bloqueado por _lib/.htaccess.
 */
declare(strict_types=1);

const GASTALDI_MAX_BODY = 20000;

/* ---------- Configuración privada ---------- */
function g_config(): array {
  static $cfg = null;
  if ($cfg !== null) return $cfg;
  $ptr = __DIR__ . '/private-path.php';   // opcional (lo escribe el deploy): carpeta privada en una ruta no estándar (p. ej. el staging)
  $ptrDir = is_file($ptr) ? require $ptr : null;
  $candidates = array_filter([
    getenv('GASTALDI_CONFIG') ?: null,
    is_string($ptrDir) && $ptrDir !== '' ? rtrim($ptrDir, '/\\') . '/config.php' : null,
    g_outer_private(dirname(__DIR__, 2)),                       // sitio en una carpeta dentro del public_html de otro dominio
    dirname(__DIR__, 3) . '/gastaldi-private/config.php',      // hermana de public_html (fuera de la web)
    dirname($_SERVER['DOCUMENT_ROOT'] ?? __DIR__) . '/gastaldi-private/config.php',
    __DIR__ . '/config.php',                                    // plan B: esta carpeta está bloqueada
  ]);
  foreach ($candidates as $f) {
    if (is_file($f)) { $c = require $f; if (is_array($c)) {
      // Un mail que quedó «COMPLETAR» cuenta como vacío: no se intenta mandar a una dirección inválida.
      foreach (['mail_to', 'mail_to_staging', 'mail_from', 'aviso_to'] as $k) if (is_string($c[$k] ?? null) && stripos($c[$k], 'COMPLETAR') !== false) $c[$k] = '';
      $c['_path'] = $f; return $cfg = $c;
    } }
  }
  return $cfg = [];
}

/** …/domains/otro/public_html/gastaldi → …/domains/otro/gastaldi-private/config.php (al lado del public_html de afuera). */
function g_outer_private(string $web): ?string {
  $w = str_replace('\\', '/', $web); $i = strrpos($w, '/public_html/');
  return $i === false ? null : substr($w, 0, $i) . '/gastaldi-private/config.php';
}

function g_data_dir(): string {
  $c = g_config();
  $dir = $c['data_dir'] ?? null;
  if (!$dir && !empty($c['_path']) && dirname($c['_path']) !== __DIR__) $dir = dirname($c['_path']) . '/data';
  if (!$dir) $dir = sys_get_temp_dir() . '/gastaldi';
  if (!is_dir($dir)) @mkdir($dir, 0750, true);
  return $dir;
}

function g_boot(): void {
  ini_set('display_errors', '0');
  ini_set('html_errors', '0');
  ini_set('log_errors', '1');
  ini_set('error_log', g_data_dir() . '/php-errors.log');
  mb_internal_encoding('UTF-8');
  date_default_timezone_set('America/Argentina/Buenos_Aires');
  header('Content-Type: application/json; charset=utf-8');
  header('Cache-Control: no-store');
  header('X-Content-Type-Options: nosniff');
}

function g_out(int $code, array $data): never {
  http_response_code($code);
  echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
  exit;
}

function g_log(string $msg): void { error_log('[gastaldi] ' . $msg); }

/* ---------- Origen ---------- */
function g_host_of(?string $url): ?string {
  if (!$url) return null;
  $h = parse_url($url, PHP_URL_HOST);
  return is_string($h) ? strtolower($h) : null;
}
function g_origin_ok(array $c): bool {
  $allowed = array_map('strtolower', $c['allowed_hosts'] ?? []);
  if (!empty($c['allow_local'])) $allowed = array_merge($allowed, ['localhost', '127.0.0.1', '[::1]']);
  $host = g_host_of($_SERVER['HTTP_ORIGIN'] ?? null) ?? g_host_of($_SERVER['HTTP_REFERER'] ?? null);
  return $host !== null && in_array($host, $allowed, true);
}

/* ---------- Token de tiempo firmado (HMAC) ---------- */
function g_sign(string $ts, array $c): string { return hash_hmac('sha256', 'form|' . $ts, (string)$c['hmac_secret']); }

function g_issue_token(): never {
  g_boot();
  $c = g_config();
  if (empty($c['hmac_secret'])) { g_log('config.php no encontrado o sin hmac_secret'); g_out(500, ['ok' => false, 'errors' => ['_' => 'Error de configuración del servidor.']]); }
  if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') { header('Allow: GET'); g_out(405, ['ok' => false, 'errors' => ['_' => 'Método no permitido.']]); }
  if (!g_origin_ok($c) && !empty($_SERVER['HTTP_ORIGIN'])) g_out(403, ['ok' => false, 'errors' => ['_' => 'Origen no permitido.']]);
  $ts = (string)time();
  g_out(200, ['ok' => true, 't' => $ts, 's' => g_sign($ts, $c)]);
}

/* ---------- Límite por IP (archivo con flock) ---------- */
function g_client_ip(array $c): string {
  $ip = $_SERVER['REMOTE_ADDR'] ?? '0.0.0.0';
  if (!empty($c['trust_forwarded_for']) && !empty($_SERVER['HTTP_X_FORWARDED_FOR'])) {
    $first = trim(explode(',', $_SERVER['HTTP_X_FORWARDED_FOR'])[0]);
    if (filter_var($first, FILTER_VALIDATE_IP)) $ip = $first;
  }
  return $ip;
}
/** true = puede enviar (y registra el intento). false = superó el límite. */
function g_rate_ok(array $c): bool {
  $max = (int)($c['rate_limit']['max'] ?? 5);
  $win = (int)($c['rate_limit']['window'] ?? 3600);
  $file = g_data_dir() . '/rate.json';
  $fh = @fopen($file, 'c+');
  if (!$fh) { g_log('no se pudo abrir rate.json'); return true; }
  flock($fh, LOCK_EX);
  $raw = stream_get_contents($fh);
  $all = $raw ? (json_decode($raw, true) ?: []) : [];
  $now = time();
  $key = hash('sha256', g_client_ip($c) . '|' . $c['hmac_secret']);   // la IP no queda en claro
  foreach ($all as $k => $times) {
    $all[$k] = array_values(array_filter($times, fn($t) => $t > $now - $win));
    if (!$all[$k]) unset($all[$k]);
  }
  $mine = $all[$key] ?? [];
  $ok = count($mine) < $max;
  if ($ok) { $mine[] = $now; $all[$key] = $mine; }
  ftruncate($fh, 0); rewind($fh); fwrite($fh, json_encode($all)); fflush($fh);
  flock($fh, LOCK_UN); fclose($fh);
  return $ok;
}

/* ---------- Turnstile (opcional) ---------- */
function g_turnstile_ok(array $c, ?string $token): bool {
  if (empty($c['turnstile']['enabled'])) return true;
  if (!$token) return false;
  $ctx = stream_context_create(['http' => ['method' => 'POST', 'timeout' => 6, 'header' => "Content-Type: application/x-www-form-urlencoded\r\n",
    'content' => http_build_query(['secret' => $c['turnstile']['secret'] ?? '', 'response' => $token, 'remoteip' => g_client_ip($c)])]]);
  $res = @file_get_contents('https://challenges.cloudflare.com/turnstile/v0/siteverify', false, $ctx);
  $j = $res ? json_decode($res, true) : null;
  return is_array($j) && !empty($j['success']);
}

/* ---------- Validación ---------- */
/** @param array<string,array{label:string,min:int,max:int,type:string,msg:string}> $spec */
function g_validate(array $in, array $spec, array $rubros): array {
  $data = []; $errors = [];
  foreach ($spec as $f => $r) {
    $raw = $in[$f] ?? '';
    $v = is_string($raw) ? $raw : '';
    $multiline = $r['type'] === 'textarea';
    // Anti header-injection: sin saltos de línea en campos de una sola línea
    if (!$multiline && preg_match('/[\r\n\0]/', $v)) { $errors[$f] = 'Caracteres no permitidos.'; continue; }
    $v = trim(str_replace(["\0", "\r"], '', $v));
    $len = mb_strlen($v);
    if ($len === 0 && $r['min'] === 0) { $data[$f] = ''; continue; }
    if ($len < $r['min'] || $len > $r['max']) { $errors[$f] = $r['msg']; continue; }
    if ($r['type'] === 'email' && !filter_var($v, FILTER_VALIDATE_EMAIL)) { $errors[$f] = $r['msg']; continue; }
    if ($r['type'] === 'tel' && !preg_match('/^[0-9+()\-\s.]{6,30}$/', $v)) { $errors[$f] = $r['msg']; continue; }
    if ($r['type'] === 'rubro' && !in_array($v, $rubros, true)) { $errors[$f] = $r['msg']; continue; }
    $data[$f] = $v;
  }
  return [$data, $errors];
}

/* ---------- Mail ---------- */
function g_h(string $s): string { return htmlspecialchars($s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }
function g_subject(string $s): string { return mb_encode_mimeheader(preg_replace('/[\r\n]+/', ' ', $s), 'UTF-8', 'B', "\r\n"); }
function g_b64(string $s): string { return rtrim(chunk_split(base64_encode($s), 76, "\r\n")); }

function g_send(array $c, string $to, string $subject, string $text, string $html, ?string $replyTo = null): bool {
  $from = (string)$c['mail_from'];
  $fromName = preg_replace('/[\r\n"<>]+/', '', (string)($c['from_name'] ?? 'Web'));
  $b = 'gst_' . bin2hex(random_bytes(12));
  $h = [
    'From: ' . mb_encode_mimeheader($fromName, 'UTF-8', 'B') . " <{$from}>",
    'MIME-Version: 1.0',
    'Content-Type: multipart/alternative; boundary="' . $b . '"',
    'X-Mailer: Gastaldi-Web',
  ];
  if ($replyTo) $h[] = 'Reply-To: ' . $replyTo;   // ya validado con filter_var y sin \r\n
  $body = "--{$b}\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n" . g_b64($text)
        . "\r\n--{$b}\r\nContent-Type: text/html; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n" . g_b64($html)
        . "\r\n--{$b}--\r\n";
  $subj = g_subject($subject);
  if (($c['mail_transport'] ?? 'mail') === 'file') {   // SOLO PRUEBAS
    $file = $c['mail_file'] ?? (g_data_dir() . '/mails.log');
    return (bool)@file_put_contents($file, "To: {$to}\r\nSubject: {$subj}\r\n" . implode("\r\n", $h) . "\r\n\r\n{$body}\r\n=====\r\n", FILE_APPEND | LOCK_EX);
  }
  return @mail($to, $subj, $body, implode("\r\n", $h), '-f' . $from);
}

function g_mail_html(string $title, array $rows, array $meta): string {
  $tr = '';
  foreach ($rows as $label => $val) {
    $tr .= '<tr><th align="left" valign="top" style="padding:10px 14px;background:#f4f1ea;border-bottom:1px solid #e0d8c6;width:34%;font-size:14px">' . g_h($label)
         . '</th><td style="padding:10px 14px;border-bottom:1px solid #e0d8c6;font-size:15px">' . nl2br(g_h($val)) . '</td></tr>';
  }
  $m = '';
  foreach ($meta as $k => $v) $m .= g_h($k) . ': ' . g_h($v) . '<br>';
  return '<!doctype html><html lang="es"><body style="margin:0;background:#ffffff;font-family:Arial,Helvetica,sans-serif;color:#16181a">'
    . '<div style="max-width:640px;margin:0 auto"><div style="background:#16181a;color:#fff;padding:18px 20px;font-size:20px;font-weight:bold">' . g_h($title) . '</div>'
    . '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;border:1px solid #e0d8c6">' . $tr . '</table>'
    . '<p style="color:#5b5f5c;font-size:12px;line-height:1.6;padding:10px 4px">' . $m . '</p></div></body></html>';
}

/* ---------- Flujo principal ---------- */
/**
 * @param string $kind 'contacto' | 'mayorista'
 * @param array $spec campos validados
 * @param callable $subjectFn fn(array $data): string
 */
/**
 * Casilla de destino de cada formulario. Se carga desde el panel (base privada, nunca en el JavaScript público);
 * si no hay una válida, se usa mail_to de config.php. $kind: 'contacto' | 'mayorista'.
 */
function g_recipient(string $kind, array $c): string {
  $default = (string)($c['mail_to'] ?? '');
  $db = g_data_dir() . '/panel.sqlite';
  if (!is_file($db) || !in_array('sqlite', PDO::getAvailableDrivers(), true)) return $default;
  try {
    $pdo = new PDO('sqlite:' . $db, null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
    $pdo->exec('PRAGMA busy_timeout=2000');
    $row = $pdo->query("SELECT value FROM content WHERE key='mails'")->fetchColumn();
    $m = $row ? json_decode((string)$row, true) : null;
    $mail = is_array($m) ? trim((string)($m[$kind === 'mayorista' ? 'mayoristas' : 'contacto'] ?? '')) : '';
    return filter_var($mail, FILTER_VALIDATE_EMAIL) && !preg_match('/[\r\n]/', $mail) ? $mail : $default;
  } catch (Throwable $e) { g_log('no se pudo leer el mail de destino del panel: ' . $e->getMessage()); return $default; }
}

function g_handle(string $kind, array $spec, callable $subjectFn, string $title): never {
  g_boot();
  $c = g_config();
  $c['mail_to'] = g_recipient($kind, $c);
  // Build de prueba (marcador staging.flag junto a este archivo): nunca escribe al cliente; usa mail_to_staging o no envía.
  if (is_file(__DIR__ . '/staging.flag')) $c['mail_to'] = (string)($c['mail_to_staging'] ?? '');
  if (empty($c['hmac_secret']) || empty($c['mail_to']) || empty($c['mail_from'])) {
    g_log('config.php no encontrado o incompleto'); g_out(500, ['ok' => false, 'errors' => ['_' => 'No pudimos procesar el envío. Escribinos por WhatsApp.']]);
  }
  if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') { header('Allow: POST'); g_out(405, ['ok' => false, 'errors' => ['_' => 'Método no permitido.']]); }
  if (!g_origin_ok($c)) { g_log('origen rechazado: ' . ($_SERVER['HTTP_ORIGIN'] ?? $_SERVER['HTTP_REFERER'] ?? '-')); g_out(403, ['ok' => false, 'errors' => ['_' => 'Origen no permitido.']]); }
  if (stripos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') === false) g_out(400, ['ok' => false, 'errors' => ['_' => 'Solicitud inválida.']]);
  if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0) > GASTALDI_MAX_BODY) g_out(400, ['ok' => false, 'errors' => ['_' => 'Solicitud demasiado grande.']]);
  $in = json_decode((string)file_get_contents('php://input', false, null, 0, GASTALDI_MAX_BODY + 1), true);
  if (!is_array($in)) g_out(400, ['ok' => false, 'errors' => ['_' => 'Solicitud inválida.']]);

  // Antispam silencioso: el bot cree que salió bien.
  if (!empty($in['website'])) { g_log('honeypot'); g_out(200, ['ok' => true]); }
  $ts = is_string($in['_t'] ?? null) ? $in['_t'] : '';
  $sig = is_string($in['_s'] ?? null) ? $in['_s'] : '';
  if (!ctype_digit($ts) || !hash_equals(g_sign($ts, $c), $sig)) g_out(400, ['ok' => false, 'errors' => ['_' => 'La página venció. Recargala e intentá de nuevo.']]);
  $age = time() - (int)$ts;
  if ($age > 6 * 3600) g_out(400, ['ok' => false, 'errors' => ['_' => 'La página venció. Recargala e intentá de nuevo.']]);
  if ($age < (int)($c['min_seconds'] ?? 3)) { g_log('trampa de tiempo'); g_out(200, ['ok' => true]); }
  if (!g_turnstile_ok($c, is_string($in['cf-turnstile-response'] ?? null) ? $in['cf-turnstile-response'] : null)) g_out(400, ['ok' => false, 'errors' => ['_' => 'No pudimos verificar que sos una persona. Recargá e intentá de nuevo.']]);

  $site = require __DIR__ . '/site.php';
  [$data, $errors] = g_validate($in, $spec, $kind === 'mayorista' ? ($site['rubrosMayoristas'] ?? $site['rubros']) : $site['rubros']);   // el formulario de Mayoristas tiene su propia lista (la edita el panel)
  if ($errors) g_out(400, ['ok' => false, 'errors' => $errors]);

  $links = preg_match_all('~https?://|www\.~i', implode(' ', $data));
  if ($links > (int)($c['max_links'] ?? 3)) { g_log('demasiados links'); g_out(200, ['ok' => true]); }

  if (!g_rate_ok($c)) { header('Retry-After: 3600'); g_out(429, ['ok' => false, 'errors' => ['_' => 'Enviaste muchas consultas seguidas. Probá más tarde o escribinos por WhatsApp.']]); }

  // Cuerpo
  $rows = [];
  foreach ($spec as $f => $r) if (($data[$f] ?? '') !== '') $rows[$r['label']] = $data[$f];
  $pagina = is_string($in['pagina'] ?? null) ? preg_replace('~[^A-Za-z0-9/_\-.#?=&]~', '', mb_substr($in['pagina'], 0, 120)) : '';
  $meta = ['Fecha' => date('d/m/Y H:i') . ' (hora de Argentina)', 'Página de origen' => ($c['site_url'] ?? '') . $pagina];
  $text = $title . "\n" . str_repeat('=', mb_strlen($title)) . "\n\n";
  foreach ($rows as $l => $v) $text .= $l . ":\n" . $v . "\n\n";
  foreach ($meta as $k => $v) $text .= $k . ': ' . $v . "\n";
  $html = g_mail_html($title, $rows, $meta);

  if (!g_send($c, (string)$c['mail_to'], $subjectFn($data), $text, $html, $data['email'])) {
    g_log('mail() falló al enviar a destino'); g_out(500, ['ok' => false, 'errors' => ['_' => 'No pudimos enviar el mensaje. Escribinos por WhatsApp.']]);
  }

  // Confirmación al usuario (opcional)
  if (($c['confirmation_enabled'] ?? true) && !empty($data['email'])) {
    $wa = '';
    $waT = '';
    foreach ($c['whatsapp'] ?? [] as $l) { $wa .= '<li>' . g_h($l['etiqueta']) . ': <strong>' . g_h($l['visible']) . '</strong></li>'; $waT .= '  - ' . $l['etiqueta'] . ': ' . $l['visible'] . "\n"; }
    $name = g_h($data['nombre'] ?? '');
    $ch = '<!doctype html><html lang="es"><body style="font-family:Arial,Helvetica,sans-serif;color:#16181a;max-width:560px;margin:0 auto"><div style="background:#16181a;color:#fff;padding:18px 20px;font-size:20px;font-weight:bold">' . g_h($c['site_name'] ?? '') . '</div>'
       . '<p style="font-size:16px;line-height:1.5">Hola ' . $name . ', recibimos tu consulta y te respondemos a la brevedad.</p>'
       . '<p style="font-size:16px;line-height:1.5">Si es urgente, escribinos por WhatsApp:</p><ul style="font-size:16px;line-height:1.7">' . $wa . '</ul>'
       . '<p style="color:#5b5f5c;font-size:12px">Este es un mensaje automático. Si no enviaste esta consulta, ignorá este mail.</p></body></html>';
    $ct = 'Hola ' . ($data['nombre'] ?? '') . ", recibimos tu consulta y te respondemos a la brevedad.\n\nSi es urgente, escribinos por WhatsApp:\n" . $waT . "\nEste es un mensaje automático. Si no enviaste esta consulta, ignorá este mail.\n";
    if (!g_send($c, $data['email'], 'Recibimos tu consulta — ' . ($c['site_name'] ?? ''), $ct, $ch, $c['mail_to'])) g_log('confirmación no enviada');
  }
  g_out(200, ['ok' => true]);
}
