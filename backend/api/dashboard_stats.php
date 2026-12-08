<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/db.php';

require_method('GET');
require_admin();

try {
    $statement = $pdo->query(
        "SELECT
            COUNT(*) AS total_tokens,
            COALESCE(SUM(status = 'waiting'), 0) AS waiting_visitors,
            COALESCE(SUM(status = 'completed'), 0) AS completed_tokens,
            AVG(CASE
                WHEN called_at IS NOT NULL
                THEN TIMESTAMPDIFF(SECOND, created_at, called_at) / 60
                ELSE NULL
            END) AS average_wait_minutes
         FROM queue_tokens
         WHERE queue_date = CURRENT_DATE()"
    );
    $stats = $statement->fetch();
    $averageWait = $stats['average_wait_minutes'] === null
        ? 5
        : (float) $stats['average_wait_minutes'];

    json_response([
        'success' => true,
        'data' => [
            'total_tokens' => (int) $stats['total_tokens'],
            'waiting_visitors' => (int) $stats['waiting_visitors'],
            'completed_tokens' => (int) $stats['completed_tokens'],
            'average_wait_minutes' => max(1, (int) ceil($averageWait)),
        ],
    ]);
} catch (PDOException $exception) {
    database_error_response($exception);
}