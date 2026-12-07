<?php
session_start();
require 'db.php';

$role = $_SESSION['role'] ?? '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $data = json_decode(file_get_contents("php://input"), true) ?: [];
    $action = $data['action'] ?? 'create';

    // Admin Only: Confirm payment (Mark Paid)
    if ($action === 'mark_paid') {
        if ($role !== 'Admin') {
            http_response_code(403);
            echo json_encode(["error" => "Only System Admins can confirm payments"]);
            exit;
        }
        $id = intval($data['id'] ?? 0);
        $stmt = $conn->prepare("UPDATE billing SET payment_status = 'Paid' WHERE bill_id = ?");
        $stmt->bind_param("i", $id);
        echo json_encode(["success" => $stmt->execute()]);
        exit;
    }

    // Admin Only: Delete invoice
    if ($action === 'delete') {
        if ($role !== 'Admin') {
            http_response_code(403);
            echo json_encode(["error" => "Only System Admins can delete invoices"]);
            exit;
        }
        $id = intval($data['id'] ?? 0);
        $stmt = $conn->prepare("DELETE FROM billing WHERE bill_id = ?");
        $stmt->bind_param("i", $id);
        echo json_encode(["success" => $stmt->execute()]);
        exit;
    }

    // Doctor or Admin: Generate a new patient bill
    if ($role !== 'Doctor' && $role !== 'Admin') {
        http_response_code(403);
        echo json_encode(["error" => "Access Denied: Only Doctors or Admins can generate bills"]);
        exit;
    }

    $consult_fee = floatval($data['consultFee'] ?? 0);
    $med_fee = floatval($data['medFee'] ?? 0);
    $total = $consult_fee + $med_fee;
    $method = trim($data['paymentMethod'] ?? 'Cash');
    // Doctors always generate bills as 'Unpaid' so Admin must confirm payment
    $status = ($role === 'Admin') ? trim($data['paymentStatus'] ?? 'Unpaid') : 'Unpaid';

    if ($consult_fee <= 0) {
        http_response_code(400);
        echo json_encode(["error" => "Consultation fee must be greater than 0"]);
        exit;
    }

    $apptRes = $conn->query("SELECT appointment_id FROM appointments WHERE appointment_id NOT IN (SELECT appointment_id FROM billing) ORDER BY appointment_id DESC LIMIT 1");
    $apptRow = $apptRes->fetch_assoc();

    if ($apptRow) {
        $appt_id = $apptRow['appointment_id'];
    } else {
        $conn->query("INSERT INTO appointments (patient_id, doctor_id, appointment_date, appointment_time, reason, status) VALUES (1, 2, CURDATE(), CURTIME(), 'Walk-in Consultation & Billing', 'Completed')");
        $appt_id = $conn->insert_id;
    }

    $stmt = $conn->prepare("INSERT INTO billing (appointment_id, patient_id, consultation_fee, medication_fee, total_amount, payment_method, payment_status) VALUES (?, 1, ?, ?, ?, ?, ?)");
    $stmt->bind_param("idddss", $appt_id, $consult_fee, $med_fee, $total, $method, $status);

    if ($stmt->execute()) {
        echo json_encode(["success" => true, "total" => $total]);
    } else {
        http_response_code(500);
        echo json_encode(["error" => $stmt->error]);
    }
    exit;
}

$result = $conn->query("SELECT bill_id, total_amount, payment_method, payment_status FROM billing ORDER BY bill_id DESC");
$rows = [];
while ($row = $result->fetch_assoc()) {
    $rows[] = $row;
}
echo json_encode($rows);
?>