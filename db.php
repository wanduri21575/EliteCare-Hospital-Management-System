<?php
ini_set('display_errors', 1);
error_reporting(E_ALL);
header("Content-Type: application/json");

$host = "localhost";
$user = "root";
$pass = ""; // <-- Put your MySQL password here if you set one in MySQL Shell!
$dbname = "elitecare_hms"; // <-- Make sure this matches your exact DB name in phpMyAdmin!

try {
    $conn = new mysqli($host, $user, $pass, $dbname);
} catch (Exception $e) {
    http_response_code(500);
    die(json_encode(["exact_error" => $e->getMessage()]));
}
?>