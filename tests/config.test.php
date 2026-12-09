<?php
// Config SOLO PARA PRUEBAS: mail simulado en archivo, origen local permitido.
$d = __DIR__ . '/.tmp';
return [
  'mail_to' => 'ventas@egastaldi.com.ar', 'mail_from' => 'web@egastaldi.com.ar', 'from_name' => 'Web Gastaldi',
  'site_name' => 'Gastaldi Campo y Construcción', 'site_url' => 'https://egastaldi.com.ar',
  'allowed_hosts' => ['egastaldi.com.ar'], 'allow_local' => true,
  'hmac_secret' => 'secreto-de-prueba-0123456789abcdef0123456789abcdef',
  'confirmation_enabled' => true,
  'whatsapp' => [['etiqueta' => 'Línea 1', 'visible' => '+54 9 2325 68-8268'], ['etiqueta' => 'Línea 2', 'visible' => '+54 9 2325 68-9568']],
  'min_seconds' => 3, 'rate_limit' => ['max' => 5, 'window' => 3600], 'max_links' => 3,
  'turnstile' => ['enabled' => false, 'secret' => ''],
  'data_dir' => $d, 'mail_transport' => 'file', 'mail_file' => $d . '/mails.log',
];
