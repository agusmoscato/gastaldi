<?php
require __DIR__ . '/_lib/mailer.php';
g_handle('contacto', [
  'nombre'   => ['label' => 'Nombre',   'min' => 2, 'max' => 100,  'type' => 'text',     'msg' => 'Ingresá tu nombre (2 a 100 caracteres).'],
  'telefono' => ['label' => 'Teléfono', 'min' => 6, 'max' => 30,   'type' => 'tel',      'msg' => 'Ingresá un teléfono válido.'],
  'email'    => ['label' => 'Email',    'min' => 5, 'max' => 120,  'type' => 'email',    'msg' => 'Ingresá un email válido.'],
  'rubro'    => ['label' => 'Rubro',    'min' => 0, 'max' => 80,   'type' => 'rubro',    'msg' => 'Elegí un rubro de la lista.'],
  'mensaje'  => ['label' => 'Mensaje',  'min' => 5, 'max' => 2000, 'type' => 'textarea', 'msg' => 'Escribí tu consulta (hasta 2000 caracteres).'],
], fn($d) => 'Nueva consulta web — ' . ($d['rubro'] !== '' ? $d['rubro'] : 'General') . ' — ' . $d['nombre'], 'Nueva consulta web');
