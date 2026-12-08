<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/db.php';

require_method(['GET', 'POST', 'PATCH']);
require_admin();

function queue_token_summary(array $token): array
{
    return [
        'id' => (int) $token['id'],
        'token_number' => format_token_number($token),
        'visitor_name' => $token['visitor_name'],
        'mobile' => $token['mobile'],
        'service_id' => (int) $token['service_id'],
        'service' => $token['service_name'],
        'status' => $token['status'],
        'queue_date' => $token['queue_date'],
        'created_at' => $token['created_at'],
        'called_at' => $token['called_at'],
    ];
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

try {
    if ($method === 'GET') {
        $currentStatement = $pdo->query(
            "SELECT t.*, s.service_name
             FROM queue_tokens t
             JOIN services s ON s.id = t.service_id
             WHERE t.queue_date = CURRENT_DATE() AND t.status = 'serving'
             ORDER BY t.called_at ASC, t.id ASC
             LIMIT 1"
        );
        $current = $currentStatement->fetch();

        $waitingStatement = $pdo->query(
            "SELECT t.*, s.service_name
             FROM queue_tokens t
             JOIN services s ON s.id = t.service_id
             WHERE t.queue_date = CURRENT_DATE() AND t.status = 'waiting'
             ORDER BY t.created_at ASC, t.id ASC"
        );
        $waiting = $waitingStatement->fetchAll();

        json_response([
            'success' => true,
            'data' => [
                'currently_serving' => $current === false ? null : queue_token_summary($current),
                'waiting_tokens' => array_map('queue_token_summary', $waiting),
                'waiting_visitors' => count($waiting),
            ],
        ]);
    }

    $input = request_data();
    $actionInput = $input['action'] ?? '';
    if (!is_string($actionInput)) {
        json_response([
            'success' => false,
            'message' => 'Action must be a string.',
        ], 422);
    }
    $action = strtolower(trim($actionInput));

    if ($method === 'POST') {
        if ($action !== 'call_next') {
            json_response([
                'success' => false,
                'message' => 'POST action must be call_next.',
            ], 422);
        }

        $pdo->beginTransaction();
        // Lock the service rows so concurrent call-next requests cannot serve two tokens.
        $pdo->query('SELECT id FROM services FOR UPDATE')->fetchAll();
        $currentStatement = $pdo->query(
            "SELECT id
             FROM queue_tokens
             WHERE queue_date = CURRENT_DATE() AND status = 'serving'
             ORDER BY called_at ASC, id ASC
             LIMIT 1
             FOR UPDATE"
        );
        if ($currentStatement->fetchColumn() !== false) {
            $pdo->rollBack();
            json_response([
                'success' => false,
                'message' => 'Complete or skip the current token before calling the next visitor.',
            ], 409);
        }

        $nextStatement = $pdo->query(
            "SELECT t.*, s.service_name
             FROM queue_tokens t
             JOIN services s ON s.id = t.service_id
             WHERE t.queue_date = CURRENT_DATE() AND t.status = 'waiting'
             ORDER BY t.created_at ASC, t.id ASC
             LIMIT 1
             FOR UPDATE"
        );
        $next = $nextStatement->fetch();
        if ($next === false) {
            $pdo->commit();
            json_response([
                'success' => false,
                'message' => 'There are no waiting tokens.',
            ], 404);
        }

        $updateToken = $pdo->prepare(
            "UPDATE queue_tokens
             SET status = 'serving', called_at = CURRENT_TIMESTAMP
             WHERE id = :id AND status = 'waiting'"
        );
        $updateToken->execute(['id' => $next['id']]);
        if ($updateToken->rowCount() !== 1) {
            $pdo->rollBack();
            json_response([
                'success' => false,
                'message' => 'The next token changed while the queue was being updated. Try again.',
            ], 409);
        }

        $counter = $pdo->prepare(
            'INSERT INTO service_counters
                (service_id, counter_date, last_token_number, current_token_id)
             VALUES
                (:service_id, :counter_date, :last_token_number, :token_id)
             ON DUPLICATE KEY UPDATE current_token_id = VALUES(current_token_id)'
        );
        $counter->execute([
            'service_id' => $next['service_id'],
            'counter_date' => $next['queue_date'],
            'last_token_number' => $next['token_number'],
            'token_id' => $next['id'],
        ]);
        $pdo->commit();

        $next['status'] = 'serving';
        $next['called_at'] = date('Y-m-d H:i:s');
        json_response([
            'success' => true,
            'message' => 'Next token is now being served.',
            'data' => queue_token_summary($next),
        ]);
    }

    if (!in_array($action, ['complete', 'skip'], true)) {
        json_response([
            'success' => false,
            'message' => 'PATCH action must be complete or skip.',
        ], 422);
    }

    $tokenId = $input['token_id'] ?? null;
    if ($tokenId !== null && $tokenId !== '') {
        $tokenId = filter_var($tokenId, FILTER_VALIDATE_INT, [
            'options' => ['min_range' => 1],
        ]);
        if ($tokenId === false) {
            json_response([
                'success' => false,
                'message' => 'token_id must be a positive integer.',
            ], 422);
        }
    }

    $pdo->beginTransaction();
    if ($tokenId === null || $tokenId === '') {
        $currentStatement = $pdo->query(
            "SELECT t.*, s.service_name
             FROM queue_tokens t
             JOIN services s ON s.id = t.service_id
             WHERE t.queue_date = CURRENT_DATE() AND t.status = 'serving'
             ORDER BY t.called_at ASC, t.id ASC
             LIMIT 1
             FOR UPDATE"
        );
    } else {
        $currentStatement = $pdo->prepare(
            "SELECT t.*, s.service_name
             FROM queue_tokens t
             JOIN services s ON s.id = t.service_id
             WHERE t.id = :id
               AND t.queue_date = CURRENT_DATE()
               AND t.status = 'serving'
             FOR UPDATE"
        );
        $currentStatement->execute(['id' => $tokenId]);
    }
    $current = $currentStatement->fetch();
    if ($current === false) {
        $pdo->rollBack();
        json_response([
            'success' => false,
            'message' => 'There is no matching token currently being served.',
        ], 404);
    }

    $newStatus = $action === 'complete' ? 'completed' : 'skipped';
    $timestampColumn = $action === 'complete' ? 'completed_at' : 'skipped_at';
    $update = $pdo->prepare(
        "UPDATE queue_tokens
         SET status = :status, {$timestampColumn} = CURRENT_TIMESTAMP
         WHERE id = :id AND status = 'serving'"
    );
    $update->execute([
        'status' => $newStatus,
        'id' => $current['id'],
    ]);
    $clearCounter = $pdo->prepare(
        'UPDATE service_counters
         SET current_token_id = NULL
         WHERE service_id = :service_id
           AND counter_date = :counter_date
           AND current_token_id = :token_id'
    );
    $clearCounter->execute([
        'service_id' => $current['service_id'],
        'counter_date' => $current['queue_date'],
        'token_id' => $current['id'],
    ]);
    $pdo->commit();

    $current['status'] = $newStatus;
    $current[$timestampColumn] = date('Y-m-d H:i:s');
    json_response([
        'success' => true,
        'message' => 'Token marked as ' . $newStatus . '.',
        'data' => queue_token_summary($current),
    ]);
} catch (PDOException $exception) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    database_error_response($exception);
}