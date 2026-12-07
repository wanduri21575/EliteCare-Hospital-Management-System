document.addEventListener('DOMContentLoaded', async () => {
  // 0. SESSION & ROLE ACCESS CONTROL
  const authRes = await fetch('auth.php?action=status');
  const auth = await authRes.json();

  if (!auth.loggedIn) {
    window.location.href = 'login.html';
    return;
  }

  const navList = document.querySelector('nav ul');
  if (navList) {
    // Show Admin Panel link ONLY for Admins
    if (auth.role === 'Admin' && !navList.querySelector('a[href="admin.html"]')) {
      const adminLi = document.createElement('li');
      adminLi.innerHTML = `<a href="admin.html">Admin Panel</a>`;
      navList.appendChild(adminLi);
    }

    // Block non-Admins from admin.html
    if (auth.role !== 'Admin' && window.location.pathname.includes('admin.html')) {
      alert('Access Denied: System Admin privileges required.');
      window.location.href = 'appointments.html';
      return;
    }

    // Block Patients from billing.html
    if (auth.role === 'Patient') {
      const billingLink = navList.querySelector('a[href="billing.html"]');
      if (billingLink) billingLink.parentElement.style.display = 'none';
      if (window.location.pathname.includes('billing.html')) {
        alert('Access Denied: Patients cannot access Billing.');
        window.location.href = 'appointments.html';
        return;
      }
    }

    // Doctors confirm appointments rather than booking them
    if (auth.role === 'Doctor' && document.getElementById('appointmentForm')) {
      const apptCard = document.getElementById('appointmentForm').parentElement;
      apptCard.style.display = 'none';
      apptCard.parentElement.style.gridTemplateColumns = '1fr';
    }

    // Doctors can generate bills, but only Admins can confirm payment ("Paid")
    if (auth.role === 'Doctor' && document.getElementById('paymentStatus')) {
      const statusSelect = document.getElementById('paymentStatus');
      statusSelect.value = 'Unpaid';
      statusSelect.disabled = true;
    }

    // Add logged-in user badge & Logout button to navbar
    const userLi = document.createElement('li');
    userLi.innerHTML = `<span style="color:#fff; font-size:0.9rem; margin-right:10px;">👤 ${auth.full_name} (${auth.role})</span>
                        <a href="#" id="logoutBtn" style="background:#d9534f; padding:4px 10px; border-radius:4px;">Logout</a>`;
    navList.appendChild(userLi);

    document.getElementById('logoutBtn').addEventListener('click', async (e) => {
      e.preventDefault();
      await fetch('auth.php?action=logout');
      window.location.href = 'login.html';
    });
  }

  function setFieldError(inputEl, errorEl, hasError) {
    if (!inputEl || !errorEl) return;
    if (hasError) {
      inputEl.classList.add('input-error');
      errorEl.style.display = 'block';
    } else {
      inputEl.classList.remove('input-error');
      errorEl.style.display = 'none';
    }
  }

  // 1. APPOINTMENTS
  const appointmentForm = document.getElementById('appointmentForm');
  const appointmentTableBody = document.getElementById('appointmentTableBody');

  async function loadAppointments() {
    if (!appointmentTableBody) return;
    const res = await fetch('api_appointments.php');
    const data = await res.json();
    appointmentTableBody.innerHTML = '';

    data.forEach(item => {
      const badgeClass = item.status === 'Confirmed' ? 'badge-confirmed' : 'badge-pending';

      let actionHtml = '—';
      if ((auth.role === 'Doctor' || auth.role === 'Admin') && item.status === 'Pending') {
        actionHtml = `<button class="btn" style="padding:3px 8px; font-size:0.8rem;" onclick="updateAppt(${item.appointment_id}, 'Confirmed')">Confirm</button>`;
      }
      if (auth.role === 'Admin') {
        const prefix = actionHtml === '—' ? '' : actionHtml + ' ';
        actionHtml = `${prefix}<button class="btn" style="background:#d9534f; padding:3px 8px; font-size:0.8rem;" onclick="deleteAppt(${item.appointment_id})">Delete</button>`;
      }

      const row = document.createElement('tr');
      row.innerHTML = `
        <td>Visit #${item.appointment_id}</td>
        <td>${item.reason}</td>
        <td>${item.appt_date}</td>
        <td>${item.appt_time || '09:00:00'}</td>
        <td><span class="badge ${badgeClass}">${item.status}</span></td>
        <td>${actionHtml}</td>
      `;
      appointmentTableBody.appendChild(row);
    });
  }

  if (appointmentTableBody) {
    loadAppointments();
  }

  if (appointmentForm) {
    appointmentForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      let isValid = true;

      const nameInput = document.getElementById('patientName');
      const emailInput = document.getElementById('patientEmail');
      const doctorInput = document.getElementById('doctor');
      const dateInput = document.getElementById('apptDate');
      const timeInput = document.getElementById('apptTime');
      const reasonInput = document.getElementById('reason');

      const nameInvalid = nameInput.value.trim().length < 3;
      setFieldError(nameInput, document.getElementById('patientNameError'), nameInvalid);
      if (nameInvalid) isValid = false;

      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      const emailInvalid = !emailRegex.test(emailInput.value.trim());
      setFieldError(emailInput, document.getElementById('patientEmailError'), emailInvalid);
      if (emailInvalid) isValid = false;

      const doctorInvalid = doctorInput.value === '';
      setFieldError(doctorInput, document.getElementById('doctorError'), doctorInvalid);
      if (doctorInvalid) isValid = false;

      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const selectedDate = dateInput.value ? new Date(dateInput.value + 'T00:00:00') : null;
      const dateInvalid = !selectedDate || selectedDate < today;
      setFieldError(dateInput, document.getElementById('apptDateError'), dateInvalid);
      if (dateInvalid) isValid = false;

      const reasonInvalid = reasonInput.value.trim().length < 10;
      setFieldError(reasonInput, document.getElementById('reasonError'), reasonInvalid);
      if (reasonInvalid) isValid = false;

      if (!isValid) return;

      const response = await fetch('api_appointments.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          apptDate: dateInput.value,
          apptTime: timeInput ? timeInput.value : '09:00',
          reason: reasonInput.value.trim()
        })
      });

      const result = await response.json();
      if (result.success) {
        document.getElementById('apptSuccess').style.display = 'block';
        appointmentForm.reset();
        loadAppointments();
      } else {
        alert('Error: ' + (result.error || 'Failed to save appointment'));
      }
    });
  }

  // 2. BILLING
  const billingForm = document.getElementById('billingForm');
  const billingTableBody = document.getElementById('billingTableBody');

  async function loadBills() {
    if (!billingTableBody) return;
    const res = await fetch('api_billing.php');
    const data = await res.json();
    billingTableBody.innerHTML = '';

    data.forEach(bill => {
      const badgeClass = bill.payment_status === 'Paid' ? 'badge-paid' : 'badge-unpaid';
      const formattedTotal = parseFloat(bill.total_amount).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      });

      let actionHtml = '—';
      if (auth.role === 'Admin') {
        const payBtn = bill.payment_status === 'Unpaid'
          ? `<button class="btn" style="padding:3px 8px; font-size:0.8rem;" onclick="markBillPaid(${bill.bill_id})">Confirm Payment</button> `
          : '';
        actionHtml = `${payBtn}<button class="btn" style="background:#d9534f; padding:3px 8px; font-size:0.8rem;" onclick="deleteBill(${bill.bill_id})">Delete</button>`;
      }

      const row = document.createElement('tr');
      row.innerHTML = `
        <td>Bill #${bill.bill_id}</td>
        <td>${formattedTotal}</td>
        <td>${bill.payment_method}</td>
        <td><span class="badge ${badgeClass}">${bill.payment_status}</span></td>
        <td>${actionHtml}</td>
      `;
      billingTableBody.appendChild(row);
    });
  }

  if (billingTableBody) {
    loadBills();
  }

  if (billingForm) {
    billingForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      let isValid = true;

      const nameInput = document.getElementById('billPatientName');
      const consultInput = document.getElementById('consultFee');
      const medInput = document.getElementById('medFee');
      const methodInput = document.getElementById('paymentMethod');
      const statusInput = document.getElementById('paymentStatus');

      const nameInvalid = nameInput.value.trim().length < 3;
      setFieldError(nameInput, document.getElementById('billNameError'), nameInvalid);
      if (nameInvalid) isValid = false;

      const consultVal = parseFloat(consultInput.value);
      const consultInvalid = isNaN(consultVal) || consultVal <= 0;
      setFieldError(consultInput, document.getElementById('consultFeeError'), consultInvalid);
      if (consultInvalid) isValid = false;

      const medVal = parseFloat(medInput.value);
      const medInvalid = isNaN(medVal) || medVal < 0;
      setFieldError(medInput, document.getElementById('medFeeError'), medInvalid);
      if (medInvalid) isValid = false;

      const methodInvalid = methodInput.value === '';
      setFieldError(methodInput, document.getElementById('paymentMethodError'), methodInvalid);
      if (methodInvalid) isValid = false;

      if (!isValid) return;

      const response = await fetch('api_billing.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          consultFee: consultVal,
          medFee: medVal,
          paymentMethod: methodInput.value,
          paymentStatus: statusInput.value
        })
      });

      const result = await response.json();
      if (result.success) {
        document.getElementById('billSuccess').style.display = 'block';
        billingForm.reset();
        if (auth.role === 'Doctor') statusInput.value = 'Unpaid';
        loadBills();
      } else {
        alert('Error: ' + (result.error || 'Failed to generate bill'));
      }
    });
  }

  // 3. ADMIN PANEL
  const addUserForm = document.getElementById('addUserForm');
  if (addUserForm) {
    async function loadAdminData() {
      const res = await fetch('api_admin.php');
      if (!res.ok) return;
      const data = await res.json();

      document.getElementById('statUsers').textContent = data.stats.users;
      document.getElementById('statAppts').textContent = data.stats.appointments;
      document.getElementById('statRev').textContent = parseFloat(data.stats.revenue).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      });

      const tbody = document.getElementById('usersTableBody');
      tbody.innerHTML = '';
      data.users.forEach(u => {
        tbody.innerHTML += `
          <tr>
            <td>${u.user_id}</td>
            <td>${u.full_name}</td>
            <td>${u.email}</td>
            <td><strong>${u.role}</strong></td>
          </tr>
        `;
      });
    }

    loadAdminData();

    addUserForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await fetch('api_admin.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: document.getElementById('newFullName').value.trim(),
          email: document.getElementById('newEmail').value.trim(),
          phone: document.getElementById('newPhone').value.trim(),
          password: document.getElementById('newPassword').value,
          role: document.getElementById('newRole').value
        })
      });

      const result = await res.json();
      if (result.success) {
        document.getElementById('userSuccess').style.display = 'block';
        addUserForm.reset();
        loadAdminData();
      } else {
        alert('Error: ' + (result.error || 'Failed to create user'));
      }
    });
  }
});

// GLOBAL ROLE-BASED ACTION HELPERS
async function updateAppt(id, status) {
  const res = await fetch('api_appointments.php', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'update_status', id, status })
  });
  const result = await res.json();
  if (result.success) location.reload();
  else alert(result.error || 'Action failed');
}

async function deleteAppt(id) {
  if (!confirm('Delete this appointment?')) return;
  const res = await fetch('api_appointments.php', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'delete', id })
  });
  const result = await res.json();
  if (result.success) location.reload();
  else alert(result.error || 'Action failed');
}

async function markBillPaid(id) {
  const res = await fetch('api_billing.php', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'mark_paid', id })
  });
  const result = await res.json();
  if (result.success) location.reload();
  else alert(result.error || 'Action failed');
}

async function deleteBill(id) {
  if (!confirm('Delete this invoice?')) return;
  const res = await fetch('api_billing.php', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'delete', id })
  });
  const result = await res.json();
  if (result.success) location.reload();
  else alert(result.error || 'Action failed');
}