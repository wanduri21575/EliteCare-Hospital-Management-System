<?php
session_start();
require 'db.php';

$action = $_GET['action'] ?? '';

// 1. SELF-REGISTRATION (Patients only)
if ($_SERVER['REQUEST_METHOD'] === 'POST' && $action === 'register') {
    $data = json_decode(file_get_contents("php://input"), true) ?: [];
    $fullName = trim($data['fullName'] ?? '');
    $email = trim($data['email'] ?? '');
    $phone = trim($data['phone'] ?? '');
    $password = $data['password'] ?? '';

    if (strlen($fullName) < 3 || !filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($password) < 6) {
        http_response_code(400);
        echo json_encode(["error" => "Please provide a valid name, email, and password (min 6 characters)."]);
        exit;
    }

    // Check if email already exists
    $check = $conn->prepare("SELECT user_id FROM users WHERE email = ?");
    $check->bind_param("s", $email);
    $check->execute();
    if ($check->get_result()->num_rows > 0) {
        http_response_code(409);
        echo json_encode(["error" => "An account with this email already exists."]);
        exit;
    }

    $hashedPassword = password_hash($password, PASSWORD_DEFAULT);
    $role = 'patient'; // Public self-registration is strictly restricted to Patients

    $stmt = $conn->prepare("INSERT INTO users (full_name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?)");
    $stmt->bind_param("sssss", $fullName, $email, $phone, $hashedPassword, $role);

    if ($stmt->execute()) {
        $_SESSION['user_id'] = $stmt->insert_id;
        $_SESSION['full_name'] = $fullName;
        $_SESSION['role'] = 'Patient';
        setcookie("remember_email", $email, time() + (86400 * 7), "/");
        setcookie("last_login", date("Y-m-d H:i:s"), time() + (86400 * 7), "/");

        echo json_encode(["success" => true, "role" => "Patient"]);
    } else {
        http_response_code(500);
        echo json_encode(["error" => "Registration failed: " . $stmt->error]);
    }
    exit;
}

// 2. LOGIN (Sets PHP Session + Cookies)
if ($_SERVER['REQUEST_METHOD'] === 'POST' && $action === 'login') {
    $data = json_decode(file_get_contents("php://input"), true);
    $email = trim($data['email'] ?? '');
    $password = $data['password'] ?? '';
    $remember = !empty($data['remember']);

    $stmt = $conn->prepare("SELECT user_id, full_name, email, password_hash, role FROM users WHERE email = ?");
    $stmt->bind_param("s", $email);
    $stmt->execute();
    $user = $stmt->get_result()->fetch_assoc();

    if ($user && (password_verify($password, $user['password_hash']) || $password === $user['password_hash'])) {
        $normalizedRole = ucfirst(strtolower($user['role']));

        $_SESSION['user_id'] = $user['user_id'];
        $_SESSION['full_name'] = $user['full_name'];
        $_SESSION['role'] = $normalizedRole;

        if ($remember) {
            setcookie("remember_email", $user['email'], time() + (86400 * 7), "/");
        } else {
            setcookie("remember_email", "", time() - 3600, "/");
        }
        setcookie("last_login", date("Y-m-d H:i:s"), time() + (86400 * 7), "/");

        echo json_encode([
            "success" => true,
            "role" => $normalizedRole,
            "full_name" => $user['full_name']
        ]);
    } else {
        http_response_code(401);
        echo json_encode(["error" => "Invalid email or password"]);
    }
    exit;
}

// 3. CHECK CURRENT SESSION & COOKIE STATUS
if ($action === 'status') {
    echo json_encode([
        "loggedIn" => isset($_SESSION['user_id']),
        "user_id" => $_SESSION['user_id'] ?? null,
        "full_name" => $_SESSION['full_name'] ?? null,
        "role" => $_SESSION['role'] ?? null,
        "remember_email" => $_COOKIE['remember_email'] ?? '',
        "last_login" => $_COOKIE['last_login'] ?? 'First visit'
    ]);
    exit;
}

// 4. LOGOUT (Destroys Session)
if ($action === 'logout') {
    session_unset();
    session_destroy();
    echo json_encode(["success" => true]);
    exit;
}
?>