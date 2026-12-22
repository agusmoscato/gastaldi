<?php
/** Pantallas de contenido de la etapa 3: Contacto y datos generales, y SEO. */
declare(strict_types=1);
defined('G_PANEL') or exit;
require_once __DIR__ . '/content.php';
require_once __DIR__ . '/editor.php';

/** Número de WhatsApp → solo dígitos con 549 (móvil de Argentina) o el internacional tal cual. null = inválido. */
function ct_wa_number(string $v): ?string {
  $d = preg_replace('/\D+/', '', $v) ?? '';
  if (str_starts_with($d, '0')) $d = ltrim($d, '0');
  if (strlen($d) === 10) $d = '549' . $d;
  elseif (strlen($d) === 12 && str_starts_with($d, '54') && $d[2] !== '9') $d = '549' . substr($d, 2);
  return strlen($d) >= 10 && strlen($d) <= 15 ? $d : null;
}
function ct_wa_visible(string $typed, string $num): string {
  if (str_contains($typed, '+')) return $typed;
  if (strlen($num) === 13 && str_starts_with($num, '549')) return '+54 9 ' . substr($num, 3, 4) . ' ' . substr($num, 7, 2) . '-' . substr($num, 9);
  return '+' . $num;
}

function ct_sections(): array { return ct_sections_contacto() + (function_exists('ps_sections') ? ps_sections() : []); }
function ct_sections_contacto(): array {
  $anyPage = ['inicio' => 'Inicio', 'nosotros' => 'Nosotros', 'productos' => 'Productos', 'mayoristas' => 'Mayoristas', 'contacto' => 'Contacto'];
  $seoFields = [];
  foreach ($anyPage as $k => $label) $seoFields[] = ['name' => $k, 'type' => 'group', 'label' => "Página: $label", 'fields' => [
    ['name' => 'title', 'type' => 'text', 'label' => 'Título', 'max' => 70, 'min' => 20, 'required' => true, 'help' => 'Es el título azul en Google y la pestaña del navegador. Ideal: entre 50 y 60 caracteres, con el rubro y «San Andrés de Giles».'],
    ['name' => 'description', 'type' => 'textarea', 'rows' => 3, 'label' => 'Descripción', 'max' => 170, 'min' => 70, 'required' => true, 'help' => 'El texto gris debajo del título en Google. Ideal: entre 140 y 160 caracteres.'],
  ]];
  return [
    'local' => ['page' => 'contacto', 'title' => 'El local y cómo llegar', 'key' => 'site.direccion',
      'intro' => 'Aparece en el pie de página, en Contacto, en Inicio y en Google. Si cambiás la dirección, el mapa y el botón «Cómo llegar» cambian solos.',
      'fields' => [
        ['name' => 'calle', 'type' => 'text', 'label' => 'Calle y número (o ruta y km)', 'max' => 60, 'required' => true, 'help' => 'Ejemplo: Ruta 7 km 98.'],
        ['name' => 'localidad', 'type' => 'text', 'label' => 'Localidad', 'max' => 50, 'required' => true],
        ['name' => 'provincia', 'type' => 'text', 'label' => 'Provincia', 'max' => 40, 'required' => true],
        ['name' => 'cp', 'type' => 'text', 'label' => 'Código postal', 'max' => 10, 'required' => true, 'pattern' => '/^[A-Za-z0-9 ]{3,10}$/', 'pattern_msg' => 'El código postal tiene entre 3 y 10 letras o números.'],
        ['name' => 'mapsUrl', 'type' => 'url', 'label' => 'Link de «Cómo llegar» (si querés uno propio)', 'max' => 500, 'no_counter' => true, 'help' => 'Dejalo vacío y lo armamos solos con la dirección. Si pegás un link de Google Maps, se usa ese en el botón.'],
      ],
      'advanced' => ['title' => 'Coordenadas (opcional, para Google)', 'fields' => [
        ['name' => 'lat', 'type' => 'number', 'label' => 'Latitud', 'max' => 12, 'range' => [-90, 90], 'help' => 'Ejemplo: -34.462251. Se obtiene con clic derecho en Google Maps.'],
        ['name' => 'lng', 'type' => 'number', 'label' => 'Longitud', 'max' => 12, 'range' => [-180, 180], 'help' => 'Ejemplo: -59.402012.'],
      ]],
      'after_parse' => function (array $new, array $old): array {
        $moved = ($new['calle'] ?? '') !== ($old['calle'] ?? '') || ($new['localidad'] ?? '') !== ($old['localidad'] ?? '') || ($new['provincia'] ?? '') !== ($old['provincia'] ?? '');
        $coordsSame = ($new['lat'] ?? null) == ($old['lat'] ?? null) && ($new['lng'] ?? null) == ($old['lng'] ?? null);
        if ($moved && $coordsSame && ($old['lat'] ?? null) !== null) { $new['lat'] = null; $new['lng'] = null; p_flash('ok', 'Como cambió la dirección, quitamos las coordenadas anteriores para que Google no muestre un punto equivocado. Si las tenés, cargalas en «Coordenadas».'); }
        return $new;
      },
      'preview' => function (array $v): string {
        $q = urlencode(($v['calle'] ?? '') . ', ' . ($v['localidad'] ?? '') . ', ' . ($v['provincia'] ?? ''));
        $link = ($v['mapsUrl'] ?? '') ?: 'https://www.google.com/maps/search/?api=1&query=' . $q;
        return '<address>' . h($v['calle'] ?? '') . '<br>' . h(($v['localidad'] ?? '') . ', ' . ($v['provincia'] ?? '')) . ' (' . h($v['cp'] ?? '') . ')</address><p><a href="' . h($link) . '" target="_blank" rel="noopener noreferrer">Ver en Google Maps (se abre en otra pestaña)</a></p>';
      }],
    'horarios' => ['page' => 'contacto', 'title' => 'Días y horarios', 'key' => 'site.horarios', 'stack' => true,
      'intro' => 'Cargá cada día con uno o dos tramos (por ejemplo mañana y tarde). Los días sin horario figuran como cerrados. Mientras no cargues días, la web muestra el horario general de abajo; y los datos de horario para Google se publican solo cuando hay días cargados.',
      'fields' => [
        ['name' => 'general', 'type' => 'text', 'label' => 'Horario general (sin días)', 'max' => 80, 'help' => 'Se muestra tal cual en el pie de página y en Contacto cuando la grilla de días está vacía. Ejemplo: 7:30 a 12:00 y 13:30 a 18:00 hs. Si lo dejás vacío y no cargás días, la web invita a consultar por WhatsApp.'],
        ['name' => 'dias', 'type' => 'schedule', 'label' => 'Horarios por día'],
      ],
      'load' => fn(array $v) => ['general' => $v['general'] ?? '', 'dias' => $v['dias'] ?? p_horarios_vacios()],
      'preview' => function (array $v): string {
        $r = p_horarios_derive($v['dias'] ?? []);
        if (!$r['resumen']) return ($v['general'] ?? '') !== '' ? '<p><strong>Se muestra el horario general:</strong> ' . h($v['general']) . '</p><p class="muted">Sin días cargados no se publican horarios para Google.</p>' : '<p class="muted">Sin horarios cargados. En la web se muestra: «Consultanos por WhatsApp los días y horarios de atención».</p>';
        return '<ul class="plain">' . implode('', array_map(fn($l) => '<li><strong>' . h($l['dias']) . ':</strong> ' . h($l['horas']) . '</li>', $r['resumen'])) . '</ul>';
      }],
    'whatsapp' => ['page' => 'contacto', 'title' => 'Líneas de WhatsApp', 'key' => 'site.whatsapp', 'owner_only' => true,
      'intro' => 'Las líneas aparecen en el botón flotante, el pie de página y Contacto. La principal es la que abren los botones «Consultar» de cada producto.',
      'fields' => [
        ['name' => 'lineas', 'type' => 'list', 'label' => 'Líneas', 'item' => 'línea', 'add' => 'Agregar otra línea', 'min_items' => 1, 'max_items' => 5, 'primary' => 'principal', 'fields' => [
          ['name' => 'etiqueta', 'type' => 'text', 'label' => 'Nombre de la línea', 'max' => 30, 'required' => true, 'help' => 'Ejemplo: Ventas, Mostrador, Línea 1.'],
          ['name' => 'visible', 'type' => 'text', 'label' => 'Número', 'max' => 30, 'required' => true, 'help' => 'Con código de área, sin 0 ni 15. Ejemplo: +54 9 2325 68-8268.'],
          ['name' => 'id', 'type' => 'hidden'],
        ]],
        ['name' => 'mensaje', 'type' => 'textarea', 'rows' => 2, 'label' => 'Mensaje predeterminado', 'max' => 200, 'required' => true, 'help' => 'Es el texto que ya viene escrito cuando alguien toca el botón de WhatsApp general (sin producto).'],
      ],
      'load' => function (array $v): array { $p = (string)($v['whatsappPrimary'] ?? ''); foreach ($v['lineas'] as &$l) $l['_primary'] = ($l['numero'] ?? '') === $p; return $v; },
      'parse_post' => function (array $vals, array &$errors, array $old): array {
        $lines = []; $used = []; $primary = null;
        foreach ($vals['lineas'] as $i => $l) {
          $num = ct_wa_number((string)$l['visible']);
          if ($num === null) { $errors["lineas[{$l['_idx']}][visible]"] = 'Ese número no parece válido. Probá con el código de área, por ejemplo +54 9 2325 68-8268.'; continue; }
          $id = preg_match('/^[a-z0-9-]{1,20}$/', (string)$l['id']) && !isset($used[$l['id']]) ? $l['id'] : '';
          for ($n = 1; $id === ''; $n++) if (!isset($used['linea' . $n])) $id = 'linea' . $n;
          $used[$id] = true;
          $lines[] = ['id' => $id, 'etiqueta' => $l['etiqueta'], 'visible' => ct_wa_visible((string)$l['visible'], $num), 'numero' => $num];
          if ((string)($_POST['principal'] ?? '') === (string)$l['_idx']) $primary = $num;
        }
        $nums = array_column($lines, 'numero');
        if (count($nums) !== count(array_unique($nums))) $errors['lineas'] = 'Hay dos líneas con el mismo número.';
        return ['lineas' => $lines, 'whatsappPrimary' => $primary ?? ($lines[0]['numero'] ?? ''), 'mensaje' => $vals['mensaje']];
      },
      'preview' => function (array $v): string {
        $o = '<ul class="plain">';
        foreach ($v['lineas'] ?? [] as $l) $o .= '<li><strong>' . h($l['etiqueta']) . '</strong> · ' . h($l['visible']) . (($l['numero'] ?? '') === ($v['whatsappPrimary'] ?? null) ? ' <span class="tag">principal</span>' : '') . ' · <a href="https://wa.me/' . h($l['numero']) . '?text=' . rawurlencode((string)($v['mensaje'] ?? '')) . '" target="_blank" rel="noopener noreferrer">Probar</a></li>';
        return $o . '</ul>';
      }],
    'mails' => ['page' => 'contacto', 'title' => 'Mails donde llegan las consultas', 'key' => 'mails', 'owner_only' => true,
      'intro' => 'Las consultas de los formularios de la web llegan a estas casillas. Este cambio rige en el momento, sin necesidad de publicar.',
      'fields' => [
        ['name' => 'contacto', 'type' => 'email', 'label' => 'Formulario de Contacto', 'max' => 120, 'help' => 'Si lo dejás vacío se usa la casilla configurada por Moscode.', 'no_counter' => true],
        ['name' => 'mayoristas', 'type' => 'email', 'label' => 'Formulario de Mayoristas', 'max' => 120, 'help' => 'Puede ser la misma casilla u otra.', 'no_counter' => true],
      ],
      'preview' => fn(array $v) => '<ul class="plain"><li><strong>Contacto:</strong> ' . h(($v['contacto'] ?? '') ?: 'casilla por defecto (la configura Moscode)') . '</li><li><strong>Mayoristas:</strong> ' . h(($v['mayoristas'] ?? '') ?: 'casilla por defecto (la configura Moscode)') . '</li></ul>']
    ,
    'redes' => ['page' => 'contacto', 'title' => 'Redes sociales y ficha de Google', 'key' => 'site.redes',
      'intro' => 'Los íconos del pie de página y de Contacto llevan a estos links. La ficha de Google ayuda a que aparezcas en el mapa.',
      'fields' => [
        ['name' => 'instagram', 'type' => 'url', 'label' => 'Instagram', 'max' => 200, 'required' => true, 'host' => 'instagram\.com', 'placeholder' => 'https://www.instagram.com/tu-usuario/', 'help' => 'El link completo del perfil.'],
        ['name' => 'facebook', 'type' => 'url', 'label' => 'Facebook', 'max' => 200, 'host' => 'facebook\.com|fb\.com', 'help' => 'Si lo dejás vacío, no se muestra el ícono.'],
        ['name' => 'googleBusinessUrl', 'type' => 'url', 'label' => 'Ficha de Google (Google Business Profile)', 'max' => 400, 'no_counter' => true, 'help' => 'Si la tenés, se muestra un link en Contacto.'],
      ]],
    'aviso' => ['page' => 'contacto', 'title' => 'Aviso por vacaciones o feriados', 'key' => 'site.aviso',
      'intro' => 'Una barra fina arriba de la web, solo entre las dos fechas (ambas incluidas). Quien la ve puede cerrarla.',
      'fields' => [
        ['name' => 'activo', 'type' => 'toggle', 'label' => 'Mostrar el aviso'],
        ['name' => 'texto', 'type' => 'text', 'label' => 'Texto del aviso', 'max' => 140, 'help' => 'Corto y claro. Ejemplo: «Cerramos por vacaciones del 1 al 15 de enero. Escribinos por WhatsApp.»'],
        ['name' => 'desde', 'type' => 'date', 'label' => 'Se muestra desde'],
        ['name' => 'hasta', 'type' => 'date', 'label' => 'Se muestra hasta'],
      ],
      'validate' => function (array $v, array &$errors): void {
        if (!empty($v['activo'])) {
          if ($v['texto'] === '') $errors['texto'] = 'Escribí el texto del aviso, o desactivalo.';
          if ($v['desde'] === '' || $v['hasta'] === '') $errors['desde'] = 'Elegí las dos fechas: desde y hasta.';
        }
        if ($v['desde'] !== '' && $v['hasta'] !== '' && $v['hasta'] < $v['desde']) $errors['hasta'] = '«Hasta» tiene que ser el mismo día o después de «desde».';
      },
      'preview' => fn(array $v) => ($v['texto'] ?? '') === '' ? '<p class="muted">Sin aviso cargado.</p>' : '<div class="aviso-prev">' . h($v['texto']) . '</div><p class="muted">' . (!empty($v['activo']) && ($v['desde'] ?? '') && ($v['hasta'] ?? '') ? 'Se muestra del ' . h(date('d/m/Y', strtotime($v['desde']))) . ' al ' . h(date('d/m/Y', strtotime($v['hasta']))) . '.' : 'Está apagado: no se muestra.') . '</p>'],
    'faq' => ['page' => 'contacto', 'title' => 'Preguntas frecuentes', 'key' => 'faq',
      'intro' => 'Aparecen en Contacto y se publican también para Google. Cargá solo respuestas confirmadas. Si cambiás la dirección o los horarios, revisá estas respuestas.',
      'fields' => [['name' => 'items', 'type' => 'list', 'label' => 'Preguntas', 'item' => 'pregunta', 'add' => 'Agregar pregunta', 'max_items' => 15, 'fields' => [
        ['name' => 'q', 'type' => 'text', 'label' => 'Pregunta', 'max' => 120, 'required' => true],
        ['name' => 'a', 'type' => 'textarea', 'rows' => 3, 'label' => 'Respuesta', 'max' => 500, 'required' => true],
      ]]],
      'load' => fn($v) => ['items' => is_array($v) ? $v : []],
      'store' => fn(array $vals) => array_map(fn($i) => ['q' => $i['q'], 'a' => $i['a']], $vals['items']),
      'preview' => function ($v): string {
        if (!$v) return '<p class="muted">No hay preguntas: la sección no se muestra en la web.</p>';
        return implode('', array_map(fn($i) => '<details class="faq-prev"><summary>' . h($i['q']) . '</summary><p>' . nl2br(h($i['a'])) . '</p></details>', $v));
      }],
    'seo' => ['page' => 'seo', 'title' => 'Título y descripción de cada página', 'key' => 'seo',
      'intro' => 'Es lo que Google muestra al buscar y lo que se ve al compartir el link. Cada página tiene que tener un título y una descripción propios.',
      'fields' => $seoFields, 'seo' => true,
      'preview' => null],
  ];
}

/* ---------- Avisos al dueño por cambios sensibles ---------- */
/** Descripción legible de qué cambió (vacío = nada). */
function ct_diff(string $key, array $old, array $new): array {
  $out = [];
  if ($key === 'mails') {
    foreach (['contacto' => 'Formulario de Contacto', 'mayoristas' => 'Formulario de Mayoristas'] as $k => $label) {
      $a = (string)($old[$k] ?? ''); $b = (string)($new[$k] ?? '');
      if ($a !== $b) $out[] = "$label: de «" . ($a ?: 'casilla por defecto') . "» a «" . ($b ?: 'casilla por defecto') . '»';
    }
  } elseif ($key === 'site.whatsapp') {
    $o = []; foreach ($old['lineas'] ?? [] as $l) $o[$l['id']] = $l; $n = [];
    foreach ($new['lineas'] ?? [] as $l) $n[$l['id']] = $l;
    foreach ($n as $id => $l) {
      if (!isset($o[$id])) { $out[] = "Se agregó la línea «{$l['etiqueta']}» ({$l['visible']})"; continue; }
      if ($o[$id]['numero'] !== $l['numero']) $out[] = "La línea «{$o[$id]['etiqueta']}» cambió de número: {$o[$id]['visible']} → {$l['visible']}";
      if ($o[$id]['etiqueta'] !== $l['etiqueta']) $out[] = "Una línea cambió de nombre: «{$o[$id]['etiqueta']}» → «{$l['etiqueta']}»";
    }
    foreach ($o as $id => $l) if (!isset($n[$id])) $out[] = "Se quitó la línea «{$l['etiqueta']}» ({$l['visible']})";
    if (($old['whatsappPrimary'] ?? '') !== ($new['whatsappPrimary'] ?? '')) $out[] = 'Cambió la línea principal (la que abren los botones «Consultar»)';
    if (($old['mensaje'] ?? '') !== ($new['mensaje'] ?? '')) $out[] = 'Cambió el mensaje predeterminado: «' . ($new['mensaje'] ?? '') . '»';
  }
  return $out;
}
/** Avisa por mail a los dueños (y, si cambió un destino, a la casilla anterior) qué cambió, quién y cuándo. */
function ct_notify(array $s, array $old, array $new, string $how): void {
  if (empty($s['owner_only'])) return;
  $lines = ct_diff($s['key'], $old, $new);
  if (!$lines) return;
  $u = p_user(); $who = ($u['email'] ?? '?') . ' (' . p_role_label($u['role'] ?? '') . ')';
  $to = [];
  foreach (p_db()->query("SELECT email FROM users WHERE role='owner' AND active=1")->fetchAll(PDO::FETCH_COLUMN) as $e) $to[strtolower($e)] = $e;
  if ($s['key'] === 'mails') foreach (['contacto', 'mayoristas'] as $k) { $e = trim((string)($old[$k] ?? '')); if ($e !== '' && filter_var($e, FILTER_VALIDATE_EMAIL)) $to[strtolower($e)] = $e; }
  $text = "Se modificó «{$s['title']}» en el panel de Gastaldi$how.\n\nQué cambió:\n- " . implode("\n- ", $lines) . "\n\nQuién: $who\nCuándo: " . p_fmt_date(time()) . " (hora de Argentina)\n\nSi no fuiste vos ni nadie de tu equipo, entrá al panel, cambiá tu contraseña y avisá a Moscode.";
  foreach ($to as $e) if (!p_mail($e, 'Aviso: se cambió «' . $s['title'] . '» · Panel Gastaldi', $text)) g_log("aviso de cambio no enviado a $e");
}
function ct_forbid(array $s): void {
  if (!empty($s['owner_only']) && !p_is_owner(p_user())) { http_response_code(403); p_render_error('Solo el dueño puede cambiar esto', 'Las líneas de WhatsApp y los mails de destino los administra el dueño de la cuenta.'); }
}

/* ---------- Guardado ---------- */
/** Devuelve [secciónConError => ['values'=>…, 'errors'=>…]] o redirige tras guardar. */
function ct_handle_post(string $page): array {
  p_csrf_check();
  $secs = ct_sections(); $sid = (string)($_POST['section'] ?? '');
  if (!isset($secs[$sid]) || $secs[$sid]['page'] !== $page) { p_flash('err', 'No encontramos esa sección.'); p_redirect(p_url($page)); }
  $s = $secs[$sid]; $key = $s['key']; $act = (string)($_POST['action'] ?? 'save');
  ct_forbid($s);
  if ($act === 'restore') {
    $val = p_content_version($key, (int)($_POST['version'] ?? 0));
    if ($val === null) p_flash('err', 'No encontramos esa versión.');
    else { $before = p_content_get($key); p_content_save($key, $val, 'Restaurada una versión anterior'); ct_notify($s, is_array($before) ? $before : [], is_array($val) ? $val : [], ' (se restauró una versión anterior)'); p_audit('content.restore', $s['title']); p_flash('ok', 'Restauramos la versión anterior de «' . $s['title'] . '». Falta publicar para que se vea en la web.'); }
    p_redirect(p_url($page) . '#' . $sid);
  }
  $old = p_content_get($key); $old = is_array($old) ? $old : [];
  $fields = array_merge($s['fields'], $s['advanced']['fields'] ?? []);
  $errors = [];
  $vals = ed_parse($fields, $_POST, $errors);
  if (!empty($s['validate'])) $s['validate']($vals, $errors);
  if (!$errors && !empty($s['parse_post'])) $vals = $s['parse_post']($vals, $errors, $old);
  if ($errors) {
    p_flash('err', 'No se guardó «' . $s['title'] . '»: revisá los campos marcados.');
    $raw = $_POST; unset($raw['_csrf'], $raw['section'], $raw['action']);
    if (isset($raw['principal']) && isset($raw['lineas']) && is_array($raw['lineas'])) foreach ($raw['lineas'] as $i => &$l) if (is_array($l)) $l['_primary'] = (string)$i === (string)$raw['principal'];
    return [$sid => ['values' => $raw, 'errors' => $errors]];
  }
  if (!empty($s['store'])) $store = $s['store']($vals);
  else { $store = array_merge($old, $vals); unset($store['_idx']); if (!empty($s['after_parse'])) $store = $s['after_parse']($store, $old); }
  if ($store == $old) { p_flash('ok', 'No había cambios para guardar en «' . $s['title'] . '».'); p_redirect(p_url($page) . '#' . $sid); }
  p_content_save($key, $store);
  ct_notify($s, $old, $store, '');
  p_audit('content.save', $s['title']);
  p_flash('ok', '«' . $s['title'] . '» guardado.' . (in_array($key, P_NO_PUBLISH, true) ? ' Ya rige.' : ' Falta publicar para que se vea en la web.'));
  p_redirect(p_url($page) . '#' . $sid);
}

function ct_render_section(string $sid, array $s, ?array $state): void {
  $stored = p_content_get($s['key']); $stored = is_array($stored) ? $stored : [];
  $values = $state['values'] ?? (!empty($s['load']) ? $s['load']($stored) : $stored); $errors = $state['errors'] ?? [];
  $meta = p_content_updated($s['key']);
  echo '<section class="card sec" id="' . h($sid) . '"><div class="sec-head"><h2>' . h($s['title']) . '</h2>' . ($meta ? '<small class="muted">Última edición: ' . h(p_fmt_date((int)$meta['updated_at'])) . ' · ' . h($meta['updated_by'] ?: '—') . '</small>' : '') . '</div>';
  if (!empty($s['owner_only']) && !p_is_owner(p_user())) {
    echo '<p class="muted sec-intro">' . h($s['intro']) . '</p><div class="alert alert-ok" role="note">Solo el dueño de la cuenta puede cambiar esta sección. Si necesitás un cambio, pedíselo a él.</div>';
    if (!empty($s['preview'])) echo '<aside class="prev"><h3>Valores actuales</h3>' . $s['preview']($stored) . '</aside>';
    echo '</section>'; return;
  }
  echo '<p class="muted sec-intro">' . h($s['intro']) . '</p><div class="sec-grid' . (!empty($s['preview']) && empty($s['stack']) ? ' has-prev' : '') . '">';
  echo '<form method="post" action="' . p_url($s['page']) . '" class="form edit" novalidate' . (!empty($s['seo']) ? ' data-seo' : '') . '>' . p_csrf_field() . '<input type="hidden" name="section" value="' . h($sid) . '">';
  ed_render_fields($s['fields'], $values, $errors);
  if (!empty($s['advanced'])) { echo '<details class="adv"' . (array_intersect_key($errors, array_flip(array_column($s['advanced']['fields'], 'name'))) ? ' open' : '') . '><summary>' . h($s['advanced']['title']) . '</summary>'; ed_render_fields($s['advanced']['fields'], $values, $errors); echo '</details>'; }
  echo '<div class="form-actions"><button class="btn" type="submit">Guardar</button></div></form>';
  if (!empty($s['preview'])) echo '<aside class="prev" aria-label="Vista previa"><h3>Así queda (último guardado)</h3>' . $s['preview']($stored) . '</aside>';
  echo '</div>';
  $vers = p_content_versions($s['key']);
  if ($vers) {
    echo '<details class="versions"><summary>Versiones anteriores (' . count($vers) . ')</summary><ul class="rows">';
    foreach ($vers as $i => $v) {
      echo '<li><div><strong>' . h(p_fmt_date((int)$v['saved_at'])) . '</strong><small>' . h($v['saved_by'] ?: '—') . ($v['note'] ? ' · ' . h($v['note']) : '') . ($i === 0 ? ' · es la versión actual' : '') . '</small></div>';
      if ($i > 0) echo '<form method="post" action="' . p_url($s['page']) . '" data-confirm="¿Volver a esta versión? La actual queda en el historial.">' . p_csrf_field() . '<input type="hidden" name="section" value="' . h($sid) . '"><input type="hidden" name="action" value="restore"><input type="hidden" name="version" value="' . (int)$v['id'] . '"><button class="btn btn-ghost sm" type="submit">Restaurar</button></form>';
      echo '</li>';
    }
    echo '</ul></details>';
  }
  echo '</section>';
}

function ct_page(string $page, string $title, string $lead): void {
  $state = $_SERVER['REQUEST_METHOD'] === 'POST' ? ct_handle_post($page) : [];
  $secs = array_filter(ct_sections(), fn($s) => $s['page'] === $page);
  p_app_page($title, $page, function () use ($secs, $state) {
    if (count($secs) > 1) { echo '<nav class="jump" aria-label="Ir a una sección">'; foreach ($secs as $sid => $s) echo '<a href="#' . h($sid) . '">' . h($s['title']) . '</a>'; echo '</nav>'; }
    foreach ($secs as $sid => $s) ct_render_section($sid, $s, $state[$sid] ?? null);
  }, $lead);
}
function page_contacto(): void { ct_page('contacto', 'Contacto y datos', 'Lo que cargues acá se refleja en todo el sitio: pie de página, Contacto, Inicio y Google.'); }
function page_seo(): void { ct_page('seo', 'SEO', 'Cómo aparece cada página en Google y al compartirla.'); }
