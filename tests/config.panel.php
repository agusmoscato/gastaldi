<?php
// Config SOLO PARA PRUEBAS DEL PANEL. La carpeta de datos y el puerto llegan por variables de entorno (la crea tests/run.mjs).
$d = getenv('PANEL_DATA');
return [
  'mail_to' => 'ventas@egastaldi.com.ar', 'mail_from' => 'web@egastaldi.com.ar', 'from_name' => 'Web Gastaldi',
  'site_name' => 'Gastaldi Campo y Construcción', 'site_url' => 'https://egastaldi.com.ar',
  'panel_url' => 'http://127.0.0.1:' . getenv('PANEL_PORT') . '/admin/',
  'allowed_hosts' => ['egastaldi.com.ar'], 'allow_local' => true,
  'hmac_secret' => 'secreto-de-prueba-del-panel-0123456789abcdef0123456789abcdef',
  'mail_to_staging' => 'staging@gastaldi.test', 'min_seconds' => 1,
  'trust_forwarded_for' => true,   // los tests simulan IPs distintas con X-Forwarded-For
  'aviso_to' => 'avisos@moscode.test',   // «Avisar a Moscode»
  'publish_hmac_secret' => 'secreto-de-publicacion-de-prueba-0123456789abcdef',   // API firmada de la Action
  'data_dir' => $d, 'mail_transport' => 'file', 'mail_file' => $d . '/mails.log',
];
