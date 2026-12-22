<?php
/**
 * Rubros y productos (etapa 4). Viven en tablas propias (no en `content`) porque se editan de a uno, se ordenan y se buscan.
 * La primera vez se cargan desde la copia de content/data/{rubros,productos}.json; al publicar se exportan de vuelta
 * a esos mismos archivos (idénticos si nadie tocó nada). Sin precios en ningún lado.
 */
declare(strict_types=1);
defined('G_PANEL') or exit;
require_once __DIR__ . '/content.php';
require_once __DIR__ . '/editor.php';
require_once __DIR__ . '/media.php';

const CAT_PER_PAGE = 20;
const CAT_KEEP_VERSIONS = 10;

/* ====================== Utilidades ====================== */
function cat_fold(string $s): string {
  $s = mb_strtolower($s);
  return strtr($s, ['á' => 'a', 'à' => 'a', 'ä' => 'a', 'â' => 'a', 'ã' => 'a', 'é' => 'e', 'è' => 'e', 'ë' => 'e', 'ê' => 'e', 'í' => 'i', 'ì' => 'i', 'ï' => 'i', 'î' => 'i',
    'ó' => 'o', 'ò' => 'o', 'ö' => 'o', 'ô' => 'o', 'õ' => 'o', 'ú' => 'u', 'ù' => 'u', 'ü' => 'u', 'û' => 'u', 'ñ' => 'n', 'ç' => 'c']);
}
/** Igual que slug() de scripts/media.mjs: minúsculas, sin tildes, guiones. */
function cat_slug(string $s): string { return trim(preg_replace('/[^a-z0-9]+/', '-', cat_fold($s)) ?? '', '-'); }
function cat_norm(string $s): string { return trim(preg_replace('/\s+/', ' ', preg_replace('/[^a-z0-9]+/', ' ', cat_fold($s)) ?? '') ?? ''); }

/** Primera vez: copia el catálogo publicado a las tablas del panel. */
function cat_ensure(): void {
  static $done = false;
  if ($done) return;
  $done = true;
  $db = p_db();
  if ($db->query("SELECT v FROM meta WHERE k='catalog_seeded'")->fetchColumn()) return;
  $db->beginTransaction();
  $r = $db->prepare('INSERT OR IGNORE INTO rubros (id, slug, nombre, descripcion, orden, activo, updated_at, updated_by) VALUES (?,?,?,?,?,?,0,?)');
  foreach (p_seed('rubros.json') ?? [] as $x) $r->execute([$x['id'], $x['slug'], $x['nombre'], $x['descripcion'] ?? '', (int)$x['orden'], ($x['activo'] ?? true) ? 1 : 0, 'inicial']);
  $p = $db->prepare('INSERT OR IGNORE INTO productos (id, rubro_id, nombre, descripcion, variantes, orden, activo, destacado, updated_at, updated_by) VALUES (?,?,?,?,?,?,?,?,0,?)');
  foreach (array_values(p_seed('productos.json') ?? []) as $i => $x) $p->execute([$x['id'], $x['rubroId'], $x['nombre'], $x['descripcion'] ?? '', json_encode(array_values($x['variantes'] ?? []), JSON_UNESCAPED_UNICODE), $i + 1, ($x['activo'] ?? true) ? 1 : 0, !empty($x['destacado']) ? 1 : 0, 'inicial']);
  $db->prepare("INSERT OR REPLACE INTO meta (k, v) VALUES ('catalog_seeded', ?)")->execute([(string)time()]);
  $db->commit();
}

function cat_rubros(bool $deleted = false): array {
  cat_ensure();
  return p_db()->query('SELECT * FROM rubros WHERE deleted_at IS ' . ($deleted ? 'NOT ' : '') . 'NULL ORDER BY orden, nombre')->fetchAll();
}
function cat_rubro(string $id): ?array { cat_ensure(); $st = p_db()->prepare('SELECT * FROM rubros WHERE id=?'); $st->execute([$id]); return $st->fetch() ?: null; }
function cat_productos(bool $deleted = false): array {
  cat_ensure();
  return p_db()->query('SELECT * FROM productos WHERE deleted_at IS ' . ($deleted ? 'NOT ' : '') . 'NULL ORDER BY orden, nombre')->fetchAll();
}
function cat_producto(string $id): ?array { cat_ensure(); $st = p_db()->prepare('SELECT * FROM productos WHERE id=?'); $st->execute([$id]); return $st->fetch() ?: null; }
/** Cantidad de productos (no borrados) por rubro. */
function cat_counts(): array {
  cat_ensure();
  return p_db()->query('SELECT rubro_id, COUNT(*) FROM productos WHERE deleted_at IS NULL GROUP BY rubro_id')->fetchAll(PDO::FETCH_KEY_PAIR);
}
/** ¿Hubo cambios en el catálogo desde la última publicación? */
function cat_pending(): bool {
  cat_ensure();
  $pub = (int)(p_db()->query("SELECT v FROM meta WHERE k='published_at'")->fetchColumn() ?: 0);
  return (int)p_db()->query('SELECT MAX(m) FROM (SELECT MAX(updated_at) m FROM rubros UNION ALL SELECT MAX(updated_at) FROM productos)')->fetchColumn() > $pub;
}

/* ---------- Fotos: la propia (subida al panel) o la que ya tiene la web ---------- */
function cat_thumb(?array $row, string $kind = '', string $key = ''): string {
  if ($row && !empty($row['media_id'])) return P_BASE . '?p=media&id=' . rawurlencode($row['media_id']) . '&v=thumb';
  $m = p_seed('media.generated.json')[$kind][$key] ?? null;   // foto que hoy publica la web (npm run media)
  return $m ? $m['base'] . '-' . $m['widths'][0] . '.webp' : '';
}

/** Ids de fotos que no se pudieron convertir al publicar. */
function cat_failed_ids(): array {
  static $ids = null;
  return $ids ??= p_db()->query("SELECT id FROM media WHERE status='convert_failed'")->fetchAll(PDO::FETCH_COLUMN);
}
/** Rubros y productos que usan una foto con error (para avisar en Inicio). */
function cat_failed_items(): array {
  cat_ensure();
  return p_db()->query("SELECT 'rubro' AS kind, r.id, r.nombre, m.error FROM rubros r JOIN media m ON m.id=r.media_id WHERE m.status='convert_failed' AND r.deleted_at IS NULL
    UNION ALL SELECT 'producto', p.id, p.nombre, m.error FROM productos p JOIN media m ON m.id=p.media_id WHERE m.status='convert_failed' AND p.deleted_at IS NULL")->fetchAll();
}

/* ---------- Versiones por ítem (las últimas 10) ---------- */
const CAT_SNAP = [
  'rubro' => ['nombre', 'descripcion', 'media_id', 'alt', 'foco_x', 'foco_y', 'activo'],
  'producto' => ['rubro_id', 'nombre', 'descripcion', 'variantes', 'media_id', 'alt', 'foco_x', 'foco_y', 'activo', 'destacado'],
];
function cat_snapshot(string $kind, array $row): array { return array_intersect_key($row, array_flip(CAT_SNAP[$kind])); }
function cat_version_save(string $kind, string $id, string $note = ''): void {
  $row = $kind === 'rubro' ? cat_rubro($id) : cat_producto($id);
  if (!$row) return;
  $db = p_db();
  $db->prepare('INSERT INTO item_versions (kind, item_id, value, saved_at, saved_by, note) VALUES (?,?,?,?,?,?)')
    ->execute([$kind, $id, json_encode(cat_snapshot($kind, $row), JSON_UNESCAPED_UNICODE), time(), p_user()['email'] ?? '', $note]);
  $db->prepare('DELETE FROM item_versions WHERE kind=? AND item_id=? AND id NOT IN (SELECT id FROM item_versions WHERE kind=? AND item_id=? ORDER BY id DESC LIMIT ' . CAT_KEEP_VERSIONS . ')')->execute([$kind, $id, $kind, $id]);
}
function cat_versions(string $kind, string $id): array {
  $st = p_db()->prepare('SELECT id, saved_at, saved_by, note FROM item_versions WHERE kind=? AND item_id=? ORDER BY id DESC'); $st->execute([$kind, $id]);
  return $st->fetchAll();
}
function cat_version_get(string $kind, string $id, int $vid): ?array {
  $st = p_db()->prepare('SELECT value FROM item_versions WHERE kind=? AND item_id=? AND id=?'); $st->execute([$kind, $id, $vid]);
  $v = $st->fetchColumn();
  return $v === false ? null : json_decode((string)$v, true);
}

/** Actualiza columnas de un ítem y marca quién y cuándo. */
function cat_update(string $kind, string $id, array $set): void {
  $set['updated_at'] = time(); $set['updated_by'] = p_user()['email'] ?? '';
  $cols = implode(', ', array_map(fn($k) => "$k=?", array_keys($set)));
  p_db()->prepare('UPDATE ' . ($kind === 'rubro' ? 'rubros' : 'productos') . " SET $cols WHERE id=?")->execute([...array_values($set), $id]);
}

/* ====================== Exportación (lo que lee el build) ====================== */
function cat_imagen(array $row, array &$used): ?array {
  if (empty($row['media_id'])) return null;
  $m = pm_row((string)$row['media_id']);
  if (!$m || $m['kind'] !== 'image' || $m['status'] === 'convert_failed') return null;   // foto rota: la web sigue con la anterior
  $used[$m['id']] = $m;
  $img = ['media' => $m['id']];
  if ($row['alt'] !== '') $img['alt'] = $row['alt'];
  if ($row['foco_x'] !== null && $row['foco_y'] !== null) $img['foco'] = ['x' => round((float)$row['foco_x'], 1), 'y' => round((float)$row['foco_y'], 1)];
  return $img;
}
/** @return array<string,mixed> rubros.json, productos.json y panel-media.json (la lista de fotos del panel que el build tiene que bajar y optimizar). */
function cat_export(): array {
  $used = []; $rubros = []; $productos = [];
  foreach (cat_rubros() as $r) {
    $o = ['id' => $r['id'], 'slug' => $r['slug'], 'nombre' => $r['nombre'], 'descripcion' => $r['descripcion'], 'orden' => (int)$r['orden'], 'activo' => (bool)$r['activo']];
    if ($img = cat_imagen($r, $used)) $o['imagen'] = $img;
    $rubros[] = $o;
  }
  foreach (cat_productos() as $p) {
    $o = ['id' => $p['id'], 'rubroId' => $p['rubro_id'], 'nombre' => $p['nombre'], 'descripcion' => $p['descripcion'], 'destacado' => (bool)$p['destacado'], 'activo' => (bool)$p['activo']];
    $v = json_decode((string)$p['variantes'], true);
    if (is_array($v) && $v) $o['variantes'] = array_values($v);
    if ($img = cat_imagen($p, $used)) $o['imagen'] = $img;
    $productos[] = $o;
  }
  ksort($used);
  $media = array_map(fn($m) => ['id' => $m['id'], 'ext' => $m['ext'], 'w' => (int)$m['w'], 'h' => (int)$m['h'], 'sha256' => $m['sha256'], 'status' => $m['status'], 'processed' => (bool)$m['processed']], array_values($used));
  return ['rubros.json' => $rubros, 'productos.json' => $productos, 'panel-media.json' => $media];
}

/* ====================== Formularios ====================== */
function cat_fields(string $kind): array {
  if ($kind === 'rubro') return [
    ['name' => 'nombre', 'type' => 'text', 'label' => 'Nombre del rubro', 'max' => 60, 'required' => true, 'help' => 'Así aparece en Inicio, en Productos, en el buscador y en el pie de página.'],
    ['name' => 'descripcion', 'type' => 'textarea', 'rows' => 2, 'label' => 'Descripción corta', 'max' => 140, 'required' => true, 'help' => 'Una línea que cuente qué hay en el rubro. Aparece debajo del nombre en Productos.'],
    ['name' => 'activo', 'type' => 'toggle', 'label' => 'Se muestra en la web'],
  ];
  $opts = [];
  foreach (cat_rubros() as $r) $opts[$r['id']] = $r['nombre'] . ($r['activo'] ? '' : ' (pausado)');
  return [
    ['name' => 'nombre', 'type' => 'text', 'label' => 'Nombre del producto', 'max' => 80, 'required' => true],
    ['name' => 'rubro_id', 'type' => 'select', 'label' => 'Rubro', 'options' => $opts, 'required' => true, 'help' => 'El producto aparece dentro de este rubro en la página Productos.'],
    ['name' => 'descripcion', 'type' => 'textarea', 'rows' => 2, 'label' => 'Descripción corta', 'max' => 160, 'help' => 'Para qué sirve o dónde se usa. Sin precios.'],
    ['name' => 'variantes', 'type' => 'list', 'label' => 'Medidas o variantes', 'item' => 'medida', 'add' => 'Agregar medida o variante', 'max_items' => 20,
      'help' => 'Opcional. Una por renglón, por ejemplo «6 mm», «2,44 x 1,22 m» o «Galvanizada». Cargá solo lo que tengas confirmado.',
      'fields' => [['name' => 'v', 'type' => 'text', 'label' => 'Medida o variante', 'max' => 60, 'required' => true]]],
    ['name' => 'destacado', 'type' => 'toggle', 'label' => 'Destacado', 'help' => 'Aparece primero dentro de su rubro en la página Productos, con la marca «Destacado».'],
    ['name' => 'activo', 'type' => 'toggle', 'label' => 'Se muestra en la web'],
  ];
}
function cat_values(string $kind, array $row): array {
  $v = ['nombre' => $row['nombre'], 'descripcion' => $row['descripcion'], 'activo' => (bool)$row['activo'], 'media_id' => $row['media_id'] ?? '', 'alt' => $row['alt'] ?? '',
    'foco_x' => $row['foco_x'], 'foco_y' => $row['foco_y']];
  if ($kind === 'producto') {
    $v['rubro_id'] = $row['rubro_id']; $v['destacado'] = (bool)$row['destacado'];
    $v['variantes'] = array_map(fn($x) => ['v' => $x], json_decode((string)$row['variantes'], true) ?: []);
  }
  return $v;
}
/** Valida la parte de la foto. Devuelve [media_id|null, alt, foco_x|null, foco_y|null]. */
function cat_parse_image(array $post, array &$errors): array {
  $mid = trim((string)($post['media_id'] ?? ''));
  $alt = ed_clean((string)($post['alt'] ?? ''));
  if (mb_strlen($alt) > 140) $errors['alt'] = 'La descripción de la foto es demasiado larga (máximo 140 caracteres).';
  if ($mid === '') return [null, $alt, null, null];
  $m = preg_match('/^[a-f0-9]{24}$/', $mid) ? pm_row($mid) : null;
  if (!$m || $m['kind'] !== 'image') { $errors['media_id'] = 'Esa foto ya no está disponible. Volvé a subirla.'; return [null, $alt, null, null]; }
  $fx = $post['foco_x'] ?? ''; $fy = $post['foco_y'] ?? '';
  if ($fx === '' || $fy === '' || !is_numeric($fx) || !is_numeric($fy)) return [$mid, $alt, null, null];
  return [$mid, $alt, max(0.0, min(100.0, round((float)$fx, 1))), max(0.0, min(100.0, round((float)$fy, 1)))];
}

function cat_image_field(array $v, array $errors, string $fallback, string $fallbackText): void {
  $mid = (string)($v['media_id'] ?? ''); $m = $mid !== '' ? pm_row($mid) : null;
  $src = $m ? P_BASE . '?p=media&id=' . rawurlencode($mid) . '&v=thumb' : '';
  $fx = $v['foco_x'] ?? null; $fy = $v['foco_y'] ?? null;
  $err = $errors['media_id'] ?? ($m && $m['status'] === 'convert_failed' ? pm_failed_message($m) : null);
  p_need_script('upload');
  echo '<fieldset class="group imgfield' . ($err ? ' has-err' : '') . '" data-imgfield data-upload="' . h(P_BASE . '?p=upload') . '" data-csrf="' . h(p_csrf()) . '" data-fallback="' . h($fallback) . '">'
     . '<legend>Foto</legend>'
     . '<p class="hint">Desde el celular podés sacarla en el momento. La achicamos antes de subirla y le quitamos los datos ocultos (ubicación GPS incluida).</p>'
     . '<div class="img-stage"' . ($src || $fallback ? '' : ' hidden') . ' data-stage>'
     . '<div class="img-box" data-focus-box tabindex="0" role="slider" aria-label="Punto de foco de la foto: tocá la parte más importante. Con las flechas también se mueve." aria-valuetext="' . h($fx === null ? 'centro' : 'horizontal ' . (int)$fx . '%, vertical ' . (int)$fy . '%') . '">'
     . '<img data-img src="' . h($src ?: $fallback) . '" alt=""><span class="focus-dot" data-dot' . ($src ? '' : ' hidden') . '></span></div>'
     . '<div class="crops" data-crops' . ($src ? '' : ' hidden') . '><span class="crop-label">Así se recorta</span><div class="crop crop-sq"><img alt="" src="' . h($src) . '"></div><div class="crop crop-wide"><img alt="" src="' . h($src) . '"></div></div>'
     . '</div>'
     . '<p class="muted img-note" data-note>' . ($src ? 'Tocá la foto para elegir qué parte no se puede cortar.' : h($fallbackText)) . '</p>'
     . '<div class="img-actions">'
     . '<input type="file" id="img-cam" class="sr-only" accept="image/*" capture="environment" data-file><label class="btn btn-ghost sm" for="img-cam">Sacar foto</label>'
     . '<input type="file" id="img-pick" class="sr-only" accept="image/jpeg,image/png,image/webp,image/avif" data-file><label class="btn btn-ghost sm" for="img-pick">Elegir foto</label>'
     . '<button type="button" class="btn btn-ghost sm" data-img-remove' . ($src ? '' : ' hidden') . '>Quitar foto</button></div>'
     . '<div class="up" data-up hidden><progress max="100" value="0" data-bar></progress><span class="up-text" data-up-text role="status" aria-live="polite"></span>'
     . '<button type="button" class="btn sm" data-up-retry hidden>Reintentar</button><button type="button" class="btn btn-ghost sm" data-up-cancel>Cancelar</button></div>'
     . ($err ? '<small class="err" role="alert">' . h($err) . '</small>' : '')
     . '<input type="hidden" name="media_id" value="' . h($m ? $mid : '') . '" data-media>'
     . '<input type="hidden" name="foco_x" value="' . h($fx === null ? '' : (string)$fx) . '" data-fx><input type="hidden" name="foco_y" value="' . h($fy === null ? '' : (string)$fy) . '" data-fy>';
  ed_render_field(['name' => 'alt', 'type' => 'text', 'label' => 'Qué se ve en la foto', 'max' => 140, 'help' => 'Para Google y para personas que no ven la imagen. Ejemplo: «Pila de chapas acanaladas en el depósito».'], $v['alt'] ?? '', $errors, '');
  echo '</fieldset>';
}

/* ====================== Guardado ====================== */
function cat_new_id(string $base, string $table): string {
  $base = $base !== '' ? substr($base, 0, 70) : 'item';
  $st = p_db()->prepare("SELECT 1 FROM $table WHERE id=?" . ($table === 'rubros' ? ' OR slug=?' : ''));
  for ($n = 1; ; $n++) {
    $id = $n === 1 ? $base : "$base-$n";
    $st->execute($table === 'rubros' ? [$id, $id] : [$id]);
    if (!$st->fetchColumn()) return $id;
  }
}
/** Guarda un rubro o producto. Devuelve los errores (vacío = guardado y redirigido). */
function cat_save(string $kind, ?array $row): array {
  $errors = [];
  $vals = ed_parse(cat_fields($kind), $_POST, $errors) + ['nombre' => '', 'descripcion' => '', 'rubro_id' => '', 'variantes' => [], 'activo' => false, 'destacado' => false];   // un campo con error no trae valor
  [$mid, $alt, $fx, $fy] = cat_parse_image($_POST, $errors);
  $isNew = $row === null; $table = $kind === 'rubro' ? 'rubros' : 'productos';
  $set = ['nombre' => $vals['nombre'], 'descripcion' => $vals['descripcion'], 'activo' => $vals['activo'] ? 1 : 0, 'media_id' => $mid, 'alt' => $alt, 'foco_x' => $fx, 'foco_y' => $fy];
  if ($kind === 'producto') {
    $rub = cat_rubro((string)$vals['rubro_id']);
    if (!$rub || $rub['deleted_at'] !== null) $errors['rubro_id'] = 'Elegí un rubro.';
    $vars = []; $seen = [];
    foreach ($vals['variantes'] as $x) { $k = cat_norm((string)($x['v'] ?? '')); if ($k === '' || isset($seen[$k])) continue; $seen[$k] = true; $vars[] = $x['v']; }
    $set += ['rubro_id' => $vals['rubro_id'], 'variantes' => json_encode($vars, JSON_UNESCAPED_UNICODE), 'destacado' => $vals['destacado'] ? 1 : 0];
    if (!$errors) {
      $st = p_db()->prepare('SELECT id, nombre FROM productos WHERE rubro_id=? AND deleted_at IS NULL AND id<>?'); $st->execute([$vals['rubro_id'], $row['id'] ?? '']);
      foreach ($st->fetchAll() as $o) if (cat_norm($o['nombre']) === cat_norm($vals['nombre'])) $errors['nombre'] = 'Ya hay un producto con ese nombre en este rubro.';
    }
  } elseif (!$errors) {
    $st = p_db()->prepare('SELECT nombre FROM rubros WHERE deleted_at IS NULL AND id<>?'); $st->execute([$row['id'] ?? '']);
    foreach ($st->fetchAll(PDO::FETCH_COLUMN) as $n) if (cat_norm($n) === cat_norm($vals['nombre'])) $errors['nombre'] = 'Ya hay un rubro con ese nombre.';
  }
  if ($errors) return $errors;

  $db = p_db(); $u = p_user()['email'] ?? ''; $now = time();
  if ($isNew) {
    if ($kind === 'rubro') {
      $id = cat_new_id(cat_slug($vals['nombre']), 'rubros');
      $orden = (int)$db->query('SELECT COALESCE(MAX(orden),0)+1 FROM rubros')->fetchColumn();
      $db->prepare('INSERT INTO rubros (id, slug, nombre, descripcion, activo, media_id, alt, foco_x, foco_y, orden, updated_at, updated_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)')
        ->execute([$id, $id, $set['nombre'], $set['descripcion'], $set['activo'], $mid, $alt, $fx, $fy, $orden, $now, $u]);
    } else {
      $id = cat_new_id($vals['rubro_id'] . '-' . cat_slug($vals['nombre']), 'productos');
      $orden = (int)$db->query('SELECT COALESCE(MAX(orden),0)+1 FROM productos')->fetchColumn();
      $db->prepare('INSERT INTO productos (id, rubro_id, nombre, descripcion, variantes, activo, destacado, media_id, alt, foco_x, foco_y, orden, updated_at, updated_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
        ->execute([$id, $set['rubro_id'], $set['nombre'], $set['descripcion'], $set['variantes'], $set['activo'], $set['destacado'], $mid, $alt, $fx, $fy, $orden, $now, $u]);
    }
    cat_version_save($kind, $id, 'Creado');
    p_audit($kind === 'rubro' ? 'rubro.create' : 'producto.create', $vals['nombre']);
    p_flash('ok', ($kind === 'rubro' ? 'Rubro' : 'Producto') . ' «' . $vals['nombre'] . '» creado. Falta publicar para que se vea en la web.');
    p_redirect(p_url($kind, ['id' => $id]));
  }
  $id = $row['id'];
  if ($kind === 'producto' && $set['rubro_id'] !== $row['rubro_id']) $set['orden'] = (int)$db->query('SELECT COALESCE(MAX(orden),0)+1 FROM productos')->fetchColumn();   // pasa al final del rubro nuevo
  $before = cat_snapshot($kind, $row); $after = cat_snapshot($kind, array_merge($row, $set));
  if ($before == $after) { p_flash('ok', 'No había cambios para guardar.'); p_redirect(p_url($kind, ['id' => $id])); }
  cat_update($kind, $id, $set);
  cat_version_save($kind, $id);
  p_audit($kind === 'rubro' ? 'rubro.save' : 'producto.save', $vals['nombre']);
  p_flash('ok', '«' . $vals['nombre'] . '» guardado. Falta publicar para que se vea en la web.');
  p_redirect(p_url($kind, ['id' => $id]));
}

/** Papelera, restaurar, borrar definitivo, pausar/activar. Devuelve false si la acción no es de acá. */
function cat_item_action(string $act, string $kind, string $id, string $back): bool {
  $row = $kind === 'rubro' ? cat_rubro($id) : cat_producto($id);
  if (!$row) { p_flash('err', 'No encontramos ese elemento.'); p_redirect($back); }
  $label = ($kind === 'rubro' ? 'el rubro' : 'el producto') . ' «' . $row['nombre'] . '»';
  switch ($act) {
    case 'toggle':
      cat_update($kind, $id, ['activo' => $row['activo'] ? 0 : 1]);
      cat_version_save($kind, $id, $row['activo'] ? 'Pausado' : 'Activado');
      p_audit($kind . '.' . ($row['activo'] ? 'pause' : 'activate'), $row['nombre']);
      p_flash('ok', ($row['activo'] ? 'Pausamos ' : 'Activamos ') . $label . '. Falta publicar para que se vea en la web.');
      break;
    case 'trash':
      if ($kind === 'rubro') {
        $n = (int)(cat_counts()[$id] ?? 0);
        if ($n) { p_flash('err', "No se puede mandar a la papelera $label: tiene $n " . ($n === 1 ? 'producto' : 'productos') . '. Pasalos a otro rubro o mandalos a la papelera primero.'); p_redirect($back); }
      }
      cat_update($kind, $id, ['deleted_at' => time()]);
      p_audit($kind . '.trash', $row['nombre']);
      p_flash('ok', 'Mandamos ' . $label . ' a la papelera. Desde ahí lo podés recuperar.');
      p_redirect(p_url('productos', ['v' => 'papelera']));
    case 'restore':
      if ($kind === 'producto') { $r = cat_rubro($row['rubro_id']); if (!$r || $r['deleted_at'] !== null) { p_flash('err', 'Primero recuperá su rubro («' . ($r['nombre'] ?? $row['rubro_id']) . '»).'); p_redirect($back); } }
      $orden = (int)p_db()->query('SELECT COALESCE(MAX(orden),0)+1 FROM ' . ($kind === 'rubro' ? 'rubros' : 'productos'))->fetchColumn();
      cat_update($kind, $id, ['deleted_at' => null, 'orden' => $orden]);
      p_audit($kind . '.restore', $row['nombre']);
      p_flash('ok', 'Recuperamos ' . $label . ' (quedó al final de la lista). Falta publicar para que se vea en la web.');
      break;
    case 'purge':
      if (!p_is_owner(p_user())) { p_flash('err', 'Solo el dueño puede borrar definitivamente.'); p_redirect($back); }
      if ($row['deleted_at'] === null) { p_flash('err', 'Primero mandalo a la papelera.'); p_redirect($back); }
      if ($kind === 'rubro') { $st = p_db()->prepare('SELECT COUNT(*) FROM productos WHERE rubro_id=?'); $st->execute([$id]); if ($st->fetchColumn()) { p_flash('err', 'Ese rubro todavía tiene productos en la papelera. Borralos primero.'); p_redirect($back); } }
      p_db()->prepare('DELETE FROM ' . ($kind === 'rubro' ? 'rubros' : 'productos') . ' WHERE id=?')->execute([$id]);
      p_db()->prepare('DELETE FROM item_versions WHERE kind=? AND item_id=?')->execute([$kind, $id]);
      p_audit($kind . '.purge', $row['nombre']);
      p_flash('ok', 'Borramos ' . $label . ' para siempre.');
      break;
    default: return false;
  }
  p_redirect($back);
}

/** Guarda un orden nuevo. Para productos de un rubro reusa los lugares que ya ocupaban, así no se mueve nada más. */
function cat_save_order(string $kind, array $ids, ?string $rubro = null): void {
  $ids = array_values(array_unique(array_filter(array_map('strval', $ids))));
  $db = p_db();
  if ($kind === 'rubro') {
    $cur = array_column(cat_rubros(), 'id');
    if (count($ids) !== count($cur) || array_diff($cur, $ids)) { p_flash('err', 'La lista cambió mientras ordenabas. Volvé a intentarlo.'); return; }
    $slots = range(1, count($ids));
  } else {
    $st = $db->prepare('SELECT id, orden FROM productos WHERE rubro_id=? AND deleted_at IS NULL ORDER BY orden'); $st->execute([(string)$rubro]);
    $cur = $st->fetchAll(PDO::FETCH_KEY_PAIR);
    if (count($ids) !== count($cur) || array_diff(array_keys($cur), $ids)) { p_flash('err', 'La lista cambió mientras ordenabas. Volvé a intentarlo.'); return; }
    $slots = array_values($cur); sort($slots);
  }
  $tbl = $kind === 'rubro' ? 'rubros' : 'productos';
  $st = $db->prepare("SELECT orden FROM $tbl WHERE id=?"); $changed = false;
  foreach ($ids as $i => $id) { $st->execute([$id]); if ((int)$st->fetchColumn() !== (int)$slots[$i]) $changed = true; }
  if (!$changed) { p_flash('ok', 'El orden ya era ese.'); return; }
  $db->beginTransaction();
  $up = $db->prepare("UPDATE $tbl SET orden=?, updated_at=?, updated_by=? WHERE id=?");
  foreach ($ids as $i => $id) $up->execute([$slots[$i], time(), p_user()['email'] ?? '', $id]);
  $db->commit();
  p_audit($kind === 'rubro' ? 'rubro.order' : 'producto.order', $kind === 'rubro' ? 'Rubros' : (cat_rubro((string)$rubro)['nombre'] ?? ''));
  p_flash('ok', 'Orden guardado. Falta publicar para que se vea en la web.');
}

/* ====================== Pantallas ====================== */
function cat_tabs(string $v): void {
  $nP = (int)p_db()->query('SELECT COUNT(*) FROM productos WHERE deleted_at IS NULL')->fetchColumn();
  $nR = (int)p_db()->query('SELECT COUNT(*) FROM rubros WHERE deleted_at IS NULL')->fetchColumn();
  $nT = (int)p_db()->query('SELECT (SELECT COUNT(*) FROM productos WHERE deleted_at IS NOT NULL) + (SELECT COUNT(*) FROM rubros WHERE deleted_at IS NOT NULL)')->fetchColumn();
  echo '<nav class="tabs" aria-label="Catálogo">';
  foreach (['' => "Productos ($nP)", 'rubros' => "Rubros ($nR)", 'papelera' => "Papelera ($nT)"] as $k => $l)
    echo '<a href="' . p_url('productos', $k === '' ? [] : ['v' => $k]) . '"' . ($k === $v || ($v === 'ordenar' && $k === '') ? ' aria-current="page" class="on"' : '') . '>' . h($l) . '</a>';
  echo '</nav>';
}
function cat_badges(array $row, bool $product, bool $hasImg = true): string {
  $o = '';
  if (!empty($row['media_id']) && in_array($row['media_id'], cat_failed_ids(), true)) $o .= '<span class="tag tag-err">Foto con error</span>';
  if (!$row['activo']) $o .= '<span class="tag tag-off">Pausado</span>';
  if ($product && $row['destacado']) $o .= '<span class="tag">Destacado</span>';
  if (!$hasImg) $o .= '<span class="tag tag-soft">Sin foto</span>';   // la foto del rubro o la que ya publica la web también cuentan
  return $o;
}
function cat_thumb_html(string $src): string {
  return $src !== '' ? '<img class="thumb" src="' . h($src) . '" alt="" loading="lazy" width="64" height="48">' : '<span class="thumb thumb-empty" aria-hidden="true"></span>';
}

function page_productos(): void {
  $v = (string)($_GET['v'] ?? '');
  if (!in_array($v, ['', 'rubros', 'papelera', 'ordenar'], true)) $v = '';
  cat_ensure();
  if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    p_csrf_check();
    $back = p_url('productos', array_filter(['v' => $v, 'rubro' => $_GET['rubro'] ?? null, 'q' => $_GET['q'] ?? null, 'estado' => $_GET['estado'] ?? null, 'pag' => $_GET['pag'] ?? null]));
    $act = (string)($_POST['action'] ?? '');
    if (isset($_POST['toggle'])) cat_item_action('toggle', $v === 'rubros' ? 'rubro' : 'producto', (string)$_POST['toggle'], $back);
    if ($act === 'order') { cat_save_order($v === 'rubros' ? 'rubro' : 'producto', (array)($_POST['orden'] ?? []), $v === 'ordenar' ? (string)($_GET['rubro'] ?? '') : null); p_redirect($back); }
    $kind = ($_POST['kind'] ?? '') === 'rubro' ? 'rubro' : 'producto';
    if (!cat_item_action($act, $kind, (string)($_POST['id'] ?? ''), $back)) { p_flash('err', 'Acción desconocida.'); p_redirect($back); }
  }
  p_app_page('Rubros y productos', 'productos', function () use ($v) {
    cat_tabs($v);
    match ($v) { 'rubros' => cat_view_rubros(), 'papelera' => cat_view_trash(), 'ordenar' => cat_view_order(), default => cat_view_productos() };
  }, 'Lo que cargues acá aparece en Productos, en el buscador, en los accesos por rubro y en la grilla de Inicio. Sin precios.');
}

function cat_view_productos(): void {
  $rubros = cat_rubros(); $rn = array_column($rubros, null, 'id');
  $q = mb_substr(trim((string)($_GET['q'] ?? '')), 0, 80); $fr = (string)($_GET['rubro'] ?? ''); $fe = (string)($_GET['estado'] ?? '');
  $estados = ['' => 'Todos', 'activos' => 'Se muestran', 'pausados' => 'Pausados', 'destacados' => 'Destacados', 'sinfoto' => 'Sin foto propia'];
  if (!isset($estados[$fe])) $fe = '';
  $nq = cat_norm($q);
  $list = array_values(array_filter(cat_productos(), function ($p) use ($nq, $fr, $fe, $rn) {
    if ($fr !== '' && $p['rubro_id'] !== $fr) return false;
    if ($fe === 'activos' && !$p['activo']) return false;
    if ($fe === 'pausados' && $p['activo']) return false;
    if ($fe === 'destacados' && !$p['destacado']) return false;
    if ($fe === 'sinfoto' && !empty($p['media_id'])) return false;
    if ($nq !== '') {
      $hay = cat_norm($p['nombre'] . ' ' . $p['descripcion'] . ' ' . implode(' ', json_decode((string)$p['variantes'], true) ?: []) . ' ' . ($rn[$p['rubro_id']]['nombre'] ?? ''));
      foreach (explode(' ', $nq) as $w) if (!str_contains($hay, $w)) return false;
    }
    return true;
  }));
  // Orden de la lista: como en la web (rubro y después producto)
  $ro = array_map(fn($r) => (int)$r['orden'], $rn);
  usort($list, fn($a, $b) => [$ro[$a['rubro_id']] ?? 999, (int)$a['orden']] <=> [$ro[$b['rubro_id']] ?? 999, (int)$b['orden']]);
  $total = count($list); $pages = max(1, (int)ceil($total / CAT_PER_PAGE)); $pag = max(1, min($pages, (int)($_GET['pag'] ?? 1)));
  $slice = array_slice($list, ($pag - 1) * CAT_PER_PAGE, CAT_PER_PAGE);

  echo '<section class="card"><form class="filters" method="get" action="' . P_BASE . '" role="search"><input type="hidden" name="p" value="productos">'
     . '<div class="field"><label for="f-q">Buscar</label><input id="f-q" name="q" type="search" value="' . h($q) . '" placeholder="Nombre, medida o descripción" maxlength="80"></div>'
     . '<div class="field"><label for="f-rubro">Rubro</label><select id="f-rubro" name="rubro"><option value="">Todos los rubros</option>';
  foreach ($rubros as $r) echo '<option value="' . h($r['id']) . '"' . ($r['id'] === $fr ? ' selected' : '') . '>' . h($r['nombre']) . '</option>';
  echo '</select></div><div class="field"><label for="f-estado">Estado</label><select id="f-estado" name="estado">';
  foreach ($estados as $k => $l) echo '<option value="' . h($k) . '"' . ($k === $fe ? ' selected' : '') . '>' . h($l) . '</option>';
  echo '</select></div><div class="filters-actions"><button class="btn" type="submit">Buscar</button>' . ($q !== '' || $fr !== '' || $fe !== '' ? '<a class="btn btn-ghost" href="' . p_url('productos') . '">Limpiar</a>' : '') . '</div></form></section>';

  echo '<div class="list-tools"><a class="btn" href="' . p_url('producto', ['nuevo' => 1] + ($fr !== '' ? ['rubro' => $fr] : [])) . '">+ Agregar producto</a>'
     . ($fr !== '' ? '<a class="btn btn-ghost" href="' . p_url('productos', ['v' => 'ordenar', 'rubro' => $fr]) . '">Ordenar los productos de este rubro</a>' : '<span class="muted">Para cambiar el orden, filtrá por un rubro.</span>') . '</div>';

  echo '<section class="card"><h2 class="sr-only">Resultados</h2><p class="muted" role="status">' . ($total === 0 ? 'No encontramos productos con esos filtros.' : $total . ' ' . ($total === 1 ? 'producto' : 'productos') . ($pages > 1 ? " · página $pag de $pages" : '')) . '</p>';
  if ($slice) {
    $qs = array_filter(['q' => $q, 'rubro' => $fr, 'estado' => $fe, 'pag' => $pag > 1 ? (string)$pag : '']);
    echo '<form method="post" action="' . p_url('productos', $qs) . '">' . p_csrf_field() . '<ul class="rows items">';
    foreach ($slice as $p) {
      $r = $rn[$p['rubro_id']] ?? null;
      $src = cat_thumb($p, 'productos', $p['id']) ?: cat_thumb($r, 'rubros', $r['slug'] ?? '');
      echo '<li class="' . ($p['activo'] ? '' : 'is-off') . '">' . cat_thumb_html($src)
         . '<div class="row-main"><a class="row-title" href="' . p_url('producto', ['id' => $p['id']]) . '">' . h($p['nombre']) . '</a><small>' . h($r['nombre'] ?? '—') . '</small><span class="tags">' . cat_badges($p, true, $src !== '') . '</span></div>'
         . '<button class="btn btn-ghost sm" type="submit" name="toggle" value="' . h($p['id']) . '">' . ($p['activo'] ? 'Pausar' : 'Activar') . '<span class="sr-only"> ' . h($p['nombre']) . '</span></button></li>';
    }
    echo '</ul></form>';
    if ($pages > 1) {
      echo '<nav class="pager" aria-label="Páginas">';
      for ($i = 1; $i <= $pages; $i++) echo $i === $pag ? '<span aria-current="page">' . $i . '</span>' : '<a href="' . p_url('productos', array_filter(['q' => $q, 'rubro' => $fr, 'estado' => $fe]) + ['pag' => $i]) . '">' . $i . '</a>';
      echo '</nav>';
    }
  }
  echo '</section>';
}

function cat_sortable(array $items, string $kind, string $hint): void {
  echo '<p class="muted">' . h($hint) . '</p><ol class="sortable" data-sortable>';
  foreach ($items as $it) {
    $src = $kind === 'rubro' ? cat_thumb($it, 'rubros', $it['slug']) : cat_thumb($it, 'productos', $it['id']);
    echo '<li draggable="true" class="' . ($it['activo'] ? '' : 'is-off') . '"><span class="grip" aria-hidden="true">⋮⋮</span><input type="hidden" name="orden[]" value="' . h($it['id']) . '">' . cat_thumb_html($src)
       . '<div class="row-main"><a class="row-title" href="' . p_url($kind, ['id' => $it['id']]) . '">' . h($it['nombre']) . '</a>' . ($it['_sub'] ?? '') . '<span class="tags">' . cat_badges($it, $kind === 'producto', $src !== '') . '</span></div>'
       . '<span class="sort-btns"><button type="button" class="ib" data-sort-up aria-label="Subir ' . h($it['nombre']) . '">↑</button><button type="button" class="ib" data-sort-down aria-label="Bajar ' . h($it['nombre']) . '">↓</button></span>'
       . ($kind === 'rubro' ? '<button class="btn btn-ghost sm" type="submit" name="toggle" value="' . h($it['id']) . '">' . ($it['activo'] ? 'Pausar' : 'Activar') . '<span class="sr-only"> ' . h($it['nombre']) . '</span></button>' : '')
       . '</li>';
  }
  echo '</ol><div class="form-actions sticky-actions"><button class="btn" type="submit" name="action" value="order" data-order-save>Guardar orden</button><span class="muted" data-order-state aria-live="polite"></span></div>';
}

function cat_view_rubros(): void {
  $counts = cat_counts();
  $items = array_map(function ($r) use ($counts) { $n = (int)($counts[$r['id']] ?? 0); $r['_sub'] = '<small>' . $n . ' ' . ($n === 1 ? 'producto' : 'productos') . '</small>'; return $r; }, cat_rubros());
  echo '<div class="list-tools"><a class="btn" href="' . p_url('rubro', ['nuevo' => 1]) . '">+ Agregar rubro</a></div>';
  echo '<section class="card"><h2>Orden de los rubros</h2><form method="post" action="' . p_url('productos', ['v' => 'rubros']) . '">' . p_csrf_field();
  cat_sortable($items, 'rubro', 'Arrastrá los rubros (o usá las flechas) y tocá «Guardar orden». Es el orden de Inicio, de Productos y del buscador. Un rubro pausado se oculta junto con sus productos.');
  echo '</form></section>';
}

function cat_view_order(): void {
  $rid = (string)($_GET['rubro'] ?? ''); $r = cat_rubro($rid);
  if (!$r || $r['deleted_at'] !== null) { echo '<section class="card"><p>Elegí un rubro para ordenar sus productos.</p><p><a class="btn btn-ghost" href="' . p_url('productos') . '">Volver</a></p></section>'; return; }
  $items = array_values(array_filter(cat_productos(), fn($p) => $p['rubro_id'] === $rid));
  echo '<section class="card"><h2>Orden de los productos de «' . h($r['nombre']) . '»</h2>';
  if (!$items) { echo '<p class="muted">Este rubro no tiene productos todavía.</p></section>'; return; }
  echo '<form method="post" action="' . p_url('productos', ['v' => 'ordenar', 'rubro' => $rid]) . '">' . p_csrf_field();
  cat_sortable($items, 'producto', 'Arrastrá los productos (o usá las flechas) y tocá «Guardar orden». Así aparecen dentro del rubro en la página Productos.');
  echo '</form><p><a href="' . p_url('productos', ['rubro' => $rid]) . '">← Volver a la lista</a></p></section>';
}

function cat_view_trash(): void {
  $rs = cat_rubros(true); $ps = cat_productos(true); $owner = p_is_owner(p_user());
  echo '<section class="card"><h2>Papelera</h2><p class="muted">Lo que está acá no se muestra en la web. Lo podés recuperar cuando quieras' . ($owner ? ' o borrarlo para siempre.' : '.') . '</p>';
  if (!$rs && !$ps) { echo '<p>La papelera está vacía.</p></section>'; return; }
  echo '<ul class="rows items">';
  foreach ([['rubro', $rs], ['producto', $ps]] as [$kind, $rows]) foreach ($rows as $it) {
    echo '<li><div class="row-main"><strong>' . h($it['nombre']) . '</strong><small>' . ($kind === 'rubro' ? 'Rubro' : 'Producto') . ' · en la papelera desde el ' . h(p_fmt_date((int)$it['deleted_at'])) . '</small></div><span class="row-actions">'
       . '<form method="post" action="' . p_url('productos', ['v' => 'papelera']) . '">' . p_csrf_field() . '<input type="hidden" name="kind" value="' . $kind . '"><input type="hidden" name="id" value="' . h($it['id']) . '"><button class="btn btn-ghost sm" name="action" value="restore" type="submit">Recuperar<span class="sr-only"> ' . h($it['nombre']) . '</span></button></form>'
       . ($owner ? '<form method="post" action="' . p_url('productos', ['v' => 'papelera']) . '" data-confirm="¿Borrar «' . h($it['nombre']) . '» para siempre? No se puede deshacer.">' . p_csrf_field() . '<input type="hidden" name="kind" value="' . $kind . '"><input type="hidden" name="id" value="' . h($it['id']) . '"><button class="btn btn-danger sm" name="action" value="purge" type="submit">Borrar para siempre<span class="sr-only"> ' . h($it['nombre']) . '</span></button></form>' : '')
       . '</span></li>';
  }
  echo '</ul></section>';
}

/** Editor de un rubro o producto (nuevo si viene ?nuevo=1). */
function cat_edit_page(string $kind): void {
  cat_ensure();
  $id = (string)($_GET['id'] ?? ''); $row = $id !== '' ? ($kind === 'rubro' ? cat_rubro($id) : cat_producto($id)) : null;
  $isNew = $row === null;
  if ($isNew && empty($_GET['nuevo'])) { http_response_code(404); p_render_error('No encontramos ese ' . $kind, 'Puede que lo hayan borrado. Volvé a la lista de Rubros y productos.'); }
  if ($kind === 'producto' && $isNew && !cat_rubros()) { p_flash('err', 'Primero creá un rubro.'); p_redirect(p_url('productos', ['v' => 'rubros'])); }
  $errors = []; $values = null;
  if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    p_csrf_check();
    $act = (string)($_POST['action'] ?? 'save');
    if (!$isNew && $act === 'restore') {
      $snap = cat_version_get($kind, $row['id'], (int)($_POST['version'] ?? 0));
      if ($snap === null) p_flash('err', 'No encontramos esa versión.');
      else {
        if ($kind === 'producto') { $r = cat_rubro((string)($snap['rubro_id'] ?? '')); if (!$r || $r['deleted_at'] !== null) unset($snap['rubro_id']); }
        if (!empty($snap['media_id']) && !pm_row((string)$snap['media_id'])) $snap['media_id'] = null;
        cat_update($kind, $row['id'], $snap); cat_version_save($kind, $row['id'], 'Restaurada una versión anterior');
        p_audit($kind . '.restore_version', $row['nombre']);
        p_flash('ok', 'Volvimos a la versión anterior. Falta publicar para que se vea en la web.');
      }
      p_redirect(p_url($kind, ['id' => $row['id']]));
    }
    if (!$isNew && in_array($act, ['trash', 'toggle'], true)) cat_item_action($act, $kind, $row['id'], p_url($kind, ['id' => $row['id']]));
    $errors = cat_save($kind, $row);   // si guarda, redirige
    p_flash('err', 'No se guardó: revisá los campos marcados.');
    $values = $_POST; $values['activo'] = !empty($_POST['activo']); $values['destacado'] = !empty($_POST['destacado']);
    if (isset($values['variantes']) && is_array($values['variantes'])) $values['variantes'] = array_values(array_filter($values['variantes'], 'is_array'));
  }
  $rubros = cat_rubros();
  if ($values === null) $values = $isNew ? ['activo' => true, 'destacado' => false, 'rubro_id' => (string)($_GET['rubro'] ?? ''), 'variantes' => []] : cat_values($kind, $row);
  if ($kind === 'rubro') { $fb = $row ? cat_thumb(null, 'rubros', $row['slug']) : ''; $fbText = $fb ? 'Hoy la web usa esta foto. Si subís una propia, la reemplaza.' : 'Sin foto: en la web se muestra un fondo de chapa con el nombre del rubro.'; }
  else { $r = cat_rubro((string)($values['rubro_id'] ?? '')); $fb = ($row ? cat_thumb(null, 'productos', $row['id']) : '') ?: ($r ? cat_thumb($r, 'rubros', $r['slug']) : ''); $fbText = $fb ? 'Sin foto propia: en la web se usa la foto del rubro.' : 'Sin foto: en la web se muestra un fondo de chapa con el nombre del rubro.'; }
  $title = $isNew ? ($kind === 'rubro' ? 'Nuevo rubro' : 'Nuevo producto') : (string)$row['nombre'];
  p_app_page($title, 'productos', function () use ($kind, $row, $isNew, $values, $errors, $fb, $fbText) {
    echo '<p class="crumbs"><a href="' . p_url('productos', $kind === 'rubro' ? ['v' => 'rubros'] : []) . '">← ' . ($kind === 'rubro' ? 'Rubros' : 'Productos') . '</a></p>';
    echo '<section class="card sec"><form method="post" action="' . p_url($kind, $isNew ? ['nuevo' => 1] : ['id' => $row['id']]) . '" class="form edit" novalidate data-item-form>' . p_csrf_field() . '<input type="hidden" name="action" value="save">';
    ed_render_fields(cat_fields($kind), $values, $errors);
    cat_image_field($values, $errors, $fb, $fbText);
    if ($kind === 'rubro' && !$isNew) echo '<p class="muted">Dirección en la web: <code>/productos#' . h($row['slug']) . '</code> (no cambia aunque cambies el nombre, para no romper links).</p>';
    echo '<div class="form-actions"><button class="btn" type="submit">' . ($isNew ? 'Crear' : 'Guardar') . '</button>' . ($isNew ? '<a class="btn btn-ghost" href="' . p_url('productos', $kind === 'rubro' ? ['v' => 'rubros'] : []) . '">Cancelar</a>' : '') . '</div></form></section>';
    if ($isNew) return;
    $vers = cat_versions($kind, $row['id']);
    if ($vers) {
      echo '<section class="card"><details class="versions"><summary>Versiones anteriores (' . count($vers) . ')</summary><ul class="rows">';
      foreach ($vers as $i => $v) {
        echo '<li><div><strong>' . h(p_fmt_date((int)$v['saved_at'])) . '</strong><small>' . h($v['saved_by'] ?: '—') . ($v['note'] ? ' · ' . h($v['note']) : '') . ($i === 0 ? ' · es la versión actual' : '') . '</small></div>';
        if ($i > 0) echo '<form method="post" action="' . p_url($kind, ['id' => $row['id']]) . '" data-confirm="¿Volver a esta versión? La actual queda en el historial.">' . p_csrf_field() . '<input type="hidden" name="action" value="restore"><input type="hidden" name="version" value="' . (int)$v['id'] . '"><button class="btn btn-ghost sm" type="submit">Restaurar</button></form>';
        echo '</li>';
      }
      echo '</ul></details></section>';
    }
    $n = $kind === 'rubro' ? (int)(cat_counts()[$row['id']] ?? 0) : 0;
    echo '<section class="card danger-zone"><h2>Sacar de la web</h2>'
       . '<p class="muted">Pausarlo lo oculta sin perder nada. Mandarlo a la papelera lo saca de la lista; desde la papelera se recupera.' . ($n ? " Este rubro tiene $n " . ($n === 1 ? 'producto' : 'productos') . ': para mandarlo a la papelera, primero pasalos a otro rubro.' : '') . '</p><div class="row-actions">'
       . '<form method="post" action="' . p_url($kind, ['id' => $row['id']]) . '">' . p_csrf_field() . '<button class="btn btn-ghost" name="action" value="toggle" type="submit">' . ($row['activo'] ? 'Pausar' : 'Activar') . '</button></form>'
       . '<form method="post" action="' . p_url($kind, ['id' => $row['id']]) . '" data-confirm="¿Mandar «' . h($row['nombre']) . '» a la papelera?">' . p_csrf_field() . '<button class="btn btn-danger" name="action" value="trash" type="submit"' . ($n ? ' disabled' : '') . '>Mandar a la papelera</button></form></div></section>';
  });
}
function page_producto(): void { cat_edit_page('producto'); }
function page_rubro(): void { cat_edit_page('rubro'); }
