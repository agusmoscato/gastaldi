<?php
require __DIR__ . '/_lib/mailer.php';
g_handle('mayorista', [
  'nombre'    => ['label' => 'Nombre',               'min' => 2, 'max' => 100,  'type' => 'text',     'msg' => 'Ingresá tu nombre (2 a 100 caracteres).'],
  'empresa'   => ['label' => 'Empresa',              'min' => 2, 'max' => 120,  'type' => 'text',     'msg' => 'Ingresá el nombre de la empresa.'],
  'telefono'  => ['label' => 'Teléfono',             'min' => 6, 'max' => 30,   'type' => 'tel',      'msg' => 'Ingresá un teléfono válido.'],
  'email'     => ['label' => 'Email',                'min' => 5, 'max' => 120,  'type' => 'email',    'msg' => 'Ingresá un email válido.'],
  'localidad' => ['label' => 'Localidad de entrega', 'min' => 2, 'max' => 120,  'type' => 'text',     'msg' => 'Ingresá la localidad de entrega.'],
  'rubro'     => ['label' => 'Rubro de interés',     'min' => 1, 'max' => 80,   'type' => 'rubro',    'msg' => 'Elegí un rubro de la lista.'],
  'pedido'    => ['label' => 'Pedido',               'min' => 5, 'max' => 3000, 'type' => 'textarea', 'msg' => 'Describí el pedido (hasta 3000 caracteres).'],
], fn($d) => 'Cotización mayorista — ' . $d['empresa'], 'Cotización mayorista');
