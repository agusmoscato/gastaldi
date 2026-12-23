<?php
/**
 * Campos del editor con archivos: foto (con punto de foco), galería (varias fotos, ordenar, alt obligatorio),
 * video (escritorio y celular, con elección del cuadro del póster) y texto con formato (negrita, párrafos, listas, links).
 * El navegador solo ayuda: todo lo que llega se vuelve a validar acá.
 */
declare(strict_types=1);
defined('G_PANEL') or exit;
require_once __DIR__ . '/media.php';

/** Topes de los videos del sitio (los mismos de scripts/media.mjs y scripts/panel-media.mjs). */
const P_VIDEO_USOS = ['hero' => ['secs' => 12, 'mb' => 3, 'label' => 'la portada'], 'local' => ['secs' => 20, 'mb' => 5, 'label' => '«El local por dentro»']];

function ed_media_ok(string $id, string $kind): ?array {
  if (!preg_match('/^[a-f0-9]{24}$/', $id)) return null;
  $m = pm_row($id);
  return $m && $m['kind'] === $kind ? $m : null;
}
function ed_thumb_url(string $id): string { return P_BASE . '?p=media&id=' . rawurlencode($id) . '&v=thumb'; }
/** Foto o póster que hoy publica la web (npm run media), para mostrar mientras no haya una propia. */
function ed_site_photo(string $group, int $i = 0): string {
  $m = p_seed('media.generated.json')['fotos'][$group][$i] ?? null;
  return $m ? $m['base'] . '-' . $m['widths'][0] . '.webp' : '';
}
function ed_site_photos(string $group): array {
  return array_map(fn($m) => $m['base'] . '-' . $m['widths'][0] . '.webp', p_seed('media.generated.json')['fotos'][$group] ?? []);
}

/* ====================== Foto ====================== */
/**
 * Dibuja el bloque de una foto. $o: names [media, alt, fx, fy], ids (prefijo de los inputs de archivo), value [id, alt, fx, fy],
 * err, fallback (URL de la foto actual de la web), fallbackText, legend, alt (false = foto decorativa, sin texto alternativo), altHelp, errors, altName.
 */
function pm_image_widget(array $o): void {
  [$nm, $na, $nx, $ny] = $o['names']; [$mid, $alt, $fx, $fy] = $o['value'];
  $m = $mid !== '' ? pm_row($mid) : null; $src = $m ? ed_thumb_url($mid) : ''; $fallback = $o['fallback'] ?? '';
  $err = $o['err'] ?? ($m && $m['status'] === 'convert_failed' ? pm_failed_message($m) : null);
  p_need_script('upload');
  echo '<fieldset class="group imgfield' . ($err ? ' has-err' : '') . '" data-imgfield data-upload="' . h(P_BASE . '?p=upload') . '" data-csrf="' . h(p_csrf()) . '" data-fallback="' . h($fallback) . '">'
     . '<legend>' . h($o['legend'] ?? 'Foto') . '</legend>'
     . (!empty($o['help']) ? '<p class="hint">' . h($o['help']) . '</p>' : '')
     . '<p class="hint">Desde el celular podés sacarla en el momento. La achicamos antes de subirla y le quitamos los datos ocultos (ubicación GPS incluida).</p>'
     . '<div class="img-stage"' . ($src || $fallback ? '' : ' hidden') . ' data-stage>'
     . '<div class="img-box" data-focus-box tabindex="0" role="slider" aria-label="Punto de foco de la foto: tocá la parte más importante. Con las flechas también se mueve." aria-valuetext="' . h($fx === null ? 'centro' : 'horizontal ' . (int)$fx . '%, vertical ' . (int)$fy . '%') . '">'
     . '<img data-img src="' . h($src ?: $fallback) . '" alt=""><span class="focus-dot" data-dot' . ($src ? '' : ' hidden') . '></span></div>'
     . (($o['crop'] ?? '') === 'og'
        ? '<div class="crops crops-og" data-crops' . ($src ? '' : ' hidden') . '><span class="crop-label">Así se ve al compartir el link (recorte 1200 × 630)</span><div class="share-card"><div class="crop crop-og"><img alt="" src="' . h($src) . '"></div><div class="share-txt"><small>egastaldi.com.ar</small><strong>' . h($o['card'][0] ?? '') . '</strong><span>' . h(mb_strimwidth($o['card'][1] ?? '', 0, 110, '…')) . '</span></div></div></div>'
        : '<div class="crops" data-crops' . ($src ? '' : ' hidden') . '><span class="crop-label">Así se recorta</span><div class="crop crop-sq"><img alt="" src="' . h($src) . '"></div><div class="crop crop-wide"><img alt="" src="' . h($src) . '"></div></div>')
     . '</div>'
     . '<p class="muted img-note" data-note>' . ($src ? 'Tocá la foto para elegir qué parte no se puede cortar.' : h($o['fallbackText'] ?? '')) . '</p>'
     . '<div class="img-actions">'
     . '<input type="file" id="' . h($o['ids']) . '-cam" class="sr-only" accept="image/*" capture="environment" data-file><label class="btn btn-ghost sm" for="' . h($o['ids']) . '-cam">Sacar foto</label>'
     . '<input type="file" id="' . h($o['ids']) . '-pick" class="sr-only" accept="image/jpeg,image/png,image/webp,image/avif" data-file><label class="btn btn-ghost sm" for="' . h($o['ids']) . '-pick">Elegir foto</label>'
     . '<button type="button" class="btn btn-ghost sm" data-img-remove' . ($src ? '' : ' hidden') . '>Quitar foto</button></div>'
     . '<div class="up" data-up hidden><progress max="100" value="0" data-bar></progress><span class="up-text" data-up-text role="status" aria-live="polite"></span>'
     . '<button type="button" class="btn sm" data-up-retry hidden>Reintentar</button><button type="button" class="btn btn-ghost sm" data-up-cancel>Cancelar</button></div>'
     . ($err ? '<small class="err" role="alert">' . h($err) . '</small>' : '')
     . ($m && !$err && ($o['alt'] ?? true) !== false && trim($alt) === '' && empty($o['errors'][($o['altPrefix'] ?? '') === '' ? ($o['altName'] ?? 'alt') : $o['altPrefix'] . '[' . ($o['altName'] ?? 'alt') . ']']) ? '<small class="warn" data-revisar>Revisar: falta la descripción de esta foto.</small>' : '')
     . '<input type="hidden" name="' . h($nm) . '" value="' . h($m ? $mid : '') . '" data-media>'
     . '<input type="hidden" name="' . h($nx) . '" value="' . h($fx === null ? '' : (string)$fx) . '" data-fx><input type="hidden" name="' . h($ny) . '" value="' . h($fy === null ? '' : (string)$fy) . '" data-fy>';
  if (($o['alt'] ?? true) !== false) ed_render_field(['name' => $o['altName'] ?? 'alt', 'type' => 'text', 'label' => 'Qué se ve en la foto', 'max' => 140, 'required' => !empty($o['altRequired']), 'help' => $o['altHelp'] ?? 'Para Google y para personas que no ven la imagen. Ejemplo: «Pila de chapas acanaladas en el depósito».'], $alt, $o['errors'] ?? [], $o['altPrefix'] ?? '');
  echo '</fieldset>';
}

/** Valor guardado de una foto del editor: { media, alt?, foco? } o null (= la web usa la foto actual). */
function ed_parse_image(array $f, array $raw, array &$errors, string $name, string $label): ?array {
  $mid = trim((string)($raw['media'] ?? '')); $alt = ed_clean((string)($raw['alt'] ?? ''));
  if (mb_strlen($alt) > 140) { $errors[$name . '[alt]'] = 'La descripción de la foto es demasiado larga (máximo 140 caracteres).'; }
  if ($mid === '') { if (!empty($f['required'])) $errors[$name . '[media]'] = "Subí una foto para «{$label}»."; return null; }
  if (!ed_media_ok($mid, 'image')) { $errors[$name . '[media]'] = 'Esa foto ya no está disponible. Volvé a subirla.'; return null; }
  if (($f['alt'] ?? true) !== false && $alt === '') $errors[$name . '[alt]'] = 'Contá en pocas palabras qué se ve en la foto (para Google y para quien no la ve).';
  $out = ['media' => $mid];
  if (($f['alt'] ?? true) !== false && $alt !== '') $out['alt'] = $alt;
  $fx = $raw['fx'] ?? ''; $fy = $raw['fy'] ?? '';
  if ($fx !== '' && $fy !== '' && is_numeric($fx) && is_numeric($fy)) $out['foco'] = ['x' => max(0.0, min(100.0, round((float)$fx, 1))), 'y' => max(0.0, min(100.0, round((float)$fy, 1)))];
  return $out;
}
function ed_render_image(array $f, mixed $val, array $errors, string $name, string $id): void {
  $v = is_array($val) ? $val : []; $mid = (string)($v['media'] ?? '');
  if (array_key_exists('fx', $v)) $foco = ($v['fx'] !== '' && ($v['fy'] ?? '') !== '') ? ['x' => $v['fx'], 'y' => $v['fy']] : null;   // lo enviado (volvió con errores)
  else $foco = $v['foco'] ?? null;
  pm_image_widget(['names' => ["{$name}[media]", "{$name}[alt]", "{$name}[fx]", "{$name}[fy]"], 'ids' => $id, 'value' => [$mid, (string)($v['alt'] ?? ''), $foco['x'] ?? null, $foco['y'] ?? null],
    'err' => $errors["{$name}[media]"] ?? null, 'fallback' => $f['fallback'] ?? '', 'fallbackText' => $f['fallbackText'] ?? ($f['fallback'] ?? '' ? 'Esta es la foto que muestra hoy la web. Subí una nueva para reemplazarla.' : 'Todavía no hay foto.'),
    'legend' => $f['label'], 'help' => $f['help'] ?? null, 'alt' => $f['alt'] ?? true, 'crop' => $f['crop'] ?? '', 'card' => $f['card'] ?? [], 'altRequired' => true, 'altName' => 'alt', 'altPrefix' => $name, 'errors' => $errors]);
}

/* ====================== Galería ====================== */
/** Lista de fotos [{ media, alt, nombre? }]. null = nunca se cargó una propia (la web muestra las que cargó Moscode). */
function ed_parse_gallery(array $f, array $raw, array &$errors, string $name, string $label): ?array {
  $mode = (string)($raw['_mode'] ?? 'own'); unset($raw['_mode']);
  ksort($raw); $items = [];
  foreach ($raw as $i => $it) {
    if (!is_array($it) || !is_numeric($i)) continue;
    $mid = trim((string)($it['media'] ?? '')); if ($mid === '') continue;
    $iname = "{$name}[{$i}]";
    if (!ed_media_ok($mid, 'image')) { $errors["{$iname}[alt]"] = 'Una de las fotos ya no está disponible: quitala y volvé a subirla.'; continue; }
    $alt = ed_clean((string)($it['alt'] ?? ''));
    if ($alt === '') $errors["{$iname}[alt]"] = 'Contá en pocas palabras qué se ve en esta foto (es obligatorio).';
    elseif (mb_strlen($alt) > 140) $errors["{$iname}[alt]"] = 'La descripción es demasiado larga (máximo 140 caracteres).';
    $o = ['media' => $mid, 'alt' => $alt];
    if (!empty($f['nombre'])) { $nom = ed_clean((string)($it['nombre'] ?? '')); if (mb_strlen($nom) > 60) $errors["{$iname}[nombre]"] = 'El nombre es demasiado largo (máximo 60 caracteres).'; if ($nom !== '') $o['nombre'] = $nom; }
    $items[] = $o;
  }
  $max = (int)($f['max_items'] ?? 30);
  if (count($items) > $max) $errors[$name] = "Como máximo $max fotos en «{$label}».";
  if (!$items && $mode === 'site') return null;
  return $items;
}
function ed_render_gallery(array $f, mixed $val, array $errors, string $name, string $id): void {
  $isSite = $val === null; $items = is_array($val) ? array_values(array_filter($val, fn($x, $k) => is_array($x) && is_numeric($k), ARRAY_FILTER_USE_BOTH)) : [];
  if (is_array($val) && ($val['_mode'] ?? '') === 'site' && !$items) $isSite = true;
  $site = $isSite ? ($f['site'] ?? []) : [];
  p_need_script('upload');
  $max = (int)($f['max_items'] ?? 30); $err = $errors[$name] ?? null;
  echo '<fieldset class="group galfield' . ($err ? ' has-err' : '') . '" data-galfield data-upload="' . h(P_BASE . '?p=upload') . '" data-csrf="' . h(p_csrf()) . '" data-name="' . h($name) . '" data-max="' . $max . '"' . (!empty($f['nombre']) ? ' data-nombre' : '') . '>'
     . '<legend>' . h($f['label']) . '</legend>';
  if (!empty($f['help'])) echo '<p class="hint">' . h($f['help']) . '</p>';
  echo '<input type="hidden" name="' . h($name) . '[_mode]" value="' . ($isSite ? 'site' : 'own') . '" data-gal-mode>';
  if ($site) {
    echo '<div class="gal-site" data-gal-site><p class="muted">La web muestra hoy estas ' . count($site) . ' fotos. Si subís fotos acá, las reemplazan (las de hoy dejan de verse).</p><ul class="gal-site-grid">';
    foreach ($site as $u) echo '<li><img src="' . h($u) . '" alt="" loading="lazy"></li>';
    echo '</ul></div>';
  }
  echo '<ol class="gal-items" data-gal-items>';
  foreach ($items as $i => $it) ed_render_gallery_item($f, $it, $errors, $name, (string)$i);
  echo '</ol><template data-gal-tpl>'; ed_render_gallery_item($f, [], [], $name, '__i__'); echo '</template>';
  echo '<p class="muted gal-empty" data-gal-empty' . ($items || $site ? ' hidden' : '') . '>No hay fotos: la sección no se muestra en la web.</p>';
  echo '<div class="img-actions"><input type="file" id="' . h($id) . '-add" class="sr-only" accept="image/jpeg,image/png,image/webp,image/avif" multiple data-gal-file><label class="btn btn-ghost sm" for="' . h($id) . '-add">+ Agregar fotos</label>'
     . '<input type="file" id="' . h($id) . '-cam" class="sr-only" accept="image/*" capture="environment" data-gal-file><label class="btn btn-ghost sm" for="' . h($id) . '-cam">Sacar foto</label></div>'
     . '<div class="up" data-up hidden><progress max="100" value="0" data-bar></progress><span class="up-text" data-up-text role="status" aria-live="polite"></span>'
     . '<button type="button" class="btn sm" data-up-retry hidden>Reintentar</button><button type="button" class="btn btn-ghost sm" data-up-cancel>Cancelar</button></div>'
     . '<small class="hint">Arrastrá las fotos (o usá las flechas) para cambiar el orden. Hasta ' . $max . ' fotos.</small>'
     . ($err ? '<small class="err" role="alert">' . h($err) . '</small>' : '') . '</fieldset>';
}
function ed_render_gallery_item(array $f, array $it, array $errors, string $name, string $i): void {
  $mid = (string)($it['media'] ?? ''); $m = $mid !== '' ? pm_row($mid) : null; $iname = "{$name}[{$i}]";
  $bad = $m && $m['status'] === 'convert_failed';
  echo '<li class="gitem' . ($bad ? ' has-err' : '') . '" draggable="true"><div class="gthumb"><img data-gal-img src="' . h($mid !== '' ? ed_thumb_url($mid) : '') . '" alt=""></div><div class="gbody">'
     . '<input type="hidden" name="' . h($iname) . '[media]" value="' . h($mid) . '" data-gal-media>';
  ed_render_field(['name' => 'alt', 'type' => 'text', 'label' => 'Qué se ve en la foto', 'max' => 140, 'required' => true, 'no_counter' => true], $it['alt'] ?? '', $errors, $iname);
  if (!empty($f['nombre'])) ed_render_field(['name' => 'nombre', 'type' => 'text', 'label' => $f['nombre'], 'max' => 60, 'no_counter' => true], $it['nombre'] ?? '', $errors, $iname);
  if ($bad) echo '<small class="err" role="alert">' . h(pm_failed_message($m)) . '</small>';
  elseif ($mid !== '' && trim((string)($it['alt'] ?? '')) === '' && !isset($errors["{$iname}[alt]"])) echo '<small class="warn" data-revisar>Revisar: falta la descripción de esta foto.</small>';
  echo '</div><div class="gbar"><span class="item-n" aria-hidden="true"></span><button type="button" class="ib" data-gal-up aria-label="Mover antes">↑</button><button type="button" class="ib" data-gal-down aria-label="Mover después">↓</button><button type="button" class="ib ib-del" data-gal-remove aria-label="Quitar esta foto">Quitar</button></div></li>';
}

/* ====================== Video ====================== */
/** Valor: { desktop: id|null, mobile: id|null, poster: { desktop: s|null, mobile: s|null } }. Sin ninguno = la web sigue con el video actual. */
function ed_parse_video(array $f, array $raw, array &$errors, string $name): array {
  $uso = P_VIDEO_USOS[$f['uso']]; $out = ['desktop' => null, 'mobile' => null, 'poster' => ['desktop' => null, 'mobile' => null], 'foco' => ['desktop' => null]];
  // punto de foco horizontal del video de escritorio: dónde se recorta la versión de celular si no hay video vertical (0 = izquierda, 100 = derecha)
  $fx = str_replace(',', '.', trim((string)($raw['f_desktop'] ?? '')));
  if ($fx !== '' && trim((string)($raw['desktop'] ?? '')) !== '') {
    if (!is_numeric($fx) || (float)$fx < 0 || (float)$fx > 100) $errors["{$name}[f_desktop]"] = 'El punto de foco del video no es válido. Tocá de nuevo sobre el cuadro.';
    else $out['foco']['desktop'] = round((float)$fx, 1);
  }
  foreach (['desktop', 'mobile'] as $v) {
    $id = trim((string)($raw[$v] ?? ''));
    if ($id === '') continue;
    if (!ed_media_ok($id, 'video')) { $errors["{$name}[{$v}]"] = 'Ese video ya no está disponible. Volvé a subirlo.'; continue; }
    $out[$v] = $id;
    $p = str_replace(',', '.', trim((string)($raw["p_$v"] ?? '')));
    if ($p === '') continue;
    if (!is_numeric($p) || (float)$p < 0 || (float)$p >= $uso['secs']) { $errors["{$name}[p_{$v}]"] = "El cuadro del póster tiene que estar entre el segundo 0 y el {$uso['secs']} (solo se usan los primeros {$uso['secs']} segundos)."; continue; }
    $out['poster'][$v] = round((float)$p, 1);
  }
  return $out;
}
function ed_render_video(array $f, mixed $val, array $errors, string $name, string $id): void {
  $v = is_array($val) ? $val : []; $uso = P_VIDEO_USOS[$f['uso']];
  p_need_script('upload');
  echo '<fieldset class="group vidfield" data-vidfield data-upload="' . h(P_BASE . '?p=upload') . '" data-csrf="' . h(p_csrf()) . '" data-secs="' . $uso['secs'] . '"><legend>' . h($f['label']) . '</legend>'
     . '<p class="hint">Podés subir uno solo: si falta el de celular (vertical) lo armamos del de escritorio, recortando donde marques (por defecto, al centro); y si falta el de escritorio, del de celular. Se usan los primeros ' . $uso['secs'] . ' segundos, sin sonido, y lo comprimimos para que pese menos de ' . $uso['mb'] . ' MB. MP4 o MOV (también los del iPhone).</p>'
     . '<div class="vid-slots">';
  foreach (['desktop' => ['Escritorio (horizontal)', 'compus y tablets acostadas'], 'mobile' => ['Celular (vertical)', 'celulares']] as $k => [$label, $where]) {
    $mid = (string)($v[$k] ?? ''); $m = $mid !== '' ? pm_row($mid) : null; if ($m && $m['kind'] !== 'video') { $m = null; $mid = ''; }
    $poster = $v['poster'][$k] ?? ($v["p_$k"] ?? null); $poster = $poster === '' ? null : $poster;
    $site = $f['site'][$k] ?? null; $err = $errors["{$name}[{$k}]"] ?? ($m && $m['status'] === 'convert_failed' ? 'No pudimos procesar este video al publicar' . ($m['error'] ? ': ' . $m['error'] : '') . '. En la web sigue el anterior. Probá con uno más corto o con menos movimiento.' : null);
    $perr = $errors["{$name}[p_{$k}]"] ?? null; $pid = "$id-p-$k";
    echo '<div class="vslot' . ($err || $perr ? ' has-err' : '') . '" data-vslot="' . $k . '"><h4>' . h($label) . '</h4><p class="muted">Se ve en ' . h($where) . '.</p>'
       . '<div class="vbox"><video data-vid muted playsinline preload="metadata" controls' . ($m ? ' src="' . h(P_BASE . '?p=media&id=' . rawurlencode($mid)) . '"' : ($site && !empty($site['mp4']) ? ' src="' . h($site['mp4']) . '"' . (!empty($site['posterWebp']) ? ' poster="' . h($site['posterWebp']) . '"' : '') : ' hidden')) . '></video>'
       . '<p class="muted vnote" data-vnote>' . ($m ? 'Video propio. Pausalo en el cuadro que quieras como póster y tocá «Usar este cuadro».' : ($site ? 'Es el video que muestra hoy la web. Si subís uno propio solo en la otra versión, esta se arma de ese.' : 'Sin video propio: si subís uno en la otra versión, esta se arma de ese.')) . '</p></div>'
       . '<div class="vposter" data-vposter' . ($m ? '' : ' hidden') . '><button type="button" class="btn btn-ghost sm" data-vframe>Usar este cuadro como póster</button>'
       . '<label for="' . h($pid) . '">Póster: segundo</label><input id="' . h($pid) . '" type="text" inputmode="decimal" class="vsec" name="' . h($name) . '[p_' . $k . ']" value="' . h($poster === null ? '' : str_replace('.', ',', (string)$poster)) . '" placeholder="1" data-vsec aria-describedby="' . h($pid) . '-h"><small class="hint" id="' . h($pid) . '-h">El póster es la imagen que se ve mientras carga el video (y la que queda si no se puede reproducir). Vacío = el segundo 1.</small></div>'
       . ($k === 'desktop' ? ed_video_focus($name, $v, $errors, $m !== null) : '')
       . '<div class="img-actions"><input type="file" id="' . h($id) . '-' . $k . '" class="sr-only" accept="video/mp4,video/quicktime,.mov,.mp4" data-vfile><label class="btn btn-ghost sm" for="' . h($id) . '-' . $k . '">' . ($m ? 'Cambiar video' : 'Subir video') . '</label>'
       . '<button type="button" class="btn btn-ghost sm" data-vremove' . ($m ? '' : ' hidden') . '>Quitar</button></div>'
       . '<div class="up" data-up hidden><progress max="100" value="0" data-bar></progress><span class="up-text" data-up-text role="status" aria-live="polite"></span>'
       . '<button type="button" class="btn sm" data-up-retry hidden>Reintentar</button><button type="button" class="btn btn-ghost sm" data-up-cancel>Cancelar</button></div>'
       . '<input type="hidden" name="' . h($name) . '[' . $k . ']" value="' . h($mid) . '" data-vmedia>'
       . ($err ? '<small class="err" role="alert">' . h($err) . '</small>' : '') . ($perr ? '<small class="err" role="alert">' . h($perr) . '</small>' : '')
       . '</div>';
  }
  echo '</div></fieldset>';
}

/** Punto de foco horizontal sobre el cuadro del póster: dónde se recorta la franja vertical para celulares. */
function ed_video_focus(string $name, array $v, array $errors, bool $has): string {
  $fx = $v['foco']['desktop'] ?? ($v['f_desktop'] ?? null); $fx = $fx === '' || $fx === null ? null : (float)str_replace(',', '.', (string)$fx);
  $err = $errors["{$name}[f_desktop]"] ?? null; $val = $fx ?? 50;
  return '<div class="vfocus" data-vfocus' . ($has ? '' : ' hidden') . '><strong class="vfocus-t">Recorte para celulares</strong>'
    . '<p class="hint">Si no subís un video vertical, el de celular sale de este, recortando una franja vertical. Tocá sobre el cuadro dónde está lo importante. Por defecto, al centro.</p>'
    . '<div class="vfocus-box" data-vfocus-box tabindex="0" role="slider" aria-label="Recorte para celulares: con las flechas se mueve a la izquierda o a la derecha" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' . h((string)round($val)) . '" aria-valuetext="' . h($fx === null ? 'al centro' : round($val) . '% desde la izquierda') . '">'
    . '<canvas data-vfocus-canvas width="320" height="180"></canvas><span class="vfocus-win" data-vfocus-win></span></div>'
    . '<button type="button" class="btn btn-ghost sm" data-vfocus-reset>Volver al centro</button>'
    . '<input type="hidden" name="' . h($name) . '[f_desktop]" value="' . h($fx === null ? '' : (string)$fx) . '" data-vfocus-val>'
    . ($err ? '<small class="err" role="alert">' . h($err) . '</small>' : '') . '</div>';
}

/* ====================== Texto con formato ====================== */
/**
 * Deja solo p, strong, em, ul, ol, li, br y a con href https:, mailto:, tel: o una dirección del sitio (/…).
 * b → strong, i → em, div y h* → p; todo lo demás se descarta (su texto se conserva). Devuelve HTML normalizado.
 */
function ed_sanitize_html(string $html): string {
  $html = trim($html);
  if ($html === '') return '';
  $doc = new DOMDocument('1.0', 'UTF-8');
  $prev = libxml_use_internal_errors(true);
  $doc->loadHTML('<?xml encoding="UTF-8"><!DOCTYPE html><html><body><div id="r">' . $html . '</div></body></html>', LIBXML_NONET | LIBXML_NOERROR | LIBXML_NOWARNING);
  libxml_clear_errors(); libxml_use_internal_errors($prev);
  $root = $doc->getElementById('r'); if (!$root) return '';
  $inline = function (DOMNode $n) use (&$inline): string {
    $o = '';
    foreach ($n->childNodes as $c) {
      if ($c instanceof DOMText) { $o .= htmlspecialchars(preg_replace('/\s+/u', ' ', $c->data) ?? '', ENT_QUOTES | ENT_HTML5, 'UTF-8'); continue; }
      if (!$c instanceof DOMElement) continue;
      $t = strtolower($c->tagName);
      if (in_array($t, ['script', 'style', 'template', 'iframe', 'object', 'svg', 'math', 'noscript'], true)) continue;
      $in = $inline($c);
      if ($t === 'br') { $o .= '<br>'; continue; }
      if (in_array($t, ['strong', 'b'], true)) { if (trim($in) !== '') $o .= '<strong>' . $in . '</strong>'; continue; }
      if (in_array($t, ['em', 'i'], true)) { if (trim($in) !== '') $o .= '<em>' . $in . '</em>'; continue; }
      if ($t === 'a') {
        $href = trim($c->getAttribute('href'));
        if (preg_match('~^(https://[^\s"<>]+|mailto:[^\s"<>]+|tel:\+?[0-9 ()-]+|/(?!/)[^\s"<>]*)$~i', $href) && trim($in) !== '') {
          $ext = stripos($href, 'https://') === 0;
          $o .= '<a href="' . htmlspecialchars($href, ENT_QUOTES | ENT_HTML5, 'UTF-8') . '"' . ($ext ? ' rel="noopener noreferrer" target="_blank"' : '') . '>' . $in . '</a>';
        } else $o .= $in;
        continue;
      }
      $o .= $in;   // span, font, etc.: queda el texto
    }
    return $o;
  };
  $blocks = []; $buf = '';
  $flush = function () use (&$buf, &$blocks) { $t = trim(preg_replace('/^(<br>|\s)+|(<br>|\s)+$/u', '', $buf) ?? ''); if ($t !== '') $blocks[] = '<p>' . $t . '</p>'; $buf = ''; };
  $walk = function (DOMNode $n) use (&$walk, &$buf, &$blocks, $flush, $inline): void {
    foreach ($n->childNodes as $c) {
      $t = $c instanceof DOMElement ? strtolower($c->tagName) : '';
      if (in_array($t, ['ul', 'ol'], true)) {
        $flush(); $lis = '';
        foreach ($c->childNodes as $li) { if ($li instanceof DOMElement && strtolower($li->tagName) === 'li') { $x = trim($inline($li)); if ($x !== '') $lis .= '<li>' . $x . '</li>'; } }
        if ($lis !== '') $blocks[] = "<$t>$lis</$t>";
      } elseif (in_array($t, ['p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'section', 'article'], true)) {
        $flush();
        if ($c->getElementsByTagName('ul')->length || $c->getElementsByTagName('ol')->length || $c->getElementsByTagName('p')->length || $c->getElementsByTagName('div')->length) $walk($c);
        else { $buf = $inline($c); $flush(); }
      } elseif (in_array($t, ['script', 'style', 'template', 'iframe', 'object', 'svg', 'math', 'noscript'], true)) { continue; }
      elseif ($c instanceof DOMText) { $buf .= htmlspecialchars(preg_replace('/\s+/u', ' ', $c->data) ?? '', ENT_QUOTES | ENT_HTML5, 'UTF-8'); }
      elseif ($c instanceof DOMElement) { $wrap = $c->ownerDocument->createElement('span'); $wrap->appendChild($c->cloneNode(true)); $buf .= $inline($wrap); }
    }
  };
  $walk($root); $flush();
  return implode('', $blocks);
}
function ed_parse_richtext(array $f, mixed $raw, array &$errors, string $name, string $label): string {
  $html = ed_sanitize_html(is_string($raw) ? mb_substr($raw, 0, 40000) : '');
  $text = trim(html_entity_decode(strip_tags($html), ENT_QUOTES | ENT_HTML5, 'UTF-8'));
  $max = (int)($f['max'] ?? 3000);
  if ($text === '' && !empty($f['required'])) $errors[$name] = "Completá «{$label}».";
  elseif (mb_strlen($text) > $max) $errors[$name] = "«{$label}» es demasiado largo (máximo $max caracteres, tiene " . mb_strlen($text) . ').';
  return $html;
}
function ed_render_richtext(array $f, mixed $val, string $name, string $id, string $aria): void {
  $v = is_string($val) ? $val : '';
  echo '<label for="' . $id . '">' . h($f['label']) . '</label>'
     . '<div class="rte" data-rte hidden><div class="rte-bar" role="toolbar" aria-label="Formato del texto">'
     . '<button type="button" class="ib" data-cmd="bold" aria-label="Negrita"><strong>N</strong></button>'
     . '<button type="button" class="ib" data-cmd="insertUnorderedList" aria-label="Lista con viñetas">• Lista</button>'
     . '<button type="button" class="ib" data-cmd="insertOrderedList" aria-label="Lista numerada">1. Lista</button>'
     . '<button type="button" class="ib" data-cmd="link" aria-label="Agregar link">Link</button>'
     . '<button type="button" class="ib" data-cmd="unlink" aria-label="Quitar link">Quitar link</button></div>'
     . '<div class="rte-area" contenteditable="true" role="textbox" aria-multiline="true" aria-labelledby="' . $id . '-l" data-rte-area></div></div>'
     . '<span id="' . $id . '-l" hidden>' . h($f['label']) . '</span>'
     . '<textarea id="' . $id . '" name="' . h($name) . '" rows="8" class="rte-src" data-rte-src' . $aria . '>' . h($v) . '</textarea>';
}
