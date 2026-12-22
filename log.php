<?php
// log.php — recibe errores y avisos del frontend y los guarda en logs/tw-store.log
// Una línea JSON por evento, con hora de Lima. Se lee por FileZilla.

date_default_timezone_set('America/Lima');

header('Content-Type: application/json');
header('X-Robots-Tag: noindex');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    exit('{"ok":false}');
}

// Solo acepta llamadas desde el mismo sitio
$host = $_SERVER['HTTP_HOST'] ?? '';
$origen = $_SERVER['HTTP_ORIGIN'] ?? ($_SERVER['HTTP_REFERER'] ?? '');
if ($origen !== '' && parse_url($origen, PHP_URL_HOST) !== parse_url('http://' . $host, PHP_URL_HOST)) {
    http_response_code(403);
    exit('{"ok":false}');
}

$raw = file_get_contents('php://input', false, null, 0, 4096);
$data = json_decode($raw, true);
if (!is_array($data) || empty($data['evento'])) {
    http_response_code(400);
    exit('{"ok":false}');
}

$dir = __DIR__ . '/logs';
$file = $dir . '/tw-store.log';
if (!is_dir($dir)) {
    @mkdir($dir, 0755, true);
}
// Bloquea el acceso web a la carpeta de logs
if (!file_exists($dir . '/.htaccess')) {
    @file_put_contents($dir . '/.htaccess', "<IfModule mod_authz_core.c>\nRequire all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\nDeny from all\n</IfModule>\n");
}

// Límite por IP: 60 eventos por hora
$ip = $_SERVER['REMOTE_ADDR'] ?? '0';
$rate = $dir . '/.rate-' . md5($ip . date('YmdH'));
$n = (int) @file_get_contents($rate);
if ($n >= 60) {
    http_response_code(429);
    exit('{"ok":false}');
}
@file_put_contents($rate, (string) ($n + 1), LOCK_EX);
if (mt_rand(1, 50) === 1) {
    foreach (glob($dir . '/.rate-*') ?: [] as $r) {
        if (filemtime($r) < time() - 7200) @unlink($r);
    }
}

// Rota el archivo al llegar a 2 MB
if (file_exists($file) && filesize($file) > 2 * 1024 * 1024) {
    @rename($file, $dir . '/tw-store-' . date('Ymd-His') . '.log');
}

$limpio = function ($v, $max = 300) {
    return mb_substr(preg_replace('/[\x00-\x1F\x7F]/u', ' ', (string) $v), 0, $max);
};

$datos = [];
if (isset($data['datos']) && is_array($data['datos'])) {
    foreach (array_slice($data['datos'], 0, 10, true) as $k => $v) {
        $datos[$limpio($k, 40)] = is_scalar($v) ? $limpio($v) : $limpio(json_encode($v));
    }
}

$linea = [
    'fecha'   => date('Y-m-d H:i:s'),
    'nivel'   => in_array($data['nivel'] ?? '', ['error', 'warn', 'info'], true) ? $data['nivel'] : 'info',
    'evento'  => $limpio($data['evento'], 60),
    'pagina'  => $limpio($data['pagina'] ?? '', 200),
    'datos'   => $datos,
    'ip'      => substr(hash('sha256', $ip), 0, 10),
    'navegador' => $limpio($_SERVER['HTTP_USER_AGENT'] ?? '', 160),
];

@file_put_contents($file, json_encode($linea, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) . "\n", FILE_APPEND | LOCK_EX);
echo '{"ok":true}';
