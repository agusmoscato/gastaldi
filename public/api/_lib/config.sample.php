<?php
/**
 * CONFIGURACIÓN PRIVADA (referencia). `npm run paquetes` ya genera un config.php completo para cada destino; ver INSTALAR.md.
 * A mano: copiar como config.php y ubicar FUERA de public_html:
 *
 *   ~/domains/egastaldi.com.ar/gastaldi-private/config.php   (al lado de public_html)
 *
 * Si el hosting no permite carpetas fuera de public_html, dejarlo en
 *   public_html/api/_lib/config.php   (esa carpeta tiene .htaccess "Deny from all")
 *
 * Orden de búsqueda: variable de entorno GASTALDI_CONFIG → ../gastaldi-private/config.php
 * (hermana de public_html) → _lib/config.php.
 * NUNCA va en el JavaScript del sitio.
 */
return [
  'mail_to'     => 'ventas@egastaldi.com.ar',   // TODO: confirmar casilla de destino con el cliente
  'mail_to_staging' => '',                       // SOLO build de prueba: casilla que recibe los mails en vez de mail_to
  'mail_from'   => 'web@egastaldi.com.ar',      // Casilla DEL DOMINIO (crearla en hPanel > Correos)
  'from_name'   => 'Web Gastaldi',
  'site_name'   => 'Gastaldi Campo y Construcción',
  'site_url'    => 'https://egastaldi.com.ar',

  // Dominios desde los que se aceptan formularios (chequeo de Origin/Referer).
  'allowed_hosts' => ['egastaldi.com.ar', 'www.egastaldi.com.ar'],
  'allow_local'   => false,                      // true SOLO en desarrollo (localhost / 127.0.0.1)

  // Cadena larga y aleatoria. Generar con:  php -r "echo bin2hex(random_bytes(32));"
  'hmac_secret' => 'CAMBIAR-POR-UNA-CLAVE-ALEATORIA-DE-64-CARACTERES',

  // Panel: URL pública (los links de los mails salen de acá, nunca del encabezado Host).
  'panel_url' => 'https://egastaldi.com.ar/admin/',
  // «Avisar a Moscode»: quién recibe el resumen de cambios para publicar. Vacío = los usuarios con rol Soporte Moscode.
  'aviso_to' => '',
  // Publicación automática (Action «Publicar»): vacío = apagada. Mismo valor que el secret PANEL_HMAC_SECRET_PROD/_STG (32+ caracteres).
  'publish_hmac_secret' => '',

  'confirmation_enabled' => true,                // mail de "recibimos tu consulta" al usuario
  'whatsapp' => [                                // para el mail de confirmación
    ['etiqueta' => 'Línea 1', 'visible' => '+54 9 2325 68-8268'],
    ['etiqueta' => 'Línea 2', 'visible' => '+54 9 2325 68-9568'],
  ],

  'min_seconds'   => 3,                          // trampa de tiempo
  'rate_limit'    => ['max' => 5, 'window' => 3600],   // envíos por IP por hora
  'max_links'     => 3,
  'trust_forwarded_for' => false,                // true solo si hay un proxy/CDN de confianza delante

  // Turnstile (Cloudflare): apagado. Ver README para activarlo.
  'turnstile' => ['enabled' => false, 'secret' => ''],

  // Carpeta de logs y de contadores (fuera de public_html). Si es null: junto a este config.php o sys_get_temp_dir().
  'data_dir' => null,

  // 'mail' = función mail() de PHP. 'file' = SOLO PRUEBAS: guarda el mail en mail_file en vez de enviarlo.
  'mail_transport' => 'mail',
  'mail_file'      => null,
];
