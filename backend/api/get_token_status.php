<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/db.php';

require_method('GET');
$identifierInput = $_GET['token_id']
    ?? $_GET['id']
    ?? $_GET['token_number']
    ?? null;
if (!is_string($identifierInput) && !is_int($identifierInput)) {
    json_response([
        'success' => false,
        'message' => 'Provide a valid token_id or token_number.',
    ], 422);
}
$identifier = trim((string) $identifierInput);

if ($identifier === '') {
    json_response([
        'success' => false,
        'message' => 'Provide token_id or token_number.',
    ], 422);
}

try {
    $token = find_queue_token($pdo, $identifier);
    if ($token === null) {
        json_response([
            'success' => false,
            'message' => 'Token not found.',
        ], 404);
    }

    $position = null;
    $estimatedWait = null;
    if ($token['status'] === 'waiting') {
        $positionStatement = $pdo->prepare(
            "SELECT COUNT(*)
             FROM queue_tokens
             WHERE service_id = :service_id
               AND queue_date = :queue_date
               AND status = 'waiting'
               AND token_number <= :token_number"
        );
        $positionStatement->execute([
            'service_id' => $token['service_id'],
            'queue_date' => $token['queue_date'],
            'token_number' => $token['token_number'],
        ]);
        $position = (int) $positionStatement->fetchColumn();

        $averageStatement = $pdo->prepare(
            'SELECT AVG(TIMESTAMPDIFF(SECOND, created_at, called_at)) / 60
             FROM queue_tokens
             WHERE service_id = :service_id
               AND queue_date = :queue_date
               AND called_at IS NOT NULL'
        );
        $averageStatement->execute([
            'service_id' => $token['service_id'],
            'queue_date' => $token['queue_date'],
        ]);
        $average = (float) ($averageStatement->fetchColumn() ?: 5);
        $estimatedWait = max(1, (int) ceil($position * $average));
    } elseif ($token['status'] === 'serving') {
        $position = 0;
        $estimatedWait = 0;
    }

    json_response([
        'success' => true,
        'data' => [
            'id' => (int) $token['id'],
            'token_number' => format_token_number($token),
            'sequence_number' => (int) $token['token_number'],
            'visitor_name' => $token['visitor_name'],
            'service_id' => (int) $token['service_id'],
            'service' => $token['service_name'],
            'status' => $token['status'],
            'queue_position' => $position,
            'estimated_wait_minutes' => $estimatedWait,
            'queue_date' => $token['queue_date'],
            'created_at' => $token['created_at'],
            'called_at' => $token['called_at'],
            'completed_at' => $token['completed_at'],
            'skipped_at' => $token['skipped_at'],
        ],
    ]);
} catch (PDOException $exception) {
    database_error_response($exception);
}