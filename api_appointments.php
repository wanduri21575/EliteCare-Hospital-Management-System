<?php
session_start();
require 'db.php';

$role = $_SESSION['role'] ?? '';
$user_id = $_SESSION['user_id'] ?? 1;

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $data = json_decode(file_get_contents("php://input"), true) ?: [];
    $action = $data['action'] ?? 'create';

    // Doctor or Admin: Confirm an appointment
    if ($action === 'update_status') {
        if ($role !== 'Doctor' && $role !== 'Admin') {
            http_response_code(403);
            echo json_encode(["error" => "Only Doctors or Admins can confirm appointments"]);
            exit;
        }
        $id = intval($data['id'] ?? 0);
        $status = $data['status'] ?? 'Confirmed';
        $stmt = $conn->prepare("UPDATE appointments SET status = ? WHERE appointment_id = ?");
        $stmt->bind_param("si", $status, $id);
        echo json_encode(["success" => $stmt->execute()]);
        exit;
    }

    // Admin Only: Delete appointment
    if ($action === 'delete') {
        if ($role !== 'Admin') {
            http_response_code(403);
            echo json_encode(["error" => "Only Admins can delete appointments"]);
            exit;
        }
        $id = intval($data['id'] ?? 0);
        $stmt = $conn->prepare("DELETE FROM appointments WHERE appointment_id = ?");
        $stmt->bind_param("i", $id);
        echo json_encode(["success" => $stmt->execute()]);
        exit;
    }

    // Create new appointment (Patients & Admins only — Doctors do not book)
    if ($role === 'Doctor') {
        http_response_code(403);
        echo json_encode(["error" => "Doctors cannot book patient appointments"]);
        exit;
    }

    $appt_date = trim($data['apptDate'] ?? '');
    $appt_time = trim($data['apptTime'] ?? '09:00:00');
    $reason = trim($data['reason'] ?? '');

    if (empty($appt_date) || strlen($reason) < 10) {
        http_response_code(400);
        echo json_encode(["error" => "Invalid appointment data"]);
        exit;
    }

    $patient_id = ($role === 'Patient') ? $user_id : 1;
    $stmt = $conn->prepare("INSERT INTO appointments (patient_id, doctor_id, appointment_date, appointment_time, reason, status) VALUES (?, 2, ?, ?, ?, 'Pending')");
    $stmt->bind_param("isss", $patient_id, $appt_date, $appt_time, $reason);

    if ($stmt->execute()) {
        echo json_encode(["success" => true, "id" => $stmt->insert_id]);
    } else {
        http_response_code(500);
        echo json_encode(["error" => $stmt->error]);
    }
    exit;
}

$result = $conn->query("SELECT appointment_id, appointment_date AS appt_date, appointment_time AS appt_time, reason, status FROM appointments ORDER BY appointment_id DESC");
$rows = [];
while ($row = $result->fetch_assoc()) {
    $rows[] = $row;
}
echo json_encode($rows);
?>