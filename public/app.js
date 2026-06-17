document.addEventListener('DOMContentLoaded', () => {
  // --- UI Elements ---
  const body = document.body;
  const themeToggle = document.getElementById('theme-toggle');
  
  // Sections
  const authSection = document.getElementById('auth-section');
  const dashboardSection = document.getElementById('dashboard-section');
  const adminSection = document.getElementById('admin-section');
  
  // Tabs
  const tabLogin = document.getElementById('tab-login');
  const tabRegister = document.getElementById('tab-register');
  const loginFormContainer = document.getElementById('login-form-container');
  const registerFormContainer = document.getElementById('register-form-container');
  
  // Forms
  const loginForm = document.getElementById('login-form');
  const registerForm = document.getElementById('register-form');
  
  // Password components
  const passwordToggles = document.querySelectorAll('.password-toggle');
  const regPassword = document.getElementById('reg-password');
  const strengthMeter = document.getElementById('strength-meter');
  const strengthLabel = document.getElementById('strength-label');
  const ruleLength = document.getElementById('rule-length');
  const ruleUpper = document.getElementById('rule-upper');
  const ruleNumber = document.getElementById('rule-number');
  const ruleSpecial = document.getElementById('rule-special');
  
  // User profile
  const dashWelcome = document.getElementById('dash-welcome');
  const profileUsername = document.getElementById('profile-username');
  const profileEmail = document.getElementById('profile-email');
  const profileRole = document.getElementById('profile-role');
  const userAvatarInitial = document.getElementById('user-avatar-initial');
  const logoutBtn = document.getElementById('logout-btn');
  const testAuthBtn = document.getElementById('test-auth-btn');
  const testAuthResult = document.getElementById('test-auth-result');
  
  // Admin components
  const statTotalUsers = document.getElementById('stat-total-users');
  const statAdminUsers = document.getElementById('stat-admin-users');
  const userTableBody = document.getElementById('user-table-body');
  const tableLoading = document.getElementById('table-loading');
  const userTable = document.getElementById('user-table');

  // Global Session State
  let currentUser = null;

  // --- 1. Toast Notifications ---
  let toastTimeout;
  const showToast = (message, type = 'success') => {
    const toast = document.getElementById('toast');
    toast.className = `toast ${type}`;
    
    // Add icon
    const icon = type === 'success' ? '✅' : type === 'error' ? '❌' : 'ℹ️';
    toast.innerHTML = `<span aria-hidden="true">${icon}</span> <span>${message}</span>`;
    
    toast.classList.remove('hidden');
    // Force browser reflow to trigger animation
    toast.offsetHeight;
    toast.classList.add('visible');
    
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
      toast.classList.remove('visible');
      setTimeout(() => toast.classList.add('hidden'), 350);
    }, 4000);
  };

  // --- 2. Theme Toggle Logic ---
  const savedTheme = localStorage.getItem('theme') || 'dark';
  if (savedTheme === 'light') {
    body.className = 'light-mode';
    themeToggle.innerHTML = '🌙';
  } else {
    body.className = 'dark-mode';
    themeToggle.innerHTML = '☀️';
  }

  themeToggle.addEventListener('click', () => {
    if (body.classList.contains('dark-mode')) {
      body.classList.replace('dark-mode', 'light-mode');
      themeToggle.innerHTML = '🌙';
      localStorage.setItem('theme', 'light');
    } else {
      body.classList.replace('light-mode', 'dark-mode');
      themeToggle.innerHTML = '☀️';
      localStorage.setItem('theme', 'dark');
    }
  });

  // --- 3. Tabs Switching ---
  const switchTab = (activeTab) => {
    if (activeTab === 'login') {
      tabLogin.classList.add('active');
      tabLogin.setAttribute('aria-selected', 'true');
      tabRegister.classList.remove('active');
      tabRegister.setAttribute('aria-selected', 'false');
      loginFormContainer.classList.remove('hidden');
      registerFormContainer.classList.add('hidden');
    } else {
      tabRegister.classList.add('active');
      tabRegister.setAttribute('aria-selected', 'true');
      tabLogin.classList.remove('active');
      tabLogin.setAttribute('aria-selected', 'false');
      registerFormContainer.classList.remove('hidden');
      loginFormContainer.classList.add('hidden');
    }
    // Clear validation styling when switching
    loginForm.reset();
    registerForm.reset();
    resetValidationIndicators(loginForm);
    resetValidationIndicators(registerForm);
    updatePasswordStrength('');
  };

  tabLogin.addEventListener('click', () => switchTab('login'));
  tabRegister.addEventListener('click', () => switchTab('register'));

  // --- 4. Password Show/Hide Toggle ---
  passwordToggles.forEach(toggle => {
    toggle.addEventListener('click', () => {
      const targetId = toggle.getAttribute('data-target');
      const input = document.getElementById(targetId);
      const isPressed = toggle.getAttribute('aria-pressed') === 'true';

      if (input.type === 'password') {
        input.type = 'text';
        toggle.innerHTML = '🙈';
        toggle.setAttribute('aria-pressed', 'true');
        toggle.setAttribute('aria-label', 'Hide password');
      } else {
        input.type = 'password';
        toggle.innerHTML = '👁️';
        toggle.setAttribute('aria-pressed', 'false');
        toggle.setAttribute('aria-label', 'Show password');
      }
    });
  });

  // --- 5. Password Strength Meter & Real-time Rules Checklist ---
  const validateRules = (pwd) => {
    const rules = {
      length: pwd.length >= 8,
      upper: /[A-Z]/.test(pwd),
      number: /[0-9]/.test(pwd),
      special: /[\W_]/.test(pwd)
    };

    // Update list checks
    toggleRuleState(ruleLength, rules.length);
    toggleRuleState(ruleUpper, rules.upper);
    toggleRuleState(ruleNumber, rules.number);
    toggleRuleState(ruleSpecial, rules.special);

    return rules;
  };

  const toggleRuleState = (el, isValid) => {
    if (isValid) {
      el.classList.add('valid');
      el.classList.remove('invalid');
    } else {
      el.classList.remove('valid');
      // Only highlight red if user has typed something
      if (regPassword.value.length > 0) {
        el.classList.add('invalid');
      } else {
        el.classList.remove('invalid');
      }
    }
  };

  const updatePasswordStrength = (pwd) => {
    if (!pwd) {
      strengthMeter.className = 'strength-meter-bar strength-0';
      strengthLabel.textContent = 'Password Strength';
      // Reset rule items to neutral states
      [ruleLength, ruleUpper, ruleNumber, ruleSpecial].forEach(el => {
        el.classList.remove('valid', 'invalid');
      });
      return;
    }

    const rules = validateRules(pwd);
    let score = 0;
    if (pwd.length >= 8) score++;
    if (rules.upper) score++;
    if (rules.number) score++;
    if (rules.special) score++;

    strengthMeter.className = `strength-meter-bar strength-${score}`;
    
    const labels = ['Weak', 'Fair', 'Good', 'Strong', 'Excellent'];
    strengthLabel.textContent = `Strength: ${labels[score]}`;
  };

  regPassword.addEventListener('input', (e) => {
    updatePasswordStrength(e.target.value);
  });

  // --- 6. Form Validation helpers ---
  // Sync ARIA invalid status dynamically with browser :user-invalid state
  const syncAriaInvalid = (el) => {
    try {
      el.setAttribute('aria-invalid', el.matches(':user-invalid') ? 'true' : 'false');
    } catch (e) {
      // Fail silently if browser does not support or throws on :user-invalid
    }
  };

  document.querySelectorAll('input').forEach(input => {
    input.addEventListener('blur', () => syncAriaInvalid(input));
    input.addEventListener('input', () => {
      if (input.hasAttribute('aria-invalid')) syncAriaInvalid(input);
    });
  });

  const resetValidationIndicators = (formEl) => {
    formEl.querySelectorAll('input').forEach(input => {
      input.removeAttribute('aria-invalid');
      input.classList.remove('user-invalid-fallback');
    });
  };

  // --- 7. Session Management (Me) ---
  const checkSession = async () => {
    try {
      const res = await fetch('/api/auth/me');
      
      if (res.ok) {
        const data = await res.json();
        currentUser = data.user;
        renderDashboard();
      } else {
        currentUser = null;
        renderAuthPortal();
      }
    } catch (err) {
      console.error('Session verification error:', err);
      currentUser = null;
      renderAuthPortal();
    }
  };

  const renderAuthPortal = () => {
    authSection.classList.remove('hidden');
    dashboardSection.classList.add('hidden');
    adminSection.classList.add('hidden');
    currentUser = null;
  };

  const renderDashboard = () => {
    authSection.classList.add('hidden');
    dashboardSection.classList.remove('hidden');
    
    // Set user profiles details
    dashWelcome.textContent = `Welcome, ${currentUser.username}!`;
    profileUsername.textContent = currentUser.username;
    profileEmail.textContent = currentUser.email;
    profileRole.textContent = currentUser.role;
    
    // Badge role color styling
    profileRole.className = currentUser.role === 'admin' ? 'detail-val badge admin-badge' : 'detail-val badge';

    // Set avatar initial
    userAvatarInitial.textContent = currentUser.username.charAt(0).toUpperCase();

    // If Admin, also render admin panel
    if (currentUser.role === 'admin') {
      adminSection.classList.remove('hidden');
      loadAdminPanel();
    } else {
      adminSection.classList.add('hidden');
    }
    
    // Reset test auth block
    testAuthResult.classList.add('hidden');
    testAuthResult.textContent = '';
  };

  // --- 8. Authentication Actions (Sign In, Register, Logout) ---
  
  // Submit Login
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const submitBtn = document.getElementById('login-submit-btn');
    const spinner = submitBtn.querySelector('.btn-spinner');
    const btnText = submitBtn.querySelector('span:first-child');
    
    // Client-side completeness check
    const identifier = document.getElementById('login-identifier');
    const password = document.getElementById('login-password');
    
    let isFormValid = true;
    if (!identifier.value) {
      identifier.setAttribute('aria-invalid', 'true');
      isFormValid = false;
    }
    if (!password.value) {
      password.setAttribute('aria-invalid', 'true');
      isFormValid = false;
    }

    if (!isFormValid) {
      showToast('Please fill out all required fields.', 'error');
      return;
    }

    // Toggle loader
    submitBtn.disabled = true;
    spinner.classList.remove('hidden');
    btnText.classList.add('hidden');

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: identifier.value, password: password.value })
      });

      const data = await response.json();

      if (response.ok) {
        showToast('Successfully signed in. Welcome back!', 'success');
        currentUser = data.user;
        renderDashboard();
        loginForm.reset();
      } else {
        showToast(data.error || 'Login failed. Invalid username or password.', 'error');
        password.setAttribute('aria-invalid', 'true');
      }
    } catch (err) {
      console.error('Login submit error:', err);
      showToast('Connection error. Server may be offline.', 'error');
    } finally {
      submitBtn.disabled = false;
      spinner.classList.add('hidden');
      btnText.classList.remove('hidden');
    }
  });

  // Submit Register
  registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const submitBtn = document.getElementById('register-submit-btn');
    const spinner = submitBtn.querySelector('.btn-spinner');
    const btnText = submitBtn.querySelector('span:first-child');
    
    const username = document.getElementById('reg-username');
    const email = document.getElementById('reg-email');
    const password = document.getElementById('reg-password');
    
    // Check form validity states
    let isFormValid = username.checkValidity() && email.checkValidity() && password.checkValidity();
    
    if (!isFormValid) {
      username.setAttribute('aria-invalid', username.checkValidity() ? 'false' : 'true');
      email.setAttribute('aria-invalid', email.checkValidity() ? 'false' : 'true');
      password.setAttribute('aria-invalid', password.checkValidity() ? 'false' : 'true');
      
      showToast('Please correct validation errors before registering.', 'error');
      return;
    }

    // Toggle loader
    submitBtn.disabled = true;
    spinner.classList.remove('hidden');
    btnText.classList.add('hidden');

    try {
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          username: username.value, 
          email: email.value, 
          password: password.value 
        })
      });

      const data = await response.json();

      if (response.ok) {
        showToast('Registration successful! Session authorized.', 'success');
        currentUser = data.user;
        renderDashboard();
        registerForm.reset();
        updatePasswordStrength('');
      } else {
        showToast(data.error || 'Registration failed.', 'error');
      }
    } catch (err) {
      console.error('Registration submit error:', err);
      showToast('Connection error. Server may be offline.', 'error');
    } finally {
      submitBtn.disabled = false;
      spinner.classList.add('hidden');
      btnText.classList.remove('hidden');
    }
  });

  // Logout Action
  logoutBtn.addEventListener('click', async () => {
    try {
      const response = await fetch('/api/auth/logout', { method: 'POST' });
      if (response.ok) {
        showToast('Successfully logged out.', 'success');
        renderAuthPortal();
      } else {
        showToast('Failed to log out correctly.', 'error');
      }
    } catch (err) {
      console.error('Logout error:', err);
      // Client-side fallback: just show auth portal
      renderAuthPortal();
    }
  });

  // Test authorized API endpoint
  testAuthBtn.addEventListener('click', async () => {
    testAuthResult.classList.remove('hidden');
    testAuthResult.className = 'test-result-box';
    testAuthResult.textContent = 'Contacting server...';

    try {
      const res = await fetch('/api/auth/me');
      const data = await res.json();

      if (res.ok) {
        testAuthResult.classList.add('success');
        testAuthResult.textContent = `✓ Authorization Valid!\n\nPayload:\n${JSON.stringify(data.user, null, 2)}`;
      } else {
        testAuthResult.classList.add('error');
        testAuthResult.textContent = `❌ Authorization Failed:\n${data.error}`;
      }
    } catch (err) {
      testAuthResult.classList.add('error');
      testAuthResult.textContent = `❌ Connection Error:\n${err.message}`;
    }
  });

  // --- 9. Admin Panel Functions (List Users, Change Role, Delete) ---
  const loadAdminPanel = async () => {
    tableLoading.classList.remove('hidden');
    userTable.classList.add('hidden');
    userTableBody.innerHTML = '';

    try {
      const res = await fetch('/api/admin/users');
      
      if (!res.ok) {
        const errorData = await res.json();
        showToast(errorData.error || 'Failed to retrieve user directory.', 'error');
        tableLoading.classList.add('hidden');
        return;
      }

      const data = await res.json();
      const users = data.users;

      // Populate statistics
      statTotalUsers.textContent = users.length;
      
      const adminCount = users.filter(u => u.role === 'admin').length;
      statAdminUsers.textContent = adminCount;

      // Populate user table rows
      users.forEach(user => {
        const tr = document.createElement('tr');
        tr.id = `user-row-${user.id}`;
        
        // Formatted Date
        const dateFormatted = new Date(user.created_at).toLocaleDateString(undefined, {
          year: 'numeric',
          month: 'short',
          day: 'numeric'
        });

        // Check if admin is modifying their own record
        const isSelf = user.id === currentUser.id;

        tr.innerHTML = `
          <td><code>${user.id}</code></td>
          <td><strong>${user.username}</strong> ${isSelf ? '<span class="badge">You</span>' : ''}</td>
          <td>${user.email}</td>
          <td>
            <select class="role-select" data-id="${user.id}" ${isSelf ? 'disabled' : ''}>
              <option value="user" ${user.role === 'user' ? 'selected' : ''}>User</option>
              <option value="admin" ${user.role === 'admin' ? 'selected' : ''}>Admin</option>
            </select>
          </td>
          <td>${dateFormatted}</td>
          <td>
            <button class="btn-delete" data-id="${user.id}" data-username="${user.username}" ${isSelf ? 'disabled' : ''}>
              Delete
            </button>
          </td>
        `;

        userTableBody.appendChild(tr);
      });

      // Attach Event Listeners inside table
      attachTableListeners();

      tableLoading.classList.add('hidden');
      userTable.classList.remove('hidden');

    } catch (err) {
      console.error('Admin panel fetch error:', err);
      showToast('Error loading user directory.', 'error');
      tableLoading.classList.add('hidden');
    }
  };

  const attachTableListeners = () => {
    // 1. Role Change Events
    const roleSelectors = userTableBody.querySelectorAll('.role-select');
    roleSelectors.forEach(select => {
      select.addEventListener('change', async (e) => {
        const targetId = select.getAttribute('data-id');
        const newRole = select.value;
        const originalValue = newRole === 'admin' ? 'user' : 'admin';

        try {
          const res = await fetch(`/api/admin/users/${targetId}/role`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ role: newRole })
          });

          const data = await res.json();

          if (res.ok) {
            showToast(data.message || 'User role updated successfully.', 'success');
            loadAdminPanel(); // Refresh counts and rows
          } else {
            showToast(data.error || 'Failed to update role.', 'error');
            select.value = originalValue; // Rollback selector
          }
        } catch (err) {
          console.error('Role update error:', err);
          showToast('Connection error updating role.', 'error');
          select.value = originalValue;
        }
      });
    });

    // 2. Account Delete Action
    const deleteButtons = userTableBody.querySelectorAll('.btn-delete');
    deleteButtons.forEach(btn => {
      btn.addEventListener('click', async () => {
        const targetId = btn.getAttribute('data-id');
        const targetUsername = btn.getAttribute('data-username');

        const confirmText = `Are you absolutely sure you want to delete the user account "${targetUsername}"? This action is permanent and cannot be undone.`;
        
        if (confirm(confirmText)) {
          btn.disabled = true;
          
          try {
            const res = await fetch(`/api/admin/users/${targetId}`, {
              method: 'DELETE'
            });

            const data = await res.json();

            if (res.ok) {
              showToast(data.message || `Deleted account ${targetUsername}`, 'success');
              
              // Animated fade out row
              const row = document.getElementById(`user-row-${targetId}`);
              if (row) {
                row.style.transition = 'opacity 0.35s ease-out';
                row.style.opacity = '0';
                setTimeout(() => {
                  loadAdminPanel(); // Full refresh
                }, 350);
              } else {
                loadAdminPanel();
              }
            } else {
              showToast(data.error || 'Failed to delete user.', 'error');
              btn.disabled = false;
            }
          } catch (err) {
            console.error('Delete user error:', err);
            showToast('Connection error during deletion.', 'error');
            btn.disabled = false;
          }
        }
      });
    });
  };

  // --- Initial Page Load Session Check ---
  checkSession();
});
