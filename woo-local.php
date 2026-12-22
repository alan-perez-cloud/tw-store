<?php
// woo-local.php — SOLO para probar en XAMPP. No subir al hosting.
// Pide la Store API de tw2ism.com desde PHP para evitar el bloqueo CORS en localhost.

$ip = $_SERVER['REMOTE_ADDR'] ?? '';
if (!in_array($ip, ['127.0.0.1', '::1'], true)) {
    http_response_code(403);
    exit('{"error":"solo localhost"}');
}

$path = $_GET['path'] ?? '';
// Solo rutas de lectura de productos y categorías
if (!preg_match('#^/products(/categories)?(\?[A-Za-z0-9_=&%.,+\-]*)?$#', $path)) {
    http_response_code(400);
    exit('{"error":"ruta no permitida"}');
}

$url = 'https://tw2ism.com/wp-json/wc/store/v1' . $path;
$ctx = stream_context_create(['http' => ['timeout' => 15, 'ignore_errors' => true, 'header' => "Accept: application/json\r\n"]]);
$body = @file_get_contents($url, false, $ctx);

$status = 502;
foreach ($http_response_header ?? [] as $h) {
    if (preg_match('#^HTTP/\S+\s+(\d{3})#', $h, $m)) $status = (int) $m[1];
}
http_response_code($body === false ? 502 : $status);
header('Content-Type: application/json');
echo $body === false ? '{"error":"sin conexion con tw2ism.com"}' : $body;
