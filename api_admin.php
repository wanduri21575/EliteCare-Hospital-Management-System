<?php
session_start();
require 'db.php';

if (($_SESSION['role'] ?? '') !== 'Admin') {
    http_response_code(403);
    echo json_encode(["error" => "Admin privileges required"]);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $data = json_decode(file_get_contents("php://input"), true) ?: [];
    $name = trim($data['fullName'] ?? '');
    $email = trim($data['email'] ?? '');
    $phone = trim($data['phone'] ?? '');
    $password = password_hash($data['password'] ?? 'elite123', PASSWORD_DEFAULT);
    $role = $data['role'] ?? 'patient';

    $stmt = $conn->prepare("INSERT INTO users (full_name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?)");
    $stmt->bind_param("sssss", $name, $email, $phone, $password, $role);

    if ($stmt->execute()) {
        echo json_encode(["success" => true]);
    } else {
        http_response_code(400);
        echo json_encode(["error" => $stmt->error]);
    }
    exit;
}

// GET: Fetch summary stats & all users
$stats = [
    "users" => $conn->query("SELECT COUNT(*) c FROM users")->fetch_assoc()['c'],
    "appointments" => $conn->query("SELECT COUNT(*) c FROM appointments")->fetch_assoc()['c'],
    "revenue" => $conn->query("SELECT COALESCE(SUM(total_amount),0) s FROM billing WHERE payment_status='Paid'")->fetch_assoc()['s']
];

$users = [];
$res = $conn->query("SELECT user_id, full_name, email, phone, role FROM users ORDER BY user_id ASC");
while ($row = $res->fetch_assoc()) {
    $users[] = $row;
}

echo json_encode(["stats" => $stats, "users" => $users]);
?>