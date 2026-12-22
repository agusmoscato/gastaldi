<?php
/**
 * Motor de formularios del panel: cada campo declara su tipo, largo máximo y ayuda; el mismo esquema dibuja el
 * formulario y valida lo que llega (nunca se confía en el navegador). Tipos: text, textarea, url, email, number,
 * date, time, toggle, select, group, list, schedule; y con archivos o formato (editor_media.php): image, gallery, video, richtext.
 */
declare(strict_types=1);
defined('G_PANEL') or exit;
require_once __DIR__ . '/editor_media.php';

function ed_id(string $name): string { return 'f-' . trim(preg_replace('/[^a-z0-9_]+/i', '-', $name), '-'); }
function ed_clean(string $v, bool $multi = false): string {
  $v = str_replace("\r\n", "\n", $v);
  $v = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $v) ?? '';
  if (!$multi) return trim(preg_replace('/\s+/u', ' ', $v) ?? '');
  return trim(preg_replace("/\n{3,}/", "\n\n", $v) ?? '');
}

/* ====================== Validación ====================== */
/** @return array valores limpios; los errores se agregan a $errors[nombre-del-input] */
function ed_parse(array $fields, array $post, array &$errors, string $prefix = ''): array {
  $out = [];
  foreach ($fields as $f) {
    $n = $f['name']; $name = $prefix === '' ? $n : $prefix . '[' . $n . ']'; $raw = $post[$n] ?? null; $label = $f['label'] ?? $n;
    $err = function (string $m) use (&$errors, $name) { $errors[$name] = $m; };
    switch ($f['type']) {
      case 'toggle': $out[$n] = !empty($raw); break;
      case 'group': $out[$n] = ed_parse($f['fields'], is_array($raw) ? $raw : [], $errors, $name); break;
      case 'hidden': $out[$n] = is_scalar($raw) ? $raw : ($f['default'] ?? ''); break;
      case 'select':
        $v = is_string($raw) ? $raw : '';
        if (!array_key_exists($v, $f['options'])) { $err("Elegí una opción en «{$label}»."); $v = (string)array_key_first($f['options']); }
        $out[$n] = $v; break;
      case 'list':
        $items = []; $src = is_array($raw) ? $raw : [];
        ksort($src);
        foreach ($src as $i => $item) {
          if (!is_array($item)) continue;
          $sub = []; $itemName = $name . '[' . $i . ']';
          $vals = ed_parse($f['fields'], $item, $sub, $itemName);
          $blank = true; foreach ($f['fields'] as $sf) { if (in_array($sf['type'], ['text', 'textarea', 'url', 'email']) && trim((string)($item[$sf['name']] ?? '')) !== '') $blank = false; }
          if ($blank && empty($f['keep_blank'])) continue;      // fila vacía: se ignora
          if (!empty($f['primary'])) $vals['_idx'] = (string)$i;
          $errors += $sub; $items[] = $vals;
        }
        $min = (int)($f['min_items'] ?? 0); $max = (int)($f['max_items'] ?? 100);
        if (count($items) < $min) $err("Cargá al menos $min " . ($f['item'] ?? 'elemento') . ($min > 1 ? 's' : '') . '.');
        if (count($items) > $max) $err("Como máximo $max " . ($f['item'] ?? 'elemento') . 's.');
        $out[$n] = $items; break;
      case 'schedule': $out[$n] = ed_parse_schedule(is_array($raw) ? $raw : [], $errors, $name); break;
      case 'image': $out[$n] = ed_parse_image($f, is_array($raw) ? $raw : [], $errors, $name, $label); break;
      case 'gallery': $out[$n] = ed_parse_gallery($f, is_array($raw) ? $raw : [], $errors, $name, $label); break;
      case 'video': $out[$n] = ed_parse_video($f, is_array($raw) ? $raw : [], $errors, $name); break;
      case 'richtext': $out[$n] = ed_parse_richtext($f, $raw, $errors, $name, $label); break;
      case 'checks': $out[$n] = array_values(array_filter(array_keys($f['options']), fn($k) => is_array($raw) && in_array((string)$k, array_map('strval', $raw), true))); break;
      default:
        $v = is_string($raw) ? ed_clean($raw, $f['type'] === 'textarea') : '';
        $max = (int)($f['max'] ?? 200);
        if ($v === '') {
          if (!empty($f['required'])) { $err("Completá «{$label}»."); }
          $out[$n] = $f['type'] === 'number' ? null : ''; break;
        }
        if (mb_strlen($v) > $max) { $err("«{$label}» es demasiado largo (máximo $max caracteres, tiene " . mb_strlen($v) . ').'); break; }
        if (isset($f['min']) && $f['type'] !== 'number' && mb_strlen($v) < (int)$f['min']) { $err("«{$label}» es muy corto (mínimo {$f['min']} caracteres)."); }
        if ($f['type'] === 'url') {
          $ok = filter_var($v, FILTER_VALIDATE_URL) && preg_match('~^https://~i', $v);
          if (!$ok) { $err("«{$label}» tiene que ser un link completo que empiece con https://"); break; }
          if (!empty($f['host']) && !preg_match('~^https://([a-z0-9-]+\.)*(' . $f['host'] . ')(/|$|\?)~i', $v)) { $err("«{$label}» tiene que ser un link de " . str_replace('\\', '', explode('|', $f['host'])[0]) . '.'); break; }
        }
        if ($f['type'] === 'email' && !filter_var($v, FILTER_VALIDATE_EMAIL)) { $err("«{$label}» no es un email válido."); break; }
        if ($f['type'] === 'date') { $d = DateTime::createFromFormat('!Y-m-d', $v); if (!$d || $d->format('Y-m-d') !== $v) { $err("«{$label}» no es una fecha válida."); break; } }
        if ($f['type'] === 'time' && !preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $v)) { $err("«{$label}» no es una hora válida."); break; }
        if ($f['type'] === 'number') {
          $num = str_replace(',', '.', $v);
          if (!is_numeric($num)) { $err("«{$label}» tiene que ser un número."); break; }
          $v = (float)$num;
          if (isset($f['range']) && ($v < $f['range'][0] || $v > $f['range'][1])) { $err("«{$label}» está fuera de rango."); break; }
        }
        if (!empty($f['pattern']) && is_string($v) && !preg_match($f['pattern'], $v)) { $err($f['pattern_msg'] ?? "«{$label}» no tiene un formato válido."); break; }
        $out[$n] = $v;
    }
  }
  return $out;
}

/** Grilla por día: hasta dos tramos (mañana y tarde). Lo vacío = cerrado. */
function ed_parse_schedule(array $post, array &$errors, string $name): array {
  $dias = [];
  foreach (P_DIAS as $k => [$label]) {
    $row = is_array($post[$k] ?? null) ? $post[$k] : []; $tramos = []; $lim = null;
    foreach ([1, 2] as $t) {
      $a = trim((string)($row["a$t"] ?? '')); $c = trim((string)($row["c$t"] ?? ''));
      $field = $name . "[$k][a$t]";
      if ($a === '' && $c === '') continue;
      if ($a === '' || $c === '') { $errors[$field] = "$label: completá «desde» y «hasta» del tramo $t (o dejá los dos vacíos)."; continue; }
      if (!preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $a) || !preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $c)) { $errors[$field] = "$label: hora inválida en el tramo $t."; continue; }
      if ($c <= $a) { $errors[$field] = "$label: en el tramo $t, «hasta» tiene que ser después de «desde»."; continue; }
      if ($lim !== null && $a < $lim) { $errors[$field] = "$label: el segundo tramo tiene que empezar después de que termine el primero."; continue; }
      $tramos[] = ['abre' => $a, 'cierra' => $c]; $lim = $c;
    }
    if (!$tramos && !empty($row['a2']) && !empty($row['c2'])) $errors[$name . "[$k][a2]"] = "$label: cargá primero el tramo 1.";
    $dias[] = ['dia' => $k, 'tramos' => $tramos];
  }
  return $dias;
}

/* ====================== Dibujo ====================== */
function ed_render_fields(array $fields, array $values, array $errors, string $prefix = ''): void {
  foreach ($fields as $f) ed_render_field($f, $values[$f['name']] ?? ($f['default'] ?? null), $errors, $prefix);
}
function ed_render_field(array $f, mixed $val, array $errors, string $prefix): void {
  $n = $f['name']; $name = $prefix === '' ? $n : $prefix . '[' . $n . ']'; $id = ed_id($name); $type = $f['type'];
  $err = $errors[$name] ?? null; $help = $f['help'] ?? null; $hid = $id . '-h';
  $aria = ' aria-describedby="' . $hid . ($err ? ' ' . $id . '-e' : '') . '"' . ($err ? ' aria-invalid="true"' : '');
  if ($type === 'hidden') { echo '<input type="hidden" name="' . h($name) . '" value="' . h((string)$val) . '">'; return; }
  echo '<div class="field' . ($err ? ' has-err' : '') . ($type === 'toggle' ? ' field-toggle' : '') . '">';
  if (in_array($type, ['image', 'gallery', 'video'], true)) {
    ('ed_render_' . $type)($f, $val, $errors, $name, $id);
    echo '</div>'; return;
  }
  if ($type === 'group') {
    echo '<fieldset class="group"><legend>' . h($f['label']) . '</legend>';
    if ($help) echo '<p class="hint">' . h($help) . '</p>';
    ed_render_fields($f['fields'], is_array($val) ? $val : [], $errors, $name);
    echo '</fieldset></div>'; return;
  }
  if ($type === 'toggle') {
    echo '<label class="switch"><input type="checkbox" id="' . $id . '" name="' . h($name) . '" value="1"' . ($val ? ' checked' : '') . $aria . '><span class="track" aria-hidden="true"></span><span class="switch-text"><strong>' . h($f['label']) . '</strong></span></label>';
  } elseif ($type === 'list') { ed_render_list($f, is_array($val) ? $val : [], $errors, $name, $id); }
  elseif ($type === 'schedule') { ed_render_schedule(is_array($val) ? $val : [], $errors, $name); }
  elseif ($type === 'richtext') { ed_render_richtext($f, $val, $name, $id, $aria); }
  elseif ($type === 'checks') {
    $sel = array_map('strval', is_array($val) ? $val : []);
    echo '<fieldset class="checks" id="' . $id . '"' . $aria . '><legend>' . h($f['label']) . '</legend><div class="checks-grid">';
    foreach ($f['options'] as $ov => $ol) echo '<label class="check"><input type="checkbox" name="' . h($name) . '[]" value="' . h((string)$ov) . '"' . (in_array((string)$ov, $sel, true) ? ' checked' : '') . '><span>' . h($ol) . '</span></label>';
    echo '</div></fieldset>';
  }
  else {
    echo '<label for="' . $id . '">' . h($f['label']) . (!empty($f['required']) ? '' : ' <span class="opt">(opcional)</span>') . '</label>';
    $max = (int)($f['max'] ?? 200); $v = is_scalar($val) ? (string)$val : '';
    if ($type === 'textarea') echo '<textarea id="' . $id . '" name="' . h($name) . '" rows="' . (int)($f['rows'] ?? 4) . '" maxlength="' . ($max + 40) . '" data-max="' . $max . '"' . $aria . '>' . h($v) . '</textarea>';
    elseif ($type === 'select') { echo '<select id="' . $id . '" name="' . h($name) . '"' . $aria . '>'; foreach ($f['options'] as $ov => $ol) echo '<option value="' . h((string)$ov) . '"' . ((string)$ov === $v ? ' selected' : '') . '>' . h($ol) . '</option>'; echo '</select>'; }
    else {
      $it = ['text' => 'text', 'url' => 'url', 'email' => 'email', 'number' => 'text', 'date' => 'date', 'time' => 'time'][$type];
      echo '<input id="' . $id . '" name="' . h($name) . '" type="' . $it . '"' . ($type === 'number' ? ' inputmode="decimal"' : '') . ($type === 'email' ? ' autocomplete="off" inputmode="email"' : '') . ($type === 'url' ? ' inputmode="url"' : '') . ' maxlength="' . ($max + 40) . '" data-max="' . $max . '" value="' . h($v) . '"' . (!empty($f['placeholder']) ? ' placeholder="' . h($f['placeholder']) . '"' : '') . $aria . '>';
    }
    if (in_array($type, ['text', 'textarea', 'url'], true) && $max <= 400 && empty($f['no_counter'])) echo '<span class="counter" data-counter-for="' . $id . '" aria-live="off"></span>';
  }
  if ($type === 'list') {}   // la lista ya dibuja su propia ayuda
  elseif ($help) echo '<small class="hint" id="' . $hid . '">' . h($help) . '</small>'; else echo '<span id="' . $hid . '" hidden></span>';
  if ($err) echo '<small class="err" id="' . $id . '-e" role="alert">' . h($err) . '</small>';
  echo '</div>';
}

function ed_render_list(array $f, array $items, array $errors, string $name, string $id): void {
  $min = (int)($f['min_items'] ?? 0); $max = (int)($f['max_items'] ?? 100);
  echo '<div class="listfield" data-list="' . h($name) . '" data-max="' . $max . '" data-min="' . $min . '"><div class="list-head"><strong>' . h($f['label']) . '</strong></div>';
  echo '<ol class="list-items" id="' . $id . '">';
  foreach ($items as $i => $item) ed_render_item($f, $item, $errors, $name, (string)$i);
  echo '</ol><template>'; ed_render_item($f, [], [], $name, '__i__'); echo '</template>';
  echo '<button type="button" class="btn btn-ghost sm" data-add>+ ' . h($f['add'] ?? 'Agregar') . '</button>';
  if (!empty($f['help'])) echo '<small class="hint" id="' . $id . '-h">' . h($f['help']) . '</small>';
  echo '</div>';
}
function ed_render_item(array $f, array $item, array $errors, string $name, string $i): void {
  echo '<li class="item"><div class="item-bar"><span class="item-n" aria-hidden="true"></span>'
     . '<button type="button" class="ib" data-up aria-label="Subir">↑</button><button type="button" class="ib" data-down aria-label="Bajar">↓</button>'
     . '<button type="button" class="ib ib-del" data-remove aria-label="Quitar">Quitar</button></div><div class="item-body">';
  if (!empty($f['primary'])) {
    echo '<label class="radio"><input type="radio" name="' . h($f['primary']) . '" value="' . h($i) . '"' . (!empty($item['_primary']) ? ' checked' : '') . '><span>Es la línea principal (la usan los botones «Consultar»)</span></label>';
  }
  ed_render_fields($f['fields'], $item, $errors, $name . '[' . $i . ']');
  echo '</div></li>';
}

function ed_render_schedule(array $dias, array $errors, string $name): void {
  $by = [];
  foreach ($dias as $k => $d) {
    if (isset($d['dia'])) $by[$d['dia']] = $d['tramos'] ?? [];                      // valores guardados
    elseif (is_string($k) && is_array($d)) { $t = []; foreach ([1, 2] as $n) if (($d["a$n"] ?? '') !== '' || ($d["c$n"] ?? '') !== '') $t[] = ['abre' => (string)($d["a$n"] ?? ''), 'cierra' => (string)($d["c$n"] ?? '')]; $by[$k] = $t; }   // lo que se envió (con errores)
  }
  echo '<div class="schedule" data-schedule><div class="sched-tools"><button type="button" class="btn btn-ghost sm" data-copy-weekdays>Copiar el lunes a lunes–viernes</button><button type="button" class="btn btn-ghost sm" data-clear-all>Vaciar todo</button></div>';
  foreach (P_DIAS as $k => [$label]) {
    $t = $by[$k] ?? []; $has2 = isset($t[1]);
    $e = $errors[$name . "[$k][a1]"] ?? $errors[$name . "[$k][a2]"] ?? null;
    echo '<div class="sched-row' . ($e ? ' has-err' : '') . '" data-day="' . $k . '"><div class="sched-day">' . h($label) . '<small class="sched-state" aria-live="polite"></small></div><div class="sched-times">';
    foreach ([1, 2] as $n) {
      $a = $t[$n - 1]['abre'] ?? ''; $c = $t[$n - 1]['cierra'] ?? '';
      echo '<div class="tramo' . ($n === 2 && !$has2 ? ' is-off' : '') . '" data-tramo="' . $n . '"' . ($n === 2 && !$has2 ? ' hidden' : '') . '>'
         . '<label class="sr-only" for="' . ed_id("$name-$k-a$n") . '">' . h($label) . ' tramo ' . $n . ' desde</label><input type="time" id="' . ed_id("$name-$k-a$n") . '" name="' . h($name) . '[' . $k . '][a' . $n . ']" value="' . h($a) . '">'
         . '<span aria-hidden="true">a</span>'
         . '<label class="sr-only" for="' . ed_id("$name-$k-c$n") . '">' . h($label) . ' tramo ' . $n . ' hasta</label><input type="time" id="' . ed_id("$name-$k-c$n") . '" name="' . h($name) . '[' . $k . '][c' . $n . ']" value="' . h($c) . '"></div>';
    }
    echo '<button type="button" class="btn btn-ghost sm" data-second' . ($has2 ? ' hidden' : '') . '>+ Otro tramo (tarde)</button><button type="button" class="ib" data-clear-day>Dejar cerrado</button></div>';
    if ($e) echo '<small class="err" role="alert">' . h($e) . '</small>';
    echo '</div>';
  }
  echo '</div>';
}
