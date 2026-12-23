<?php
/**
 * Publicación. Mientras no esté el deploy automático (la Action «Publicar» está armada pero apagada), el cliente no publica:
 *  - «Avisar a Moscode»: los cambios ya están guardados; se anota qué secciones quedaron pendientes y le llega un mail a Moscode
 *    (config 'aviso_to') con el resumen.
 *  - Moscode (rol moscode) descarga desde Inicio el paquete para publicar (contenido en JSON + originales de fotos y videos),
 *    publica a mano (README → «Publicar a mano») y marca «Ya lo publiqué»: queda publicado lo que había al bajar el paquete.
 *  - Para la Action: el mismo paquete y la marca de publicado por API, firmados con HMAC (config 'publish_hmac_secret', ventana de 5 min).
 */
declare(strict_types=1);
defined('G_PANEL') or exit;

const PUB_HMAC_WINDOW = 300;
const PUB_RENOTIFY = 3600;
const PUB_BOT = ['id' => null, 'email' => 'publicación automática'];   // «Avisar de nuevo» sin cambios nuevos: una vez por hora

function p_meta_get(string $k): ?string { $st = p_db()->prepare('SELECT v FROM meta WHERE k=?'); $st->execute([$k]); $v = $st->fetchColumn(); return $v === false ? null : (string)$v; }
function p_meta_set(string $k, string $v): void { p_db()->prepare('INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v=excluded.v')->execute([$k, $v]); }

/** Momento del último cambio pendiente (contenido o catálogo), 0 si no hay. */
function pub_last_change(): int {
  $pub = (int)(p_meta_get('published_at') ?? 0);
  $st = p_db()->prepare("SELECT MAX(updated_at) FROM content WHERE updated_at > ? AND key NOT IN ('" . implode("','", P_NO_PUBLISH) . "')"); $st->execute([$pub]);
  $m = (int)$st->fetchColumn();
  if (function_exists('cat_ensure')) { cat_ensure(); $c = (int)p_db()->query('SELECT MAX(m) FROM (SELECT MAX(updated_at) m FROM rubros UNION ALL SELECT MAX(updated_at) FROM productos)')->fetchColumn(); if ($c > $pub) $m = max($m, $c); }
  return $m;
}
/** Nombres legibles de las secciones pendientes. */
function pub_pending_names(): array {
  $pend = p_content_pending(); $names = [];
  foreach (ct_sections() as $sec) if (in_array($sec['key'], $pend, true)) $names[] = $sec['title'];
  if (in_array('catalogo', $pend, true)) $names[] = 'Rubros y productos';
  $known = array_merge(array_column(ct_sections(), 'key'), ['catalogo']);
  foreach (array_diff($pend, $known) as $k) $names[] = $k;   // por si alguna clave no tiene sección (no debería)
  return array_values(array_unique($names));
}
/** avisado: el último cambio pendiente ya entró en el último aviso (aviso_hasta). @return array{pend:string[], aviso_at:int, aviso_by:string, avisado:bool, published_at:int, export_at:int} */
function pub_state(): array {
  $avisoAt = (int)(p_meta_get('aviso_at') ?? 0);
  return ['pend' => pub_pending_names(), 'aviso_at' => $avisoAt, 'aviso_by' => (string)(p_meta_get('aviso_by') ?? ''),
    'avisado' => $avisoAt > 0 && pub_last_change() <= (int)(p_meta_get('aviso_hasta') ?? $avisoAt), 'published_at' => (int)(p_meta_get('published_at') ?? 0), 'export_at' => (int)(p_meta_get('export_at') ?? 0)];
}
function pub_aviso_to(): array {
  $to = p_cfg()['aviso_to'] ?? '';
  $list = array_filter(array_map('trim', is_array($to) ? $to : explode(',', (string)$to)), fn($m) => filter_var($m, FILTER_VALIDATE_EMAIL));
  if (!$list) $list = p_db()->query("SELECT email FROM users WHERE role='moscode' AND active=1")->fetchAll(PDO::FETCH_COLUMN);   // sin aviso_to: los usuarios de soporte
  return array_values($list);
}

/** Tarjeta «Estado de la web» de Inicio. */
function pub_status_card(array $u): void {
  $s = pub_state();
  echo '<section class="card status"><h2>Estado de la web</h2>';
  if ($s['pend']) {
    $n = count($s['pend']);
    echo '<p class="big">Tenés ' . $n . ' ' . ($n === 1 ? 'sección editada' : 'secciones editadas') . ' sin publicar.</p><ul class="pend">';
    foreach ($s['pend'] as $name) echo '<li>' . h($name) . '</li>';
    echo '</ul>';
    if ($s['avisado']) {
      echo '<p class="ok-note">Le avisaste a Moscode el ' . h(p_fmt_date($s['aviso_at'])) . '. Los cambios ya están guardados: se ven en la web cuando Moscode los publique.</p>';
      if (time() - $s['aviso_at'] >= PUB_RENOTIFY) echo pub_aviso_form('Avisar de nuevo', true);
    } else {
      if ($s['aviso_at'] > 0) echo '<p class="muted">Hiciste cambios después del último aviso (' . h(p_fmt_date($s['aviso_at'])) . ').</p>';
      echo '<p class="muted">Tus cambios ya están guardados. Cuando termines, avisale a Moscode para que los publique.</p>' . pub_aviso_form('Avisar a Moscode', false);
    }
  } else {
    echo '<p class="big">No hay cambios pendientes.</p><p class="muted">' . ($s['published_at'] ? 'Última publicación: ' . h(p_fmt_date($s['published_at'])) . '. ' : '') . 'Cuando edites algo vas a ver acá qué falta publicar.</p>';
  }
  echo '</section>';
  if (($u['role'] ?? '') === 'moscode') pub_moscode_card($s);
}
function pub_aviso_form(string $label, bool $ghost): string {
  return '<form method="post" action="' . p_url('avisar') . '" class="inline-form">' . p_csrf_field() . '<button class="btn' . ($ghost ? ' btn-ghost' : '') . '" type="submit">' . h($label) . '</button></form>';
}
/** Solo Moscode: bajar el paquete y marcar lo publicado. */
function pub_moscode_card(array $s): void {
  echo '<section class="card"><h2>Publicación manual <small class="muted">(solo Moscode)</small></h2>'
     . '<p class="muted">El paquete trae el contenido en JSON (va a content/data) y los originales de fotos y videos. Pasos en el README, «Publicar a mano».</p>'
     . '<p class="actions"><a class="btn" href="' . p_url('paquete') . '">Descargar paquete</a> <a class="btn btn-ghost" href="' . p_url('paquete', ['solo' => 'textos']) . '">Solo textos (sin fotos ni videos)</a></p>';
  if ($s['export_at']) {
    echo '<form method="post" action="' . p_url('publicado') . '" class="inline-form">' . p_csrf_field() . '<input type="hidden" name="export_at" value="' . $s['export_at'] . '">'
       . '<p class="muted">Último paquete: ' . h(p_fmt_date($s['export_at'])) . '. Cuando esté subido, marcalo: queda publicado lo que había en ese momento (lo editado después sigue pendiente).</p>'
       . '<button class="btn btn-ghost" type="submit">Ya lo publiqué</button></form>';
  }
  echo '</section>';
}

/* ---------- Avisar a Moscode ---------- */
function page_avisar(): void {
  $u = p_user();
  if ($_SERVER['REQUEST_METHOD'] !== 'POST') p_redirect(p_url());
  p_csrf_check();
  $s = pub_state();
  if (!$s['pend']) { p_flash('ok', 'No hay cambios pendientes: no hace falta avisar.'); p_redirect(p_url()); }
  if ($s['avisado'] && time() - $s['aviso_at'] < PUB_RENOTIFY) { p_flash('ok', 'Ya le avisaste a Moscode hace un rato. Si hacés más cambios, podés volver a avisar.'); p_redirect(p_url()); }
  $to = pub_aviso_to();
  if (!$to) { p_flash('err', 'No hay un mail de Moscode configurado (aviso_to en config.php). Avisale por WhatsApp.'); p_redirect(p_url()); }
  $since = $s['published_at'];
  $st = p_db()->prepare("SELECT at, user_email, action, detail FROM audit_log WHERE at > ? AND action NOT LIKE 'auth.%' AND action NOT LIKE 'publish.%' ORDER BY id DESC LIMIT 40"); $st->execute([$since]);
  $lines = array_map(fn($r) => '- ' . p_fmt_date((int)$r['at']) . ' · ' . ($r['user_email'] ?: 'Sistema') . ': ' . p_action_label($r['action']) . ($r['detail'] ? ' — ' . $r['detail'] : ''), array_reverse($st->fetchAll()));
  $n = count($s['pend']);
  $subject = 'Gastaldi: cambios para publicar (' . $n . ' ' . ($n === 1 ? 'sección' : 'secciones') . ')';
  $text = ($u['name'] ?: $u['email']) . " avisa que hay cambios guardados en el panel para publicar.\n\n"
        . "Secciones pendientes:\n- " . implode("\n- ", $s['pend']) . "\n\n"
        . ($lines ? 'Cambios' . ($since ? ' desde la última publicación (' . p_fmt_date($since) . ')' : '') . ":\n" . implode("\n", $lines) . "\n\n" : '')
        . 'Panel: ' . p_public_url() . "\n(Inicio → «Publicación manual» para bajar el paquete y marcarlo como publicado.)\n";
  $ok = true; foreach ($to as $m) $ok = p_mail($m, $subject, $text) && $ok;
  if (!$ok) { p_flash('err', 'No se pudo mandar el mail. Probá de nuevo en un rato o avisale a Moscode por WhatsApp.'); p_redirect(p_url()); }
  p_meta_set('aviso_at', (string)time()); p_meta_set('aviso_hasta', (string)pub_last_change()); p_meta_set('aviso_by', (string)$u['email']);
  p_audit('publish.notify', implode(', ', $s['pend']), $u);
  p_flash('ok', 'Listo: le avisamos a Moscode. Los cambios se ven en la web cuando los publique.');
  p_redirect(p_url());
}

/* ---------- Paquete para publicar ---------- */
/** Arma el zip en un archivo temporal. @return array{0:string,1:int} ruta, momento */
function pub_build_zip(bool $withMedia): array {
  if (!class_exists('ZipArchive')) throw new RuntimeException('El servidor no tiene la extensión zip de PHP.');
  @set_time_limit(0);
  $now = time();
  $files = p_export();
  $tmp = p_dir('tmp') . '/paquete-' . bin2hex(random_bytes(6)) . '.zip';
  $z = new ZipArchive();
  if ($z->open($tmp, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) throw new RuntimeException('No se pudo crear el paquete.');
  foreach ($files as $name => $data) $z->addFromString('content/data/' . $name, json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT) . "\n");
  $media = 0; $missing = [];
  if ($withMedia) foreach ($files['panel-media.json'] ?? [] as $m) {
    $row = pm_row((string)($m['id'] ?? '')); if (!$row) { $missing[] = $m['id'] ?? '?'; continue; }
    $f = pm_file($row);
    if (!is_file($f)) { $missing[] = $row['id']; continue; }
    $entry = 'originales/' . basename($f);
    $z->addFile($f, $entry); $z->setCompressionName($entry, ZipArchive::CM_STORE);   // ya vienen comprimidos (JPG, MP4…)
    $media++;
  }
  $z->addFromString('paquete.json', json_encode(['generado' => date('c', $now), 'ts' => $now, 'sitio' => p_cfg()['site_url'] ?? '', 'prueba' => p_is_staging(), 'con_medios' => $withMedia,
    'originales' => $media, 'faltan' => $missing, 'pendientes' => pub_pending_names()], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT) . "\n");
  $z->close();
  return [$tmp, $now];
}
function pub_send_zip(string $tmp, string $name): never {
  header_remove('Content-Security-Policy');
  header('Content-Type: application/zip');
  header('Content-Disposition: attachment; filename="' . $name . '"');
  header('Content-Length: ' . filesize($tmp));
  header('Cache-Control: no-store');
  header('X-Content-Type-Options: nosniff');
  while (ob_get_level()) ob_end_clean();
  readfile($tmp); @unlink($tmp);
  exit;
}
function page_paquete(): void {
  $u = p_user();
  if (($u['role'] ?? '') !== 'moscode') { http_response_code(403); p_render_error('Sin permiso', 'Solo el soporte de Moscode descarga el paquete para publicar.'); }
  $withMedia = ($_GET['solo'] ?? '') !== 'textos';
  try { [$tmp, $now] = pub_build_zip($withMedia); } catch (Throwable $e) { error_log('paquete: ' . $e->getMessage()); p_flash('err', 'No se pudo armar el paquete: ' . $e->getMessage()); p_redirect(p_url()); }
  p_meta_set('export_at', (string)$now);
  p_audit('publish.package', $withMedia ? 'con fotos y videos' : 'solo textos', $u);
  pub_send_zip($tmp, 'gastaldi-' . (p_is_staging() ? 'prueba-' : '') . date('Ymd-His', $now) . ($withMedia ? '' : '-textos') . '.zip');
}
function pub_mark_published(int $at, string $by, ?array $u): void {
  $prev = (int)(p_meta_get('published_at') ?? 0);
  if ($at <= $prev) return;
  p_meta_set('published_at', (string)$at);
  p_audit('publish.done', 'Publicado lo guardado hasta ' . p_fmt_date($at) . " ($by)", $u);
}
function page_publicado(): void {
  $u = p_user();
  if (($u['role'] ?? '') !== 'moscode') { http_response_code(403); p_render_error('Sin permiso', 'Solo el soporte de Moscode marca lo publicado.'); }
  if ($_SERVER['REQUEST_METHOD'] !== 'POST') p_redirect(p_url());
  p_csrf_check();
  $at = (int)($_POST['export_at'] ?? 0); $exp = (int)(p_meta_get('export_at') ?? 0);
  if ($at <= 0 || $at !== $exp) { p_flash('err', 'Ese paquete no es el último que se descargó. Recargá Inicio y probá de nuevo.'); p_redirect(p_url()); }
  pub_mark_published($at, 'a mano', $u);
  p_flash('ok', 'Marcado como publicado. Lo que se editó después del paquete sigue pendiente.');
  p_redirect(p_url());
}

/* ---------- API firmada (para la Action «Publicar», hoy apagada) ---------- */
function pub_api_json(array $d, int $code = 200): never { http_response_code($code); header('Content-Type: application/json; charset=utf-8'); header('Cache-Control: no-store'); echo json_encode($d, JSON_UNESCAPED_UNICODE); exit; }
/** Firma: hex(HMAC-SHA256(secreto, "<ts>\n<acción>")) en X-Gastaldi-Firma, con X-Gastaldi-Ts a menos de 5 minutos de la hora del servidor. */
function pub_api_check(string $action): void {
  $secret = (string)(p_cfg()['publish_hmac_secret'] ?? '');
  if (strlen($secret) < 32) { http_response_code(404); exit; }   // apagada mientras no haya secreto
  if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') pub_api_json(['ok' => false, 'error' => 'método'], 405);
  if (p_lock_remaining('api') > 0) pub_api_json(['ok' => false, 'error' => 'bloqueado'], 429);   // 5 firmas malas por IP cada 15 min
  $ts = (string)($_SERVER['HTTP_X_GASTALDI_TS'] ?? ''); $sig = (string)($_SERVER['HTTP_X_GASTALDI_FIRMA'] ?? '');
  $ok = ctype_digit($ts) && abs(time() - (int)$ts) <= PUB_HMAC_WINDOW && preg_match('/^[a-f0-9]{64}$/', $sig) && hash_equals(hash_hmac('sha256', "$ts\n$action", $secret), $sig);
  if (!$ok) { p_lock_hit('api'); pub_api_json(['ok' => false, 'error' => 'firma'], 403); }
}
function pub_api(string $page): never {
  if ($page === 'api-paquete') {
    pub_api_check('paquete');
    try { [$tmp, $now] = pub_build_zip(true); } catch (Throwable $e) { pub_api_json(['ok' => false, 'error' => $e->getMessage()], 500); }
    p_meta_set('export_at', (string)$now);
    p_audit('publish.package', 'para la publicación automática', PUB_BOT);
    header('X-Gastaldi-Paquete: ' . $now);
    pub_send_zip($tmp, "gastaldi-$now.zip");
  }
  pub_api_check('publicado');
  $at = (int)($_POST['paquete'] ?? 0);
  if ($at <= 0 || $at > time()) pub_api_json(['ok' => false, 'error' => 'paquete'], 400);
  if (isset($_POST['reporte']) && is_string($_POST['reporte']) && function_exists('pm_apply_report')) {   // fotos que no se pudieron convertir → quedan marcadas en el panel
    $rep = json_decode($_POST['reporte'], true); if (is_array($rep)) pm_apply_report($rep);
  }
  pub_mark_published($at, 'automática', PUB_BOT);
  pub_api_json(['ok' => true, 'published_at' => (int)p_meta_get('published_at')]);
}
