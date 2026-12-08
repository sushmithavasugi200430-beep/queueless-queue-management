<?php
declare(strict_types=1);

require_once __DIR__ . '/../config/db.php';

require_method(['GET', 'POST']);
start_admin_session();

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'GET') {
    $authenticated = !empty($_SESSION['admin_user_id']);
    json_response([
        'success' => true,
        'authenticated' => $authenticated,
        'admin' => $authenticated
            ? [
                'id' => (int) $_SESSION['admin_user_id'],
                'username' => (string) $_SESSION['admin_username'],
            ]
            : null,
    ]);
}

$input = request_data();
$actionInput = $input['action'] ?? 'login';
if (!is_string($actionInput)) {
    json_response([
        'success' => false,
        'message' => 'Action must be login or logout.',
    ], 422);
}
$action = strtolower(trim($actionInput));
if ($action === 'logout') {
    $_SESSION = [];
    session_destroy();
    json_response([
        'success' => true,
        'message' => 'Administrator logged out.',
    ]);
}
if ($action !== 'login') {
    json_response([
        'success' => false,
        'message' => 'Action must be login or logout.',
    ], 422);
}

$usernameInput = $input['username'] ?? null;
$passwordInput = $input['password'] ?? null;
if (!is_string($usernameInput) || !is_string($passwordInput)) {
    json_response([
        'success' => false,
        'message' => 'Username and password must be strings.',
    ], 422);
}
$username = trim($usernameInput);
$password = $passwordInput;
if ($username === '' || $password === '' || strlen($username) > 64) {
    json_response([
        'success' => false,
        'message' => 'Enter a valid username and password.',
    ], 422);
}

try {
    $statement = $pdo->prepare(
        'SELECT id, username, password_hash
         FROM admin_users
         WHERE username = :username
         LIMIT 1'
    );
    $statement->execute(['username' => $username]);
    $admin = $statement->fetch();

    if ($admin === false || !password_verify($password, $admin['password_hash'])) {
        json_response([
            'success' => false,
            'message' => 'Invalid username or password.',
        ], 401);
    }

    session_regenerate_id(true);
    $_SESSION['admin_user_id'] = (int) $admin['id'];
    $_SESSION['admin_username'] = $admin['username'];

    json_response([
        'success' => true,
        'message' => 'Login successful.',
        'admin' => [
            'id' => (int) $admin['id'],
            'username' => $admin['username'],
        ],
    ]);
} catch (PDOException $exception) {
    database_error_response($exception);
}