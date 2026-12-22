<?php
/**
 * Subida y almacenamiento de fotos y videos.
 *  - Subida EN PARTES de 2 MB, reanudable: init → chunk (varias) → finish; "status" dice qué partes llegaron.
 *  - Se valida por el CONTENIDO real (firma del archivo), nunca por la extensión ni por el tipo que declara el navegador.
 *  - Las fotos se re-codifican en el servidor: se aplica la orientación EXIF y se descartan TODOS los metadatos (GPS incluido).
 *  - Todo queda en gastaldi-private/data/uploads (fuera de la web); se ve solo con sesión, a través de ?p=media.
 */
declare(strict_types=1);
defined('G_PANEL') or exit;

const P_CHUNK = 2 * 1024 * 1024;
const P_IMG_MAX_SIDE = 3000;
const P_THUMB_SIDE = 480;
const P_IMG_MAX_BYTES = 40 * 1024 * 1024;      // tope de lo que se acepta de una foto (la web ya las achica a ~1 MB)
const P_VIDEO_MAX_BYTES_DEFAULT = 600 * 1024 * 1024;

function pm_video_max(): int { return (int)((p_cfg()['upload_max_video_mb'] ?? 600) * 1024 * 1024); }
function pm_dir(string $sub = ''): string {
  $base = p_dir('uploads');
  foreach (['media', 'tmp'] as $d) if (!is_dir("$base/$d")) @mkdir("$base/$d", 0750, true);
  if (!is_file("$base/.htaccess")) @file_put_contents("$base/.htaccess", "# Nada de esta carpeta se sirve ni se ejecuta desde la web.\nRequire all denied\n<IfModule mod_php.c>\n  php_flag engine off\n</IfModule>\n");
  return $sub === '' ? $base : "$base/$sub";
}

function pm_json(array $data, int $code = 200): never {
  http_response_code($code);
  header('Content-Type: application/json; charset=utf-8');
  echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
  exit;
}
function pm_fail(string $msg, int $code = 400): never { pm_json(['ok' => false, 'error' => $msg], $code); }

/* ---------- Tipo real por contenido ---------- */
/** @return array{kind:string,ext:string,mime:string}|null */
function pm_sniff(string $head): ?array {
  if (strncmp($head, "\xFF\xD8\xFF", 3) === 0) return ['kind' => 'image', 'ext' => 'jpg', 'mime' => 'image/jpeg'];
  if (strncmp($head, "\x89PNG\r\n\x1A\n", 8) === 0) return ['kind' => 'image', 'ext' => 'png', 'mime' => 'image/png'];
  if (strlen($head) >= 12 && substr($head, 0, 4) === 'RIFF' && substr($head, 8, 4) === 'WEBP') return ['kind' => 'image', 'ext' => 'webp', 'mime' => 'image/webp'];
  if (strlen($head) >= 12 && substr($head, 4, 4) === 'ftyp') {
    $brand = substr($head, 8, 4);
    if (in_array($brand, ['avif', 'avis'], true)) return ['kind' => 'image', 'ext' => 'avif', 'mime' => 'image/avif'];
    if (in_array($brand, ['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'mif1', 'msf1'], true)) return ['kind' => 'image', 'ext' => 'heic', 'mime' => 'image/heic'];
    if ($brand === 'qt  ') return ['kind' => 'video', 'ext' => 'mov', 'mime' => 'video/quicktime'];
    if (in_array($brand, ['isom', 'iso2', 'iso4', 'iso5', 'iso6', 'mp41', 'mp42', 'avc1', 'M4V ', 'dash', 'MSNV'], true)) return ['kind' => 'video', 'ext' => 'mp4', 'mime' => 'video/mp4'];
  }
  return null;
}

/* ---------- Procesamiento de fotos ---------- */
function pm_memory_limit(): int {
  $v = trim((string)ini_get('memory_limit'));
  if ($v === '-1' || $v === '') return PHP_INT_MAX;
  $n = (int)$v; return match (strtolower(substr($v, -1))) { 'g' => $n << 30, 'm' => $n << 20, 'k' => $n << 10, default => $n };
}
/** Aplica la orientación EXIF y devuelve la imagen GD ya derecha. */
function pm_orient(\GdImage $im, string $bytes, string $mime): \GdImage {
  if ($mime !== 'image/jpeg' || !function_exists('exif_read_data')) return $im;
  $tmp = 'data://image/jpeg;base64,' . base64_encode(substr($bytes, 0, 262144));   // el EXIF está al principio
  $ex = @exif_read_data($tmp);
  $o = (int)($ex['Orientation'] ?? 1);
  // GD: ángulo positivo = antihorario. 5 = trasponer, 7 = transversa.
  $rot = fn(\GdImage $i, int $deg) => imagerotate($i, $deg, 0) ?: $i;
  switch ($o) {
    case 2: imageflip($im, IMG_FLIP_HORIZONTAL); break;
    case 3: $im = $rot($im, 180); break;
    case 4: imageflip($im, IMG_FLIP_VERTICAL); break;
    case 5: $im = $rot($im, -90); imageflip($im, IMG_FLIP_HORIZONTAL); break;
    case 6: $im = $rot($im, -90); break;
    case 7: $im = $rot($im, 90); imageflip($im, IMG_FLIP_HORIZONTAL); break;
    case 8: $im = $rot($im, 90); break;
  }
  return $im;
}
function pm_scale(\GdImage $im, int $max): \GdImage {
  $w = imagesx($im); $h = imagesy($im);
  if (max($w, $h) <= $max) return $im;
  $k = $max / max($w, $h);
  return imagescale($im, max(1, (int)round($w * $k)), max(1, (int)round($h * $k)), IMG_BICUBIC) ?: $im;
}
/**
 * Re-codifica una foto: orientación aplicada, máximo 3000 px, SIN metadatos.
 * @return array{path:string,thumb:string,ext:string,mime:string,w:int,h:int}
 * @throws RuntimeException con un mensaje apto para mostrar
 */
function pm_process_image(string $src, array $sn, string $dstBase): array {
  $bytes = (string)file_get_contents($src);
  $info = @getimagesizefromstring($bytes);
  if (!$info) throw new RuntimeException('No pudimos leer esa foto. Probá con otra o guardala como JPG.');
  [$w, $h] = $info;
  if ($w < 1 || $h < 1 || $w * $h > 120_000_000) throw new RuntimeException('Esa foto es enorme. Achicala antes de subirla (alcanza con 3000 px de lado).');
  if ($w * $h * 9 > pm_memory_limit() * 0.8) throw new RuntimeException('La foto es demasiado pesada para procesarla. Achicala o sacala de nuevo con menos resolución.');
  $im = @imagecreatefromstring($bytes);
  if (!$im) throw new RuntimeException('No pudimos leer esa foto. Probá con otra o guardala como JPG.');
  $im = pm_orient($im, $bytes, $sn['mime']);
  $sc = pm_scale($im, P_IMG_MAX_SIDE); if ($sc !== $im) { imagedestroy($im); $im = $sc; }   // liberar el original enseguida
  $alpha = $sn['ext'] === 'png' && ((ord($bytes[25] ?? "\0") & 4) === 4 || str_contains(substr($bytes, 0, 4096), 'tRNS'));
  $ext = $alpha ? 'png' : 'jpg';
  $path = "$dstBase.$ext";
  if ($alpha) { imagesavealpha($im, true); imagepng($im, $path, 7); }
  else {
    if (!imageistruecolor($im)) imagepalettetotruecolor($im);
    imageinterlace($im, true); imagejpeg($im, $path, 88);   // jpeg nuevo = sin EXIF, sin GPS, sin miniatura embebida
  }
  $th = pm_scale($im, P_THUMB_SIDE); $thumb = $dstBase . '-t.jpg';
  if ($alpha) { $bg = imagecreatetruecolor(imagesx($th), imagesy($th)); imagefill($bg, 0, 0, imagecolorallocate($bg, 255, 255, 255)); imagecopy($bg, $th, 0, 0, 0, 0, imagesx($th), imagesy($th)); $th = $bg; }
  imagejpeg($th, $thumb, 80);
  $out = ['path' => $path, 'thumb' => $thumb, 'ext' => $ext, 'mime' => $alpha ? 'image/png' : 'image/jpeg', 'w' => imagesx($im), 'h' => imagesy($im)];
  imagedestroy($im);
  return $out;
}

/* ---------- Alta del medio en la base ---------- */
function pm_new_id(): string { return bin2hex(random_bytes(12)); }
function pm_row(string $id): ?array { $st = p_db()->prepare('SELECT * FROM media WHERE id=?'); $st->execute([$id]); return $st->fetch() ?: null; }
function pm_file(array $m, bool $thumb = false): string { return pm_dir('media') . '/' . $m['id'] . ($thumb ? '-t.jpg' : '.' . $m['ext']); }

/** Registra un archivo ya en disco (lo usan la subida y la importación). Devuelve la fila. */
function pm_register(string $tmpFile, string $origName, bool $processed = false, string $alt = '', string $by = ''): array {
  $fh = fopen($tmpFile, 'rb'); $head = (string)fread($fh, 64); fclose($fh);
  $sn = pm_sniff($head);
  if (!$sn) throw new RuntimeException('Ese tipo de archivo no se acepta. Fotos: JPG, PNG, WebP o AVIF. Videos: MP4 o MOV.');
  $size = (int)filesize($tmpFile); $id = pm_new_id(); $base = pm_dir('media') . '/' . $id;
  $name = mb_substr(preg_replace('/[^\p{L}\p{N}._ -]+/u', '', basename(str_replace('\\', '/', $origName))) ?: 'archivo', 0, 120);
  if ($sn['kind'] === 'video') {
    if ($size > pm_video_max()) throw new RuntimeException('El video pesa más de ' . (int)(pm_video_max() / 1048576) . ' MB.');
    if (!@rename($tmpFile, "$base.{$sn['ext']}") && !@copy($tmpFile, "$base.{$sn['ext']}")) throw new RuntimeException('No pudimos guardar el video.');
    $m = ['kind' => 'video', 'ext' => $sn['ext'], 'mime' => $sn['mime'], 'w' => 0, 'h' => 0, 'status' => 'ready'];
  } elseif ($sn['ext'] === 'heic') {
    if ($size > P_IMG_MAX_BYTES) throw new RuntimeException('La foto pesa demasiado.');
    if (!@rename($tmpFile, "$base.heic") && !@copy($tmpFile, "$base.heic")) throw new RuntimeException('No pudimos guardar la foto.');
    $m = ['kind' => 'image', 'ext' => 'heic', 'mime' => 'image/heic', 'w' => 0, 'h' => 0, 'status' => 'needs_convert'];   // se convierte a JPG al publicar (el navegador no pudo)
  } else {
    if ($size > P_IMG_MAX_BYTES) throw new RuntimeException('La foto pesa más de ' . (int)(P_IMG_MAX_BYTES / 1048576) . ' MB. Achicala antes de subirla.');
    $r = pm_process_image($tmpFile, $sn, $base);
    @unlink($tmpFile);
    $m = ['kind' => 'image', 'ext' => $r['ext'], 'mime' => $r['mime'], 'w' => $r['w'], 'h' => $r['h'], 'status' => 'ready'];
  }
  $file = "$base.{$m['ext']}"; $final = (int)filesize($file);
  p_db()->prepare('INSERT INTO media (id, kind, orig_name, ext, mime, size, w, h, status, processed, alt, sha256, created_at, created_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
    ->execute([$id, $m['kind'], $name, $m['ext'], $m['mime'], $final, $m['w'], $m['h'], $m['status'], $processed ? 1 : 0, mb_substr($alt, 0, 200), hash_file('sha256', $file), time(), $by]);
  return pm_row($id);
}
/**
 * Aplica el reporte de scripts/panel-media.mjs ({ ok: [ids], failed: [{ id, error }] }).
 * Las que fallaron quedan 'convert_failed' con el motivo: el panel lo muestra en esa foto y el export deja de usarla
 * (la web sigue con la foto anterior), así una foto rota nunca corta la publicación. Devuelve cuántas marcó.
 */
function pm_apply_report(array $rep): int {
  $db = p_db(); $n = 0;
  $fail = $db->prepare("UPDATE media SET status='convert_failed', error=? WHERE id=? AND status<>'convert_failed'");
  foreach ((array)($rep['failed'] ?? []) as $f) {
    $id = (string)($f['id'] ?? '');
    if (!preg_match('/^[a-f0-9]{24}$/', $id)) continue;
    $fail->execute([mb_substr((string)($f['error'] ?? 'No se pudo convertir'), 0, 300), $id]);
    if ($fail->rowCount()) { $n++; p_audit('media.convert_failed', $id . ': ' . (string)($f['error'] ?? ''), ['id' => null, 'email' => 'publicación']); }
  }
  return $n;
}
function pm_failed_message(array $m): string {
  return 'No pudimos convertir esta foto' . ($m['ext'] === 'heic' ? ' (formato HEIC del iPhone)' : '') . ' al publicar. En la web sigue la foto anterior. Volvé a subirla: desde el iPhone con «Elegir foto», o guardada como JPG.';
}
function pm_public(array $m): array {
  return ['id' => $m['id'], 'kind' => $m['kind'], 'status' => $m['status'], 'w' => (int)$m['w'], 'h' => (int)$m['h'], 'name' => $m['orig_name'],
    'url' => P_BASE . '?p=media&id=' . $m['id'], 'thumb' => P_BASE . '?p=media&id=' . $m['id'] . '&v=thumb'];
}

/* ---------- API de subida (JSON) ---------- */
function pm_csrf_header(): void {
  $tok = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
  $ok = $tok !== '' && !empty($_SESSION['csrf']) && hash_equals($_SESSION['csrf'], $tok);
  if ($ok) { $o = $_SERVER['HTTP_ORIGIN'] ?? null; if ($o) { $oh = parse_url($o); $host = ($oh['host'] ?? '') . (isset($oh['port']) ? ':' . $oh['port'] : ''); $ok = strcasecmp($host, (string)($_SERVER['HTTP_HOST'] ?? '')) === 0; } }
  if (!$ok) pm_fail('La sesión venció. Recargá la página e ingresá de nuevo.', 403);
}
function pm_tmp(string $id, bool $mustExist = true): string {
  if (!preg_match('/^[a-f0-9]{24}$/', $id)) pm_fail('Subida inválida.', 400);
  return pm_dir('tmp') . '/' . $id;
}
function pm_meta(string $id): array {
  $dir = pm_tmp($id); $f = "$dir/meta.json";
  $m = is_file($f) ? json_decode((string)file_get_contents($f), true) : null;
  if (!is_array($m) || (int)$m['user'] !== (int)p_user()['id']) pm_fail('Esa subida ya no existe. Volvé a elegir el archivo.', 404);
  return $m;
}
function pm_received(string $id, array $m): array {
  $dir = pm_tmp($id); $have = [];
  for ($i = 0; $i < (int)$m['total']; $i++) {
    $exp = $i === (int)$m['total'] - 1 ? (int)$m['size'] - $i * P_CHUNK : P_CHUNK;
    if (is_file("$dir/c$i") && filesize("$dir/c$i") === $exp) $have[] = $i;
  }
  return $have;
}
function pm_rrmdir(string $d): void { if (!is_dir($d)) return; foreach (scandir($d) ?: [] as $f) if ($f !== '.' && $f !== '..') { $p = "$d/$f"; is_dir($p) ? pm_rrmdir($p) : @unlink($p); } @rmdir($d); }

function page_upload(): void {
  $a = (string)($_GET['a'] ?? '');
  $u = p_user();
  if (!$u) pm_fail('Tu sesión venció. Volvé a ingresar.', 401);
  if ((int)$u['must_change']) pm_fail('Primero cambiá tu contraseña.', 403);
  if ($a === 'status') {
    session_write_close();   // no bloquear otras pestañas mientras se sube
    $id = (string)($_GET['id'] ?? ''); $m = pm_meta($id);
    pm_json(['ok' => true, 'received' => pm_received($id, $m), 'total' => (int)$m['total'], 'chunk' => P_CHUNK]);
  }
  if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') pm_fail('Método no permitido.', 405);
  pm_csrf_header();
  session_write_close();
  $tmpRoot = pm_dir('tmp');
  if ($a === 'init') {
    $in = json_decode((string)file_get_contents('php://input', false, null, 0, 4096), true);
    if (!is_array($in)) pm_fail('Datos inválidos.');
    $size = (int)($in['size'] ?? 0); $kind = ($in['kind'] ?? '') === 'video' ? 'video' : 'image';
    $name = mb_substr((string)($in['name'] ?? 'archivo'), 0, 150);
    $cap = $kind === 'video' ? pm_video_max() : P_IMG_MAX_BYTES;
    if ($size < 12) pm_fail('El archivo está vacío.');
    if ($size > $cap) pm_fail($kind === 'video' ? 'El video pesa más de ' . (int)($cap / 1048576) . ' MB. Probá con uno más corto o grabalo en menor calidad.' : 'La foto pesa más de ' . (int)($cap / 1048576) . ' MB. Achicala antes de subirla.');
    foreach (glob("$tmpRoot/*", GLOB_ONLYDIR) ?: [] as $d) if (filemtime($d) < time() - 86400) pm_rrmdir($d);   // subidas abandonadas
    $mine = 0; foreach (glob("$tmpRoot/*/meta.json") ?: [] as $mf) { $mm = json_decode((string)file_get_contents($mf), true); if ((int)($mm['user'] ?? 0) === (int)$u['id']) $mine++; }
    if ($mine >= 30) pm_fail('Hay demasiadas subidas sin terminar. Esperá un rato o cancelalas.', 429);
    $id = bin2hex(random_bytes(12)); $dir = "$tmpRoot/$id"; mkdir($dir, 0750, true);
    $total = (int)ceil($size / P_CHUNK);
    file_put_contents("$dir/meta.json", json_encode(['user' => (int)$u['id'], 'name' => $name, 'size' => $size, 'kind' => $kind, 'total' => $total, 'at' => time()]));
    pm_json(['ok' => true, 'id' => $id, 'chunk' => P_CHUNK, 'total' => $total]);
  }
  $id = (string)($_GET['id'] ?? ''); $m = pm_meta($id); $dir = pm_tmp($id);
  if ($a === 'chunk') {
    $i = (int)($_GET['i'] ?? -1);
    if ($i < 0 || $i >= (int)$m['total']) pm_fail('Parte inválida.');
    $exp = $i === (int)$m['total'] - 1 ? (int)$m['size'] - $i * P_CHUNK : P_CHUNK;
    $body = (string)file_get_contents('php://input', false, null, 0, $exp + 1);
    if (strlen($body) !== $exp) pm_fail('La parte llegó incompleta. Se va a reintentar.', 400);
    $tmp = "$dir/c$i.part" . bin2hex(random_bytes(3));
    if (file_put_contents($tmp, $body) !== $exp || !rename($tmp, "$dir/c$i")) { @unlink($tmp); pm_fail('No pudimos guardar la parte. Reintentá.', 500); }
    pm_json(['ok' => true, 'received' => count(pm_received($id, $m))]);
  }
  if ($a === 'cancel') { pm_rrmdir($dir); pm_json(['ok' => true]); }
  if ($a === 'finish') {
    $have = pm_received($id, $m);
    if (count($have) !== (int)$m['total']) pm_json(['ok' => false, 'error' => 'Faltan partes por subir.', 'received' => $have], 409);
    $out = "$dir/whole"; $w = fopen($out, 'wb');
    for ($i = 0; $i < (int)$m['total']; $i++) { $r = fopen("$dir/c$i", 'rb'); stream_copy_to_stream($r, $w); fclose($r); }
    fclose($w);
    if (filesize($out) !== (int)$m['size']) { pm_rrmdir($dir); pm_fail('El archivo quedó incompleto. Volvé a subirlo.'); }
    try { $row = pm_register($out, (string)$m['name'], false, '', $u['email']); }
    catch (RuntimeException $e) { pm_rrmdir($dir); p_audit('media.reject', mb_substr($m['name'], 0, 100) . ': ' . $e->getMessage()); pm_fail($e->getMessage(), 422); }
    pm_rrmdir($dir);
    p_audit('media.upload', $row['orig_name'] . ' (' . $row['kind'] . ', ' . (int)($row['size'] / 1024) . ' KB)');
    pm_json(['ok' => true, 'media' => pm_public($row)]);
  }
  pm_fail('Acción desconocida.', 404);
}

/* ---------- Ver un archivo subido (solo con sesión) ---------- */
function page_media(): void {
  if (!p_user()) { http_response_code(401); exit; }
  session_write_close();   // los videos se sirven por partes: que no traben la sesión
  $m = pm_row((string)($_GET['id'] ?? ''));
  if (!$m) { http_response_code(404); exit; }
  $thumb = ($_GET['v'] ?? '') === 'thumb' && $m['kind'] === 'image' && $m['status'] === 'ready';
  if ($m['status'] === 'convert_failed') {   // se muestra un marcador de error (y el motivo va en la pantalla)
    header_remove('Content-Security-Policy'); header("Content-Security-Policy: sandbox; default-src 'none'"); header('X-Content-Type-Options: nosniff'); header('Cache-Control: private, no-cache');
    header('Content-Type: image/svg+xml');
    echo '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="#fdecea"/><text x="200" y="140" text-anchor="middle" font-family="Arial" font-size="20" font-weight="700" fill="#b3261e">No se pudo convertir</text><text x="200" y="172" text-anchor="middle" font-family="Arial" font-size="15" fill="#b3261e">Volvé a subir la foto</text></svg>';
    exit;
  }
  header_remove('Content-Security-Policy');
  header("Content-Security-Policy: sandbox; default-src 'none'");
  header('X-Content-Type-Options: nosniff'); header('Cache-Control: private, max-age=3600');
  if ($m['status'] === 'needs_convert') {   // el navegador no sabe mostrar HEIC: se muestra un marcador
    header('Content-Type: image/svg+xml');
    echo '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect width="400" height="300" fill="#e6f3ea"/><text x="200" y="140" text-anchor="middle" font-family="Arial" font-size="20" font-weight="700" fill="#014f25">Foto HEIC</text><text x="200" y="172" text-anchor="middle" font-family="Arial" font-size="15" fill="#014f25">Se convierte a JPG al publicar</text></svg>';
    exit;
  }
  $file = pm_file($m, $thumb);
  if (!is_file($file)) { http_response_code(404); exit; }
  $size = filesize($file); $mime = $thumb ? 'image/jpeg' : $m['mime'];
  header('Content-Type: ' . $mime); header('Accept-Ranges: bytes');
  $start = 0; $end = $size - 1;
  if (isset($_SERVER['HTTP_RANGE']) && preg_match('/^bytes=(\d*)-(\d*)$/', $_SERVER['HTTP_RANGE'], $r) && ($r[1] !== '' || $r[2] !== '')) {
    if ($r[1] === '') { $start = max(0, $size - (int)$r[2]); } else { $start = (int)$r[1]; if ($r[2] !== '') $end = min($end, (int)$r[2]); }
    if ($start > $end || $start >= $size) { http_response_code(416); header("Content-Range: bytes */$size"); exit; }
    http_response_code(206); header("Content-Range: bytes $start-$end/$size");
  }
  header('Content-Length: ' . ($end - $start + 1));
  $fh = fopen($file, 'rb'); fseek($fh, $start); $left = $end - $start + 1;
  while ($left > 0 && !feof($fh)) { $buf = fread($fh, min(1 << 20, $left)); if ($buf === false) break; echo $buf; $left -= strlen($buf); }
  fclose($fh);
  exit;
}
