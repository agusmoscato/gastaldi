<?php
/**
 * Etapa 5: «Página de inicio» y «Nosotros». Cada bloque de la página es una sección del editor (misma mecánica que Contacto:
 * guardado con 10 versiones, restaurar, aviso de «falta publicar»). Al publicar se exportan inicio.json y nosotros.json,
 * y la lista de fotos y videos que el build tiene que procesar (panel-media.json).
 */
declare(strict_types=1);
defined('G_PANEL') or exit;

const PS_ICONOS = ['grid' => 'Cuadrícula (rubros)', 'warehouse' => 'Galpón (depósito)', 'chat' => 'Chat (WhatsApp)', 'pin' => 'Ubicación', 'calendar' => 'Calendario (años)',
  'box' => 'Caja (productos)', 'advice' => 'Globo de diálogo (asesoramiento)', 'truck' => 'Camión (entregas)', 'volume' => 'Pila (mayorista)'];
/** Secciones por archivo del sitio: content key «inicio.portada» → inicio.json → «portada». */
const PS_KEYS = ['inicio' => ['portada', 'franja', 'ventana', 'laser', 'porque', 'galeria', 'cta'], 'nosotros' => ['historia', 'fotos', 'video', 'local', 'zona', 'equipo']];

/** Video que hoy publica la web (npm run media), para mostrarlo en el panel mientras no haya uno propio. */
function ps_site_video(string $uso): array {
  $v = p_seed('media.generated.json')[$uso] ?? [];
  return ['desktop' => $v['desktop'] ?? null, 'mobile' => $v['mobile'] ?? null];
}

function ps_sections(): array {
  $foto = fn(string $g, int $i = 0) => ed_site_photo($g, $i);
  $activo = fn(string $what) => ['name' => 'activo', 'type' => 'toggle', 'label' => "Mostrar $what en la web"];
  return [
    /* ------------------------------ Inicio ------------------------------ */
    'portada' => ['page' => 'home', 'title' => 'Portada', 'key' => 'inicio.portada', 'stack' => true,
      'intro' => 'Lo primero que se ve al entrar: el video de fondo, el título y los dos botones.',
      'fields' => [
        ['name' => 'ubicacion', 'type' => 'text', 'label' => 'Ubicación (arriba del título)', 'max' => 60, 'required' => true],
        ['name' => 'titulo', 'type' => 'text', 'label' => 'Título', 'max' => 60, 'required' => true, 'help' => 'Corto y fuerte: es el texto más grande del sitio y lo que Google toma como título de la página.'],
        ['name' => 'subtitulo', 'type' => 'textarea', 'rows' => 2, 'label' => 'Bajada', 'max' => 160, 'required' => true],
        ['name' => 'botonWhatsapp', 'type' => 'text', 'label' => 'Texto del botón de WhatsApp', 'max' => 32, 'required' => true],
        ['name' => 'botonProductos', 'type' => 'text', 'label' => 'Texto del botón de productos', 'max' => 24, 'required' => true],
        ['name' => 'video', 'type' => 'video', 'uso' => 'hero', 'label' => 'Video de fondo', 'site' => ps_site_video('hero')],
        ['name' => 'respaldo', 'type' => 'image', 'alt' => false, 'label' => 'Imagen de respaldo (opcional)', 'help' => 'Se ve mientras carga el video, en celulares con ahorro de datos y si el video no se puede reproducir. Si no cargás ninguna, se usa el póster del video.', 'fallbackText' => 'Sin imagen de respaldo: se usa el póster del video.'],
      ]],
    'franja' => ['page' => 'home', 'title' => 'Franja de datos', 'key' => 'inicio.franja', 'stack' => true,
      'intro' => 'La franja verde debajo de la portada. Cada dato se puede apagar sin borrarlo (por ejemplo «Desde 1970» hasta confirmarlo). Escribí {rubros} y se reemplaza solo por la cantidad de rubros.',
      'fields' => [['name' => 'items', 'type' => 'list', 'label' => 'Datos', 'item' => 'dato', 'add' => 'Agregar dato', 'min_items' => 1, 'max_items' => 6, 'fields' => [
        ['name' => 'icono', 'type' => 'select', 'label' => 'Ícono', 'required' => true, 'options' => PS_ICONOS],
        ['name' => 'titulo', 'type' => 'text', 'label' => 'Dato', 'max' => 28, 'required' => true, 'help' => 'Ejemplo: Depósito propio, {rubros} rubros.'],
        ['name' => 'bajada', 'type' => 'text', 'label' => 'Bajada', 'max' => 40, 'required' => true],
        ['name' => 'activo', 'type' => 'toggle', 'label' => 'Se muestra'],
      ]]],
      'validate' => function (array $v, array &$errors): void { if (!array_filter($v['items'] ?? [], fn($i) => $i['activo'])) $errors['items'] = 'Dejá al menos un dato prendido (o la franja queda vacía).'; }],
    'ventana' => ['page' => 'home', 'title' => 'Franja «Ruta 7 km 98» (efecto ventana)', 'key' => 'inicio.ventana', 'stack' => true,
      'intro' => 'La foto que queda quieta mientras la página se desliza por encima, con una frase al centro.',
      'fields' => [
        ['name' => 'frase', 'type' => 'text', 'label' => 'Frase', 'max' => 60, 'required' => true],
        ['name' => 'imagen', 'type' => 'image', 'alt' => false, 'label' => 'Foto de fondo', 'fallback' => $foto('dron'), 'help' => 'Va de fondo, a pantalla completa: mejor una foto horizontal, aérea o del frente.'],
      ]],
    'laser' => ['page' => 'home', 'title' => 'Corte láser', 'key' => 'inicio.laser', 'stack' => true,
      'intro' => 'El bloque verde del servicio de corte láser (también se publica para Google como servicio).',
      'fields' => [
        $activo('el bloque'),
        ['name' => 'titulo', 'type' => 'text', 'label' => 'Título', 'max' => 50, 'required' => true],
        ['name' => 'texto', 'type' => 'textarea', 'rows' => 4, 'label' => 'Texto', 'max' => 400, 'required' => true],
        ['name' => 'cajas', 'type' => 'list', 'label' => 'Las 4 cajitas', 'item' => 'cajita', 'min_items' => 4, 'max_items' => 4, 'help' => 'Son 4 (van en una grilla de 2 x 2). Podés cambiar el texto y el orden.', 'fields' => [
          ['name' => 'titulo', 'type' => 'text', 'label' => 'Dato', 'max' => 22, 'required' => true],
          ['name' => 'bajada', 'type' => 'text', 'label' => 'Bajada', 'max' => 40, 'required' => true],
        ]],
        ['name' => 'boton', 'type' => 'text', 'label' => 'Texto del botón', 'max' => 40, 'required' => true],
        ['name' => 'imagen', 'type' => 'image', 'label' => 'Foto', 'fallback' => $foto('laser')],
      ]],
    'porque' => ['page' => 'home', 'title' => 'Por qué Gastaldi', 'key' => 'inicio.porque', 'stack' => true,
      'intro' => 'Los motivos para elegir Gastaldi. Cargá solo lo que esté confirmado.',
      'fields' => [['name' => 'items', 'type' => 'list', 'label' => 'Motivos', 'item' => 'motivo', 'add' => 'Agregar motivo', 'min_items' => 1, 'max_items' => 8, 'fields' => [
        ['name' => 'icono', 'type' => 'select', 'label' => 'Ícono', 'required' => true, 'options' => PS_ICONOS],
        ['name' => 'titulo', 'type' => 'text', 'label' => 'Título', 'max' => 40, 'required' => true],
        ['name' => 'texto', 'type' => 'textarea', 'rows' => 2, 'label' => 'Texto', 'max' => 160, 'required' => true],
      ]]]],
    'galeria' => ['page' => 'home', 'title' => 'Galería «Conocé el corralón»', 'key' => 'inicio.galeria', 'stack' => true,
      'intro' => 'Fotos del local, el depósito y los productos. Sin fotos, la sección no se muestra.',
      'fields' => [
        ['name' => 'titulo', 'type' => 'text', 'label' => 'Título', 'max' => 50, 'required' => true],
        ['name' => 'fotos', 'type' => 'gallery', 'label' => 'Fotos', 'max_items' => 30, 'site' => ed_site_photos('galeria'), 'help' => 'Cada foto necesita una descripción corta de lo que se ve (es obligatoria: la usan Google y quienes no ven la imagen).'],
      ]],
    'cta' => ['page' => 'home', 'title' => 'Cierre: «¿Qué necesitás para tu obra?»', 'key' => 'inicio.cta', 'stack' => true,
      'intro' => 'El último bloque, antes del pie de página. Se repite al final de Nosotros.',
      'fields' => [
        ['name' => 'titulo', 'type' => 'text', 'label' => 'Título', 'max' => 60, 'required' => true],
        ['name' => 'boton', 'type' => 'text', 'label' => 'Texto del botón', 'max' => 32, 'required' => true],
        ['name' => 'imagen', 'type' => 'image', 'alt' => false, 'label' => 'Foto de fondo', 'fallback' => $foto('cta') ?: $foto('dron'), 'help' => 'Va de fondo, oscurecida para que se lea el texto.'],
      ]],
    /* ------------------------------ Nosotros ------------------------------ */
    'historia' => ['page' => 'nosotros', 'title' => 'La historia', 'key' => 'nosotros.historia', 'stack' => true,
      'intro' => 'El texto principal de Nosotros. Podés usar negrita, listas y links. Revisá fechas y nombres antes de publicar.',
      'fields' => [
        ['name' => 'titulo', 'type' => 'text', 'label' => 'Título', 'max' => 50, 'required' => true],
        ['name' => 'html', 'type' => 'richtext', 'label' => 'Texto', 'max' => 3000, 'required' => true, 'help' => 'Con Enter empezás un párrafo nuevo. Los links pueden ser a otra página (https://…), a un mail o a un teléfono.'],
      ]],
    'n-fotos' => ['page' => 'nosotros', 'title' => 'Fotos del local, el depósito y aéreas', 'key' => 'nosotros.fotos', 'stack' => true,
      'intro' => 'La foto del local va junto a la historia; la del depósito, junto a «El local y el depósito».',
      'fields' => [
        ['name' => 'local', 'type' => 'image', 'label' => 'Foto del local', 'fallback' => $foto('local')],
        ['name' => 'deposito', 'type' => 'image', 'label' => 'Foto del depósito', 'fallback' => $foto('deposito')],
        ['name' => 'aereas', 'type' => 'gallery', 'label' => 'Fotos aéreas', 'max_items' => 3, 'site' => ed_site_photos('dron'), 'help' => 'Hasta 3. La primera va grande, con efecto ventana; las otras dos, debajo.'],
      ]],
    'n-video' => ['page' => 'nosotros', 'title' => 'Video «El local por dentro»', 'key' => 'nosotros.video', 'stack' => true,
      'intro' => 'Un recorrido corto por el local, en loop y sin sonido.',
      'fields' => [
        $activo('el video'),
        ['name' => 'titulo', 'type' => 'text', 'label' => 'Título', 'max' => 50, 'required' => true],
        ['name' => 'video', 'type' => 'video', 'uso' => 'local', 'label' => 'Video', 'site' => ps_site_video('local')],
      ]],
    'n-local' => ['page' => 'nosotros', 'title' => '«El local y el depósito»', 'key' => 'nosotros.local', 'stack' => true,
      'intro' => 'Texto junto a la foto del depósito.',
      'fields' => [$activo('este texto'), ['name' => 'titulo', 'type' => 'text', 'label' => 'Título', 'max' => 50, 'required' => true], ['name' => 'texto', 'type' => 'textarea', 'rows' => 4, 'label' => 'Texto', 'max' => 600, 'required' => true, 'help' => 'Dejá un renglón en blanco para empezar otro párrafo.']]],
    'n-zona' => ['page' => 'nosotros', 'title' => '«Zona de entrega»', 'key' => 'nosotros.zona', 'stack' => true,
      'intro' => 'Dónde entregan. Mantenelo apagado hasta tener las localidades confirmadas.',
      'fields' => [$activo('este texto'), ['name' => 'titulo', 'type' => 'text', 'label' => 'Título', 'max' => 50, 'required' => true], ['name' => 'texto', 'type' => 'textarea', 'rows' => 4, 'label' => 'Texto', 'max' => 600, 'required' => true, 'help' => 'Dejá un renglón en blanco para empezar otro párrafo.']]],
    'equipo' => ['page' => 'nosotros', 'title' => 'El equipo', 'key' => 'nosotros.equipo', 'stack' => true,
      'intro' => 'Fotos del equipo. El nombre es opcional: si lo cargás, aparece sobre la foto.',
      'fields' => [
        $activo('la sección'),
        ['name' => 'titulo', 'type' => 'text', 'label' => 'Título', 'max' => 50, 'required' => true],
        ['name' => 'fotos', 'type' => 'gallery', 'label' => 'Fotos', 'max_items' => 12, 'nombre' => 'Nombre (opcional)', 'site' => ed_site_photos('equipo')],
      ]],
  ];
}

/** Valor inicial: la sección correspondiente de content/data/inicio.json o nosotros.json (copiado en seed/). */
function ps_default(string $key): mixed {
  [$file, $sec] = explode('.', $key, 2) + [1 => ''];
  if (!isset(PS_KEYS[$file]) || !in_array($sec, PS_KEYS[$file], true)) return null;
  $v = p_seed("$file.json")[$sec] ?? null;
  // En el JSON del sitio los videos son claves ya procesadas («<id>-hero-desktop»): en el panel se guarda el id del archivo.
  if (is_array($v) && isset($v['video']) && is_array($v['video'])) foreach (['desktop', 'mobile'] as $k) { $x = $v['video'][$k] ?? null; $v['video'][$k] = is_string($x) && preg_match('/^([a-f0-9]{24})-/', $x, $mm) ? $mm[1] : null; }
  return $v;
}

/* ---------------------------- Exportación ---------------------------- */
function ps_img(mixed $ref, array &$used): ?array {
  if (!is_array($ref) || empty($ref['media'])) return null;
  $m = pm_row((string)$ref['media']);
  if (!$m || $m['kind'] !== 'image' || $m['status'] === 'convert_failed') return null;   // foto rota: la web sigue con la anterior
  $used[$m['id']] = $m;
  return array_intersect_key($ref, array_flip(['media', 'alt', 'foco', 'nombre']));
}
function ps_gallery(mixed $list, array &$used): ?array {
  if (!is_array($list)) return null;
  $out = [];
  foreach ($list as $it) if ($x = ps_img($it, $used)) $out[] = $x;
  return $out;
}
/** Video del panel → claves de las versiones que genera el build. Un solo archivo = escritorio y celular salen de ese. */
function ps_video(mixed $v, string $uso, array &$videos): array {
  $ok = function ($id) { if (!is_string($id) || $id === '') return null; $m = pm_row($id); return $m && $m['kind'] === 'video' && $m['status'] !== 'convert_failed' ? $m : null; };
  $d = $ok($v['desktop'] ?? null); $m = $ok($v['mobile'] ?? null);
  if (!$d && !$m) return ['desktop' => null, 'mobile' => null];
  $src = ['desktop' => $d ?? $m, 'mobile' => $m ?? $d];
  $poster = ['desktop' => $v['poster'][$d ? 'desktop' : 'mobile'] ?? null, 'mobile' => $v['poster'][$m ? 'mobile' : 'desktop'] ?? null];
  $out = [];
  foreach ($src as $variante => $row) {
    $key = "{$row['id']}-$uso-$variante";
    $videos[$row['id']] ??= ['id' => $row['id'], 'kind' => 'video', 'ext' => $row['ext'], 'sha256' => $row['sha256'], 'renders' => []];
    $videos[$row['id']]['renders'][] = ['key' => $key, 'uso' => $uso, 'variante' => $variante, 'poster' => $poster[$variante]];
    $out[$variante] = $key;
  }
  return $out;
}
/** @return array{0: array<string,mixed>, 1: array, 2: array} [inicio.json + nosotros.json, fotos usadas, videos usados] */
function ps_export(): array {
  $used = []; $videos = []; $files = [];
  foreach (PS_KEYS as $file => $secs) {
    $o = [];
    foreach ($secs as $sec) {
      $v = p_content_get("$file.$sec"); $v = is_array($v) ? $v : [];
      foreach (['imagen', 'respaldo', 'local', 'deposito'] as $k) if (array_key_exists($k, $v)) $v[$k] = ps_img($v[$k], $used);
      foreach (['fotos', 'aereas'] as $k) if (array_key_exists($k, $v)) $v[$k] = ps_gallery($v[$k], $used);
      if (array_key_exists('video', $v)) $v['video'] = ps_video($v['video'], $file === 'inicio' ? 'hero' : 'local', $videos);
      if (isset($v['html'])) $v['html'] = ed_sanitize_html((string)$v['html']);   // otra vez, por las dudas
      if (isset($v['items']) && is_array($v['items'])) $v['items'] = array_map(fn($i) => array_diff_key($i, ['_idx' => 1]), $v['items']);
      $o[$sec] = $v;
    }
    $files["$file.json"] = $o;
  }
  return [$files, $used, array_values($videos)];
}

/** Secciones de Inicio y Nosotros que usan una foto o un video con error (para avisar en el inicio del panel). */
function ps_failed_items(): array {
  $bad = array_flip(p_db()->query("SELECT id FROM media WHERE status='convert_failed'")->fetchAll(PDO::FETCH_COLUMN));
  if (!$bad) return [];
  $out = [];
  foreach (ps_sections() as $sid => $s) {
    $json = json_encode(p_content_get($s['key']));
    preg_match_all('/"([a-f0-9]{24})"/', (string)$json, $mm);
    if (array_intersect_key($bad, array_flip($mm[1]))) $out[] = ['page' => $s['page'], 'sid' => $sid, 'nombre' => ($s['page'] === 'home' ? 'Inicio' : 'Nosotros') . ': ' . $s['title']];
  }
  return $out;
}

function page_home(): void { ct_page('home', 'Página de inicio', 'Los textos, fotos y videos de la página principal. Lo que guardes se ve en la web después de publicar.'); }
function page_nosotros(): void { ct_page('nosotros', 'Nosotros', 'La historia, las fotos, el video y el equipo. Lo que guardes se ve en la web después de publicar.'); }
