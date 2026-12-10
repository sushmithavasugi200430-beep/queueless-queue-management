<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/db.php';

require_method('GET');
$serviceId = null;
if (isset($_GET['service_id']) && $_GET['service_id'] !== '') {
    if (!is_string($_GET['service_id'])) {
        json_response([
            'success' => false,
            'message' => 'service_id must be a positive integer.',
        ], 422);
    }
    $serviceId = filter_var($_GET['service_id'], FILTER_VALIDATE_INT, [
        'options' => ['min_range' => 1],
    ]);
    if ($serviceId === false) {
        json_response([
            'success' => false,
            'message' => 'service_id must be a positive integer.',
        ], 422);
    }
}

try {
    $serviceFilter = $serviceId === null ? '' : ' AND t.service_id = :service_id';
    $parameters = $serviceId === null ? [] : ['service_id' => $serviceId];

    $currentStatement = $pdo->prepare(
        "SELECT t.*, s.service_name
         FROM queue_tokens t
         JOIN services s ON s.id = t.service_id
         WHERE t.queue_date = CURRENT_DATE()
           AND t.status = 'serving'{$serviceFilter}
         ORDER BY t.called_at ASC, t.id ASC
         LIMIT 1"
    );
    $currentStatement->execute($parameters);
    $current = $currentStatement->fetch();

    $waitingStatement = $pdo->prepare(
        "SELECT t.*, s.service_name
         FROM queue_tokens t
         JOIN services s ON s.id = t.service_id
         WHERE t.queue_date = CURRENT_DATE()
           AND t.status = 'waiting'{$serviceFilter}
         ORDER BY t.created_at ASC, t.id ASC
         LIMIT 10"
    );
    $waitingStatement->execute($parameters);
    $waiting = $waitingStatement->fetchAll();

    $countStatement = $pdo->prepare(
        "SELECT COUNT(*)
         FROM queue_tokens t
         WHERE t.queue_date = CURRENT_DATE()
           AND t.status = 'waiting'{$serviceFilter}"
    );
    $countStatement->execute($parameters);
    $waitingCount = (int) $countStatement->fetchColumn();

    $averageStatement = $pdo->prepare(
        'SELECT AVG(TIMESTAMPDIFF(SECOND, t.created_at, t.called_at)) / 60
         FROM queue_tokens t
         WHERE t.queue_date = CURRENT_DATE()
           AND t.called_at IS NOT NULL' . $serviceFilter
    );
    $averageStatement->execute($parameters);
    $averageValue = $averageStatement->fetchColumn();
    $averageWait = $averageValue === false || $averageValue === null
        ? 0.0
        : (float) $averageValue;

    $formatPublicToken = static function (array $token): array {
        return [
            'id' => (int) $token['id'],
            'token_number' => format_token_number($token),
            'visitor_name' => $token['visitor_name'],
            'service_id' => (int) $token['service_id'],
            'service' => $token['service_name'],
            'status' => $token['status'],
        ];
    };

    json_response([
        'success' => true,
        'data' => [
            'currently_serving' => $current === false ? null : $formatPublicToken($current),
            'upcoming_tokens' => array_map($formatPublicToken, $waiting),
            'waiting_visitors' => $waitingCount,
            'average_wait_minutes' => max(0, (int) ceil($averageWait)),
        ],
    ]);
} catch (PDOException $exception) {
    database_error_response($exception);
}