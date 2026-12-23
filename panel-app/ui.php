<?php
/** Plantilla del panel: menú lateral (escritorio) / menú inferior (celular), avisos e íconos. Sin estilos ni scripts en línea (CSP). */
declare(strict_types=1);
defined('G_PANEL') or exit;

function p_icon(string $name): string {
  static $d = [
    'home' => 'M3 11.5 12 4l9 7.5M5.5 10v9.5h13V10M10 19.5v-5h4v5',
    'box' => 'M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5zM3.5 7.5 12 12m0 0 8.5-4.5M12 12v9',
    'users' => 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20c0-3.3 2.9-5.5 6.5-5.5s6.5 2.2 6.5 5.5M16.5 4.3a3.5 3.5 0 0 1 0 6.6M18 14.8c2.2.6 3.5 2.3 3.5 5.2',
    'building' => 'M4 20.5h16M6 20.5V6l6-2.5V20.5M12 9h6v11.5M9 8.5h.01M9 12h.01M9 15.5h.01M15 13h.01M15 16.5h.01',
    'truck' => 'M2.5 6.5h11v10h-11zM13.5 10h4l3 3.2v3.3h-7M7 19a1.7 1.7 0 1 0 0-3.4A1.7 1.7 0 0 0 7 19zM17 19a1.7 1.7 0 1 0 0-3.4 1.7 1.7 0 0 0 0 3.4z',
    'phone' => 'M5 4h4l1.8 4.5-2.4 1.6a11 11 0 0 0 5.5 5.5l1.6-2.4L20 15v4a1.5 1.5 0 0 1-1.6 1.5C10.5 20 4 13.5 3.5 5.6A1.5 1.5 0 0 1 5 4z',
    'list' => 'M8.5 6.5H20M8.5 12H20M8.5 17.5H20M4 6.5h.01M4 12h.01M4 17.5h.01',
    'search' => 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5 20 20',
    'clock' => 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
    'user' => 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5c0-3.6 3.4-6 7.5-6s7.5 2.4 7.5 6',
    'logout' => 'M14 4.5h4.5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H14M10 8l-4 4 4 4M6 12h10',
    'shield' => 'M12 3l7 3v5.5c0 4.4-3 7.9-7 9.5-4-1.6-7-5.1-7-9.5V6zM9 12l2.2 2.2L15.5 10',
    'more' => 'M5 12h.01M12 12h.01M19 12h.01',
    'check' => 'M5 12.5l4.5 4.5L19 7.5',
    'upload' => 'M12 16V4M7 9l5-5 5 5M4.5 15v4.5h15V15',
  ];
  return '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="' . ($d[$name] ?? '') . '"/></svg>';
}

/** Secciones del menú. `ready` = ya existe; el resto se habilita en las próximas etapas. */
function p_sections(): array {
  return [
    ['inicio',    'Inicio',               'home',     true,  false],
    ['home',      'Página de inicio',     'building', true,  false],
    ['productos', 'Rubros y productos',   'box',      true,  false],
    ['nosotros',  'Nosotros',             'users',    true,  false],
    ['mayoristas','Mayoristas',           'truck',    true,  false],
    ['contacto',  'Contacto y datos',     'phone',    true,  false],
    ['lista',     'Lista de consulta',    'list',     true,  false],
    ['seo',       'SEO',                  'search',   true,  false],
    ['usuarios',  'Usuarios',             'shield',    true,  true],
    ['historial', 'Historial',            'clock',    true,  false],
  ];
}

function p_flash_html(): string {
  $o = '';
  foreach (p_flashes() as [$t, $m]) $o .= '<div class="alert alert-' . ($t === 'ok' ? 'ok' : 'err') . '" role="' . ($t === 'ok' ? 'status' : 'alert') . '">' . h($m) . '</div>';
  return $o;
}

/** Scripts extra que pide la página (se agregan al final, después de admin.js). */
function p_need_script(?string $name = null): array {
  static $s = [];
  if ($name !== null) $s[$name] = true;
  return array_keys($s);
}

function p_head(string $title): void {
  p_headers();
  echo '<!doctype html><html lang="es-AR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow,noarchive"><meta name="color-scheme" content="light">'
     . '<title>' . h($title) . ' · Panel Gastaldi</title><link rel="icon" href="/brand/favicon.png"><link rel="stylesheet" href="' . P_BASE . 'assets/admin.css?v=' . @filemtime(G_WEB . '/admin/assets/admin.css') . '"></head>';
}

/** Páginas públicas (login, recuperar): tarjeta centrada. */
function p_auth_page(string $title, callable $body): void {
  p_head($title);
  echo '<body class="auth">' . (p_is_staging() ? '<div class="staging-note" role="note">Panel de prueba: lo que cambies acá no llega a la web real.</div>' : '') . '<main class="auth-card"><img class="auth-logo" src="/brand/logo.svg" alt="Gastaldi Campo y Construcción" width="220" height="66">';
  echo p_flash_html();
  $body();
  echo '</main><script src="' . P_BASE . 'assets/admin.js?v=' . @filemtime(G_WEB . '/admin/assets/admin.js') . '" defer></script></body></html>';
}

/** Páginas internas, con menú. */
function p_app_page(string $title, string $active, callable $body, ?string $lead = null): void {
  $u = p_user();
  $sections = array_values(array_filter(p_sections(), fn($s) => !$s[4] || p_is_owner($u)));
  p_head($title);
  echo '<body class="app"><a class="skip" href="#main">Saltar al contenido</a>' . (p_is_staging() ? '<div class="staging-note" role="note">Panel de prueba: lo que cambies acá no llega a la web real.</div>' : '');
  echo '<aside class="side" aria-label="Menú del panel"><a class="side-logo" href="' . p_url() . '"><img src="/brand/logo.svg" alt="Gastaldi" width="150" height="45"></a><nav><ul>';
  foreach ($sections as [$key, $label, $ic, $ready]) {
    $cur = $key === $active ? ' aria-current="page"' : '';
    $cls = ($key === $active ? 'on' : '') . ($ready ? '' : ' soon');
    echo '<li><a class="' . trim($cls) . '" href="' . p_url($ready ? $key : 'pronto', $ready ? [] : ['s' => $key]) . '"' . $cur . ($ready ? '' : ' title="Próximamente"') . '>' . p_icon($ic) . '<span>' . h($label) . '</span>' . ($ready ? '' : '<em>Próximamente</em>') . '</a></li>';
  }
  echo '</ul></nav><div class="side-user"><a href="' . p_url('cuenta') . '" class="' . ($active === 'cuenta' ? 'on' : '') . '">' . p_icon('user') . '<span><strong>' . h($u['name'] ?: $u['email']) . '</strong><small>' . h(p_role_label($u['role'])) . '</small></span></a>'
     . '<form method="post" action="' . p_url('logout') . '">' . p_csrf_field() . '<button class="link" type="submit">' . p_icon('logout') . 'Salir</button></form></div></aside>';
  echo '<div class="main-wrap"><main id="main" class="main"><header class="page-head"><h1>' . h($title) . '</h1>' . ($lead ? '<p class="lead">' . h($lead) . '</p>' : '') . '</header>';
  echo p_flash_html();
  $body();
  echo '</main></div>';
  // Menú inferior (celular)
  $bottom = ['inicio', 'productos', 'contacto', 'historial'];
  echo '<nav class="tabbar" aria-label="Menú del panel"><ul>';
  foreach ($sections as [$key, $label, $ic, $ready]) {
    if (!in_array($key, $bottom, true)) continue;
    $short = ['productos' => 'Productos', 'contacto' => 'Contacto'][$key] ?? $label;
    echo '<li><a href="' . p_url($ready ? $key : 'pronto', $ready ? [] : ['s' => $key]) . '" class="' . ($key === $active ? 'on' : '') . '"' . ($key === $active ? ' aria-current="page"' : '') . '>' . p_icon($ic) . '<span>' . h($short) . '</span></a></li>';
  }
  echo '<li><button type="button" class="more-btn" aria-expanded="false" aria-controls="more-sheet">' . p_icon('more') . '<span>Más</span></button></li></ul></nav>';
  echo '<div id="more-sheet" class="sheet" hidden role="dialog" aria-modal="true" aria-label="Más secciones"><div class="sheet-body"><ul>';
  foreach ($sections as [$key, $label, $ic, $ready]) {
    if (in_array($key, $bottom, true)) continue;
    echo '<li><a href="' . p_url($ready ? $key : 'pronto', $ready ? [] : ['s' => $key]) . '">' . p_icon($ic) . '<span>' . h($label) . '</span>' . ($ready ? '' : '<em>Próximamente</em>') . '</a></li>';
  }
  echo '<li><a href="' . p_url('cuenta') . '">' . p_icon('user') . '<span>Mi cuenta</span></a></li></ul>'
     . '<form method="post" action="' . p_url('logout') . '">' . p_csrf_field() . '<button class="btn btn-ghost block" type="submit">Salir</button></form>'
     . '<button type="button" class="btn btn-ghost block sheet-close">Cerrar</button></div></div>';
  echo '<script src="' . P_BASE . 'assets/admin.js?v=' . @filemtime(G_WEB . '/admin/assets/admin.js') . '" defer></script>';
  foreach (p_need_script() as $js) echo '<script src="' . P_BASE . 'assets/' . $js . '.js?v=' . @filemtime(G_WEB . '/admin/assets/' . $js . '.js') . '" defer></script>';
  echo '</body></html>';
}

function p_fmt_date(int $ts): string {
  $m = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  return (int)date('j', $ts) . ' ' . $m[(int)date('n', $ts) - 1] . ' ' . date('Y', $ts) . ', ' . date('H:i', $ts);
}
