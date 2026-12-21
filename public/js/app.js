
// ===================================
// USER REGISTRATION
// ===================================

const registerForm = document.getElementById("registerForm");

if (registerForm) {
  const registerDetailsStep = document.getElementById("registerDetailsStep");
  const registerCodeStep = document.getElementById("registerCodeStep");
  const registerMessage = document.getElementById("registerMessage");
  const verificationEmailLabel = document.getElementById("verificationEmailLabel");
  const verificationCodeInput = document.getElementById("verificationCode");
  const resendCodeBtn = document.getElementById("resendCodeBtn");
  const backToRegisterBtn = document.getElementById("backToRegisterBtn");

  attachPasswordChecklist(
    document.getElementById("password"),
    document.getElementById("confirmPassword"),
    document.getElementById("passwordRequirements"),
    document.getElementById("confirmPasswordWarning"),
    document.getElementById("passwordRequirementsToggle")
  );

  let pendingRegisterEmail = "";
  let resendCountdown = null;

  function showRegisterMessage(message, success = true) {
    registerMessage.textContent = message;
    registerMessage.style.color = success ? "#234b3c" : "#c0392b";
  }

  function startResendCountdown() {
    let seconds = 60;
    resendCodeBtn.disabled = true;
    resendCodeBtn.textContent = `Resend code (${seconds}s)`;

    clearInterval(resendCountdown);
    resendCountdown = setInterval(() => {
      seconds -= 1;
      if (seconds <= 0) {
        clearInterval(resendCountdown);
        resendCodeBtn.disabled = false;
        resendCodeBtn.textContent = "Resend code";
      } else {
        resendCodeBtn.textContent = `Resend code (${seconds}s)`;
      }
    }, 1000);
  }

  async function verifyRegistrationCode() {
    const code = verificationCodeInput.value.trim();

    if (code.length !== 6) {
      showRegisterMessage("Please enter the 6-character code from your email.", false);
      return;
    }

    try {
      const response = await fetch("/api/auth/verify-register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: pendingRegisterEmail, code })
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        showRegisterMessage(data.message || "Verification failed.", false);
        return;
      }

      showRegisterMessage("Account created successfully! Welcome to CENTS.");
      window.location.href = "/dashboard";
    } catch (error) {
      showRegisterMessage("Unable to connect to the server.", false);
      console.error(error);
    }
  }

  registerForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    // Step 2: the code step is visible, so this submit verifies the code.
    if (registerCodeStep && !registerCodeStep.hidden) {
      await verifyRegistrationCode();
      return;
    }

    const name = document.getElementById("name").value.trim();
    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;
    const confirmPassword = document.getElementById("confirmPassword").value;

    const missingRequirement = firstMissingPasswordRequirement(password);

    if (missingRequirement) {
      showRegisterMessage(`Password must include ${missingRequirement}.`, false);
      document.getElementById("password").focus();
      return;
    }

    if (password !== confirmPassword) {
      showRegisterMessage("Passwords do not match.", false);
      document.getElementById("confirmPassword").focus();
      return;
    }

    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password })
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        showRegisterMessage(data.message || "Registration failed.", false);
        return;
      }

      pendingRegisterEmail = data.email || email.toLowerCase();
      verificationEmailLabel.textContent = pendingRegisterEmail;
      registerDetailsStep.hidden = true;
      registerCodeStep.hidden = false;
      verificationCodeInput.value = "";
      showRegisterMessage(data.devMode ? "SMTP is not configured yet — the code is printed in the server terminal (search for [Cents mail])." : "Verification code sent. Check your email inbox (and spam folder).");
      verificationCodeInput.focus();
      startResendCountdown();
    } catch (error) {
      showRegisterMessage("Unable to connect to the server.", false);
      console.error(error);
    }
  });

  if (resendCodeBtn) {
    resendCodeBtn.addEventListener("click", async () => {
      if (!pendingRegisterEmail || resendCodeBtn.disabled) return;

      try {
        const response = await fetch("/api/auth/resend-code", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: pendingRegisterEmail })
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          showRegisterMessage(data.message || "Could not resend the code.", false);
          return;
        }

        verificationCodeInput.value = "";
        showRegisterMessage(data.devMode ? "SMTP is not configured yet — the code is printed in the server terminal (search for [Cents mail])." : "A new verification code has been sent to your email.");
        startResendCountdown();
      } catch (error) {
        showRegisterMessage("Unable to connect to the server.", false);
        console.error(error);
      }
    });
  }

  if (backToRegisterBtn) {
    backToRegisterBtn.addEventListener("click", () => {
      clearInterval(resendCountdown);
      resendCodeBtn.disabled = false;
      resendCodeBtn.textContent = "Resend code";
      registerCodeStep.hidden = true;
      registerDetailsStep.hidden = false;
      showRegisterMessage("");
    });
  }
}


// ===================================
// USER LOGIN
// ===================================

const loginForm = document.getElementById("loginForm");

if (loginForm) {
  const loginMessage = document.getElementById("loginMessage");

  function showLoginMessage(message) {
    if (!loginMessage) return;
    loginMessage.textContent = message;
    loginMessage.style.color = "#c0392b";
  }

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value;

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password })
      });

      const data = await response.json();

      if (!response.ok) {
        showLoginMessage(data.message || "Login failed.");
        return;
      }

      window.location.href = "/dashboard";
    } catch (error) {
      showLoginMessage("Unable to connect to the server.");
      console.error(error);
    }
  });
}


// ===================================
// DASHBOARD AUTHENTICATION
// ===================================

// ===================================
// DASHBOARD AUTHENTICATION
// ===================================


function getUserInitials(name) {
  const parts = String(name || "?").trim().split(/\s+/).filter(Boolean);
  const initials = parts.slice(0, 2).map(part => part.charAt(0).toUpperCase()).join("");
  return initials || "?";
}

function renderAvatarInto(element, user) {
  if (!element) return;
  element.textContent = "";
  if (user && user.profilePic) {
    const img = document.createElement("img");
    img.src = user.profilePic;
    img.alt = "";
    element.appendChild(img);
  } else {
    element.textContent = getUserInitials(user && user.name);
  }
}

// Fill the sidebar-bottom profile block (avatar + name + email).
function renderSidebarProfile(user) {
  if (!user) return;
  const nameEl = document.getElementById("sidebarUserName");
  const emailEl = document.getElementById("sidebarUserEmail");
  const avatarEl = document.getElementById("sidebarAvatar");
  if (nameEl) nameEl.textContent = user.name || "";
  if (emailEl) emailEl.textContent = user.email || "";
  renderAvatarInto(avatarEl, user);
}

// Cents-styled confirmation modal (replaces browser confirm dialogs).
let activeConfirmFinish = null;

function customConfirm(message, confirmText = "Confirm", destructive = false) {
  return new Promise(resolve => {
    let overlay = document.getElementById("centsConfirmModal");

    if (!overlay) {
      overlay = document.createElement("div");
      overlay.id = "centsConfirmModal";
      overlay.className = "modal-overlay";
      overlay.hidden = true;
      overlay.innerHTML =
        '<div class="modal-card" role="dialog" aria-modal="true">' +
        '<h3 class="confirm-title">Please confirm</h3>' +
        '<p class="modal-warning confirm-message"></p>' +
        '<div class="modal-actions">' +
        '<button type="button" class="modal-cancel-btn confirm-cancel">Cancel</button>' +
        '<button type="button" class="confirm-btn confirm-ok"></button>' +
        "</div></div>";
      document.body.appendChild(overlay);

      document.addEventListener("keydown", event => {
        if (event.key === "Escape" && activeConfirmFinish) {
          activeConfirmFinish(false);
        }
      });
    }

    const messageEl = overlay.querySelector(".confirm-message");
    const okBtn = overlay.querySelector(".confirm-ok");
    const cancelBtn = overlay.querySelector(".confirm-cancel");

    messageEl.textContent = message;
    okBtn.textContent = confirmText;
    okBtn.classList.toggle("danger", destructive);

    const finish = value => {
      overlay.hidden = true;
      activeConfirmFinish = null;
      okBtn.onclick = null;
      cancelBtn.onclick = null;
      overlay.onclick = null;
      resolve(value);
    };

    activeConfirmFinish = finish;
    okBtn.onclick = () => finish(true);
    cancelBtn.onclick = () => finish(false);
    overlay.onclick = event => {
      if (event.target === overlay) finish(false);
    };

    overlay.hidden = false;
    cancelBtn.focus();
  });
}

// Mark in-site link clicks as forward navigation (the page's head script
// handles back/forward detection, so transitions glide the right way).
document.addEventListener("click", event => {
  const link = event.target && event.target.closest
    ? event.target.closest("a[href]")
    : null;
  if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if (link.target === "_blank") return;

  const href = link.getAttribute("href") || "";
  if (href.startsWith("/") && !href.startsWith("//")) {
    try {
      sessionStorage.setItem("centsNavDir", "forward");
    } catch (error) { /* sessionStorage unavailable */ }
  }
});


// Password policy: 8+ chars with upper, lower, digit and special character.
function passwordRequirementState(pw) {
  return {
    length: pw.length >= 8,
    upper: /[A-Z]/.test(pw),
    lower: /[a-z]/.test(pw),
    digit: /[0-9]/.test(pw),
    special: /[^A-Za-z0-9\s]/.test(pw)
  };
}

function firstMissingPasswordRequirement(pw) {
  const state = passwordRequirementState(pw);
  if (!state.length) return "at least 8 characters";
  if (!state.upper) return "at least one uppercase letter";
  if (!state.lower) return "at least one lowercase letter";
  if (!state.digit) return "at least one digit";
  if (!state.special) return "at least one special character";
  return null;
}

// Live requirements checklist: expands smoothly once typing starts, ticks
// each requirement off as it is met, and warns when confirmation differs.
function attachPasswordChecklist(passwordInput, confirmInput, container, warningEl, toggleBtn) {
  if (!passwordInput || !container) return;

  const items = {};
  container.querySelectorAll("[data-pw-req]").forEach(item => {
    items[item.dataset.pwReq] = item;
  });

  function refresh() {

    const state = passwordRequirementState(passwordInput.value);

    Object.entries(items).forEach(([key, item]) => {
      const met = Boolean(state[key]);
      item.classList.toggle("met", met);
      const icon = item.querySelector(".pw-req-icon");
      if (icon) icon.textContent = met ? "\u2713" : "\u25CB";
    });

    if (confirmInput && warningEl) {
      const confirmValue = confirmInput.value;
      if (!confirmValue || passwordInput.value === confirmValue) {
        warningEl.hidden = true;
        warningEl.textContent = "";
      } else {
        warningEl.hidden = false;
        warningEl.textContent = "Passwords do not match.";
      }
    }
  }

  passwordInput.addEventListener("input", refresh);
  passwordInput.addEventListener("focus", refresh);
  passwordInput.addEventListener("blur", refresh);
  passwordInput.addEventListener("change", refresh);
  passwordInput.addEventListener("paste", () => setTimeout(refresh, 0));

  if (confirmInput) {
    confirmInput.addEventListener("input", refresh);
    confirmInput.addEventListener("blur", refresh);
    confirmInput.addEventListener("change", refresh);
    confirmInput.addEventListener("paste", () => setTimeout(refresh, 0));
  }

  // Dropdown toggle: the box overlays content (absolute) so opening it
  // never elongates the page. Closes on outside click or Escape.
  if (toggleBtn) {
    const wrap =
      toggleBtn.closest(".password-requirements-wrap") || container.parentElement;

    const setOpen = open => {
      container.classList.toggle("open", open);
      toggleBtn.classList.toggle("open", open);
      toggleBtn.setAttribute("aria-expanded", String(open));
    };

    toggleBtn.addEventListener("click", () => {
      setOpen(!container.classList.contains("open"));
    });

    document.addEventListener("click", event => {
      if (
        container.classList.contains("open") &&
        wrap &&
        !wrap.contains(event.target)
      ) {
        setOpen(false);
      }
    });

    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && container.classList.contains("open")) {
        setOpen(false);
      }
    });
  }

  refresh();
}


const welcomeUser = document.getElementById("welcomeUser");

if (welcomeUser) {
  async function loadDashboardUser() {
    try {
      const response = await fetch("/api/auth/profile");

      if (response.status === 401) {
        window.location.href = "/";
        return;
      }

      if (!response.ok) {
        throw new Error("Unable to load user profile.");
      }

      const data = await response.json();
      const user = data.user || data;

      // Server-stored preferences win; localStorage is only a cache.
      if (user.preferences) {
        if (user.preferences.currency) {
          localStorage.setItem("centsCurrency", user.preferences.currency);
        }
        if (typeof user.preferences.greetingEnabled === "boolean") {
          localStorage.setItem(
            "centsGreeting",
            String(user.preferences.greetingEnabled)
          );
        }
      }

      renderSidebarProfile(user);

      const greetingEnabled =
        localStorage.getItem("centsGreeting") !== "false";

      welcomeUser.textContent = greetingEnabled
        ? `Welcome back, ${user.name}.`
        : "Welcome";

    } catch (error) {
      console.error("Dashboard authentication error:", error);
      window.location.href = "/";
    }
  }

  loadDashboardUser();
}

// ===================================
// USER LOGOUT
// ===================================

const logoutBtn = document.getElementById("logoutBtn");

if (logoutBtn) {
  logoutBtn.addEventListener("click", async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch (error) {
      console.error("Logout error:", error);
    }

    window.location.href = "/";
  });
}


// ===================================
// COMMON DATE AND CURRENCY HELPERS
// ===================================

function getLocalDate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function formatCurrency(amount) {
  const currency = localStorage.getItem("centsCurrency") || "INR";

  const localeMap = {
    INR: "en-IN",
    USD: "en-US",
    EUR: "de-DE",
    GBP: "en-GB"
  };

  return new Intl.NumberFormat(localeMap[currency] || "en-IN", {
    style: "currency",
    currency: currency,
    maximumFractionDigits: 2
  }).format(Number(amount) || 0);
}

function displayDate(dateValue) {
  return new Date(dateValue).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
}


// ===================================
// DAILY SPENDING
// ===================================

const expenseForm = document.getElementById("expenseForm");

if (expenseForm) {
  const expenseList = document.getElementById("expenseList");
  const expenseMessage = document.getElementById("expenseMessage");

  const totalExpenses = document.getElementById("totalExpenses");
  const todayExpenses = document.getElementById("todayExpenses");
  const monthlyExpenses = document.getElementById("monthlyExpenses");
  const transactionCount = document.getElementById("transactionCount");

  let expenses = [];

  async function loadExpenses() {
    try {
      const response = await fetch("/api/expenses");

      if (response.status === 401) {
        window.location.href = "/";
        return;
      }

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to load expenses");
      }

      expenses = data.expenses || [];

      updateExpenseSummary();
      displayExpenses();

    } catch (error) {
      console.error("Expense loading error:", error);
      expenseList.textContent = "Unable to load expenses.";
    }
  }

  function updateExpenseSummary() {
    const today = getLocalDate();
    const currentMonth = today.substring(0, 7);

    let total = 0;
    let todayTotal = 0;
    let monthTotal = 0;

    expenses.forEach(expense => {
      const amount = Number(expense.amount) || 0;
      const expenseDate = getLocalDate(new Date(expense.date));

      total += amount;

      if (expenseDate === today) todayTotal += amount;
      if (expenseDate.startsWith(currentMonth)) monthTotal += amount;
    });

    totalExpenses.textContent = formatCurrency(total);
    todayExpenses.textContent = formatCurrency(todayTotal);
    monthlyExpenses.textContent = formatCurrency(monthTotal);
    transactionCount.textContent = expenses.length;
  }

  function displayExpenses() {
    expenseList.innerHTML = "";

    if (expenses.length === 0) {
      expenseList.innerHTML =
        "<p>No expenses recorded yet. Add your first expense above.</p>";
      return;
    }

    expenses.forEach(expense => {
      const row = document.createElement("div");
      row.className = "expense-row";

      const details = document.createElement("div");
      details.className = "expense-row-details";

      const title = document.createElement("strong");
      title.textContent = expense.title;

      const info = document.createElement("span");
      info.textContent =
        `${expense.category} · ${displayDate(expense.date)} · ${expense.paymentMethod}`;

      details.append(title, info);

      const actions = document.createElement("div");
      actions.className = "expense-row-actions";

      const amount = document.createElement("strong");
      amount.textContent = `- ${formatCurrency(expense.amount)}`;

      const deleteButton = document.createElement("button");
      deleteButton.className = "expense-delete-btn";
      deleteButton.textContent = "Delete";
      deleteButton.addEventListener("click", () => deleteExpense(expense._id));

      actions.append(amount, deleteButton);
      row.append(details, actions);
      expenseList.appendChild(row);
    });
  }

  expenseForm.addEventListener("submit", async event => {
    event.preventDefault();

    const expenseData = {
      title: document.getElementById("expenseTitle").value.trim(),
      amount: Number(document.getElementById("expenseAmount").value),
      category: document.getElementById("expenseCategory").value,
      description: document.getElementById("expenseDescription").value.trim(),
      date: document.getElementById("expenseDate").value,
      paymentMethod: document.getElementById("expensePayment").value
    };

    if (
      !expenseData.title ||
      !expenseData.amount ||
      expenseData.amount <= 0 ||
      !expenseData.category ||
      !expenseData.date
    ) {
      expenseMessage.textContent = "Please enter valid expense details.";
      return;
    }

    try {
      const response = await fetch("/api/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(expenseData)
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not add expense");
      }

      expenseMessage.textContent = "Expense added successfully!";
      expenseMessage.style.color = "green";

      expenseForm.reset();
      document.getElementById("expenseDate").value = getLocalDate();

      await loadExpenses();

    } catch (error) {
      expenseMessage.textContent = error.message;
      expenseMessage.style.color = "#B76A5B";
      console.error("Add expense error:", error);
    }
  });

  async function deleteExpense(id) {
    if (!(await customConfirm("Are you sure you want to delete this expense?", "Delete", true))) return;

    try {
      const response = await fetch(`/api/expenses/${id}`, {
        method: "DELETE"
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not delete expense");
      }

      expenseMessage.textContent = "Expense deleted successfully!";
      expenseMessage.style.color = "green";
      await loadExpenses();

    } catch (error) {
      expenseMessage.textContent = error.message;
      expenseMessage.style.color = "#B76A5B";
      console.error("Delete expense error:", error);
    }
  }

  document.getElementById("expenseDate").value = getLocalDate();
  loadExpenses();
}


// ===================================
// SUBSCRIPTIONS
// ===================================

const subscriptionForm = document.getElementById("subscriptionForm");

if (subscriptionForm) {
  const subscriptionList = document.getElementById("subscriptionList");
  const subscriptionMessage = document.getElementById("subscriptionMessage");
  const subscriptionFilter = document.getElementById("subscriptionFilter");

  const monthlyCostElement = document.getElementById("monthlySubscriptionCost");
  const activeCountElement = document.getElementById("activeSubscriptionCount");
  const upcomingCountElement = document.getElementById("upcomingRenewalCount");
  const totalCountElement = document.getElementById("totalSubscriptionCount");

  let subscriptions = [];

  // Convert date values to YYYY-MM-DD without timezone shifts.
  function subscriptionDateKey(value) {
    if (!value) return "";
    return String(value).slice(0, 10);
  }

  function displaySubscriptionDate(value) {
    const key = subscriptionDateKey(value);
    const [year, month, day] = key.split("-").map(Number);
    const date = new Date(year, month - 1, day);

    return date.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric"
    });
  }

  function showSubscriptionMessage(message, type = "success") {
    subscriptionMessage.textContent = message;
    subscriptionMessage.className = type === "error"
      ? "expense-message subscription-message-error"
      : "expense-message subscription-message-success";
  }

  // LOAD SUBSCRIPTIONS
  async function loadSubscriptions() {
    try {
      const response = await fetch("/api/subscriptions");

      if (response.status === 401) {
        window.location.href = "/";
        return;
      }

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to load subscriptions");
      }

      subscriptions = data.subscriptions || [];

      updateSubscriptionSummary();
      displaySubscriptions();

    } catch (error) {
      console.error("Subscription loading error:", error);
      subscriptionList.textContent = "Unable to load subscriptions.";
    }
  }

  // UPDATE SUMMARY CARDS
  function updateSubscriptionSummary() {
    const today = getLocalDate();

    const todayDate = new Date(`${today}T00:00:00`);
    const sevenDaysLater = new Date(todayDate);
    sevenDaysLater.setDate(sevenDaysLater.getDate() + 7);

    const endDate = getLocalDate(sevenDaysLater);

    let monthlyCost = 0;
    let activeCount = 0;
    let upcomingCount = 0;

    subscriptions.forEach(subscription => {
      if (subscription.status !== "Active") return;

      activeCount++;

      const amount = Number(subscription.amount) || 0;

      if (subscription.billingCycle === "Monthly") {
        monthlyCost += amount;
      } else if (subscription.billingCycle === "Yearly") {
        monthlyCost += amount / 12;
      }

      const renewalDate = subscriptionDateKey(subscription.nextRenewalDate);

      if (renewalDate >= today && renewalDate <= endDate) {
        upcomingCount++;
      }
    });

    monthlyCostElement.textContent = formatCurrency(monthlyCost);
    activeCountElement.textContent = activeCount;
    upcomingCountElement.textContent = upcomingCount;
    totalCountElement.textContent = subscriptions.length;
  }

  // DISPLAY SUBSCRIPTIONS
  function displaySubscriptions() {
    subscriptionList.innerHTML = "";

    const selectedFilter = subscriptionFilter.value;

    const filteredSubscriptions = subscriptions.filter(subscription =>
      selectedFilter === "All" || subscription.status === selectedFilter
    );

    if (filteredSubscriptions.length === 0) {
      const emptyMessage = document.createElement("p");
      emptyMessage.className = "subscription-empty";

      emptyMessage.textContent = selectedFilter === "All"
        ? "No subscriptions recorded yet. Add your first subscription above."
        : `No ${selectedFilter.toLowerCase()} subscriptions found.`;

      subscriptionList.appendChild(emptyMessage);
      return;
    }

    filteredSubscriptions.forEach(subscription => {
      const row = document.createElement("div");
      row.className = "subscription-row";

      const details = document.createElement("div");
      details.className = "subscription-row-details";

      const name = document.createElement("strong");
      name.textContent = subscription.name;

      const provider = document.createElement("span");
      provider.textContent =
        `${subscription.provider || "No provider"} · ${subscription.category}`;

      const renewal = document.createElement("span");
      renewal.textContent =
        `Next renewal: ${displaySubscriptionDate(subscription.nextRenewalDate)}`;

      const status = document.createElement("span");
      status.className =
        `subscription-status ${String(subscription.status).toLowerCase()}`;
      status.textContent = subscription.status;

      details.append(name, provider, renewal, status);

      const actions = document.createElement("div");
      actions.className = "subscription-row-actions";

      const amount = document.createElement("strong");
      amount.className = "subscription-amount";
      amount.textContent =
        `${formatCurrency(subscription.amount)} / ${subscription.billingCycle === "Yearly" ? "year" : "month"}`;

      const editButton = document.createElement("button");
      editButton.type = "button";
      editButton.className = "subscription-action-btn";
      editButton.textContent = "Edit";
      editButton.addEventListener("click", () => editSubscription(subscription));

      const statusButton = document.createElement("button");
      statusButton.type = "button";
      statusButton.className = "subscription-action-btn";
      statusButton.textContent = subscription.status === "Active"
        ? "Pause"
        : "Activate";

      statusButton.addEventListener("click", () => {
        const newStatus = subscription.status === "Active" ? "Paused" : "Active";
        updateSubscriptionStatus(subscription, newStatus);
      });

      let renewedButton = null;

      if (subscription.status === "Active") {
        renewedButton = document.createElement("button");
        renewedButton.type = "button";
        renewedButton.className = "subscription-action-btn";
        renewedButton.textContent = "Mark Renewed";
        renewedButton.addEventListener("click", () =>
          markSubscriptionRenewed(subscription)
        );
      }

      actions.append(amount, editButton, statusButton);

      if (renewedButton) {
        actions.appendChild(renewedButton);
      }

      if (subscription.status !== "Cancelled") {
        const cancelButton = document.createElement("button");
        cancelButton.type = "button";
        cancelButton.className = "subscription-action-btn";
        cancelButton.textContent = "Cancel";
        cancelButton.addEventListener("click", () => {
          updateSubscriptionStatus(subscription, "Cancelled");
        });
        actions.appendChild(cancelButton);
      }

      const deleteButton = document.createElement("button");
      deleteButton.type = "button";
      deleteButton.className = "subscription-action-btn delete";
      deleteButton.textContent = "Delete";
      deleteButton.addEventListener("click", () => {
        deleteSubscription(subscription._id);
      });

      actions.appendChild(deleteButton);
      row.append(details, actions);
      subscriptionList.appendChild(row);
    });
  }

  // ADD SUBSCRIPTION
  subscriptionForm.addEventListener("submit", async event => {
    event.preventDefault();

    const subscriptionData = {
      name: document.getElementById("subscriptionName").value.trim(),
      provider: document.getElementById("subscriptionProvider").value.trim(),
      category: document.getElementById("subscriptionCategory").value,
      amount: Number(document.getElementById("subscriptionAmount").value),
      billingCycle: document.getElementById("billingCycle").value,
      startDate: document.getElementById("subscriptionStartDate").value,
      nextRenewalDate: document.getElementById("nextRenewalDate").value,
      status: "Active",
      reminderDays: Number(document.getElementById("reminderDays").value),
      notes: document.getElementById("subscriptionNotes").value.trim()
    };

    if (
      !subscriptionData.name ||
      !subscriptionData.category ||
      !Number.isFinite(subscriptionData.amount) ||
      subscriptionData.amount <= 0 ||
      !subscriptionData.billingCycle ||
      !subscriptionData.startDate ||
      !subscriptionData.nextRenewalDate
    ) {
      showSubscriptionMessage("Please enter valid subscription details.", "error");
      return;
    }

    if (subscriptionData.nextRenewalDate < subscriptionData.startDate) {
      showSubscriptionMessage(
        "Renewal date cannot be before the start date.",
        "error"
      );
      return;
    }

    try {
      const response = await fetch("/api/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(subscriptionData)
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not add subscription");
      }

      subscriptionForm.reset();
      showSubscriptionMessage("Subscription added successfully!");

      await loadSubscriptions();

    } catch (error) {
      showSubscriptionMessage(error.message, "error");
      console.error("Add subscription error:", error);
    }
  });

  // EDIT SUBSCRIPTION
  async function editSubscription(subscription) {
    const newName = prompt("Subscription name:", subscription.name);
    if (newName === null) return;

    const newProvider = prompt("Provider:", subscription.provider || "");
    if (newProvider === null) return;

    const categories = [
      "Entertainment", "Music", "Software", "Education",
      "Gaming", "Shopping", "Other"
    ];

    const newCategory = prompt(
      `Category (${categories.join(", ")}):`,
      subscription.category
    );

    if (newCategory === null) return;

    if (!categories.includes(newCategory)) {
      showSubscriptionMessage("Please enter a valid category.", "error");
      return;
    }

    const newAmount = prompt("Subscription amount:", subscription.amount);
    if (newAmount === null) return;

    if (!Number.isFinite(Number(newAmount)) || Number(newAmount) <= 0) {
      showSubscriptionMessage("Please enter a valid amount greater than zero.", "error");
      return;
    }

    const newBillingCycle = prompt(
      "Billing cycle (Monthly or Yearly):",
      subscription.billingCycle
    );

    if (newBillingCycle === null) return;

    if (!["Monthly", "Yearly"].includes(newBillingCycle)) {
      showSubscriptionMessage("Billing cycle must be Monthly or Yearly.", "error");
      return;
    }

    const newStartDate = prompt(
      "Start date (YYYY-MM-DD):",
      subscriptionDateKey(subscription.startDate)
    );

    if (newStartDate === null) return;

    const newRenewalDate = prompt(
      "Next renewal date (YYYY-MM-DD):",
      subscriptionDateKey(subscription.nextRenewalDate)
    );

    if (newRenewalDate === null) return;

    const validDate = value =>
      /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      !Number.isNaN(new Date(`${value}T00:00:00`).getTime());

    if (
      !validDate(newStartDate) ||
      !validDate(newRenewalDate) ||
      newRenewalDate < newStartDate
    ) {
      showSubscriptionMessage("Enter valid dates. Renewal cannot be before the start date.", "error");
      return;
    }

    const newReminderDays = prompt(
      "Reminder days before renewal (0 to 30):",
      subscription.reminderDays ?? 3
    );

    if (newReminderDays === null) return;

    if (
      !Number.isInteger(Number(newReminderDays)) ||
      Number(newReminderDays) < 0 ||
      Number(newReminderDays) > 30
    ) {
      showSubscriptionMessage("Reminder days must be a whole number from 0 to 30.", "error");
      return;
    }

    const newNotes = prompt("Notes:", subscription.notes || "");
    if (newNotes === null) return;

    const updatedData = {
      name: newName.trim(),
      provider: newProvider.trim(),
      category: newCategory,
      amount: Number(newAmount),
      billingCycle: newBillingCycle,
      startDate: newStartDate,
      nextRenewalDate: newRenewalDate,
      reminderDays: Number(newReminderDays),
      notes: newNotes.trim()
    };

    if (!updatedData.name) {
      showSubscriptionMessage("Subscription name cannot be empty.", "error");
      return;
    }

    try {
      const response = await fetch(`/api/subscriptions/${subscription._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updatedData)
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not update subscription");
      }

      showSubscriptionMessage("Subscription updated successfully!");
      await loadSubscriptions();

    } catch (error) {
      showSubscriptionMessage(error.message, "error");
      console.error("Update subscription error:", error);
    }
  }

  // UPDATE STATUS
  async function updateSubscriptionStatus(subscription, newStatus) {
    if (!(await customConfirm(`Change ${subscription.name} status to ${newStatus}?`, "Confirm"))) {
      return;
    }

    try {
      const response = await fetch(`/api/subscriptions/${subscription._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not update subscription status");
      }

      await loadSubscriptions();

    } catch (error) {
      showSubscriptionMessage(error.message, "error");
      console.error("Subscription status error:", error);
    }
  }

  // MARK RENEWED (logs an expense and rolls the renewal date forward)
  async function markSubscriptionRenewed(subscription) {
    if (!(await customConfirm(`Mark ${subscription.name} as renewed? This records a payment of ${formatCurrency(subscription.amount)}.`, "Mark Renewed"))) {
      return;
    }

    try {
      const response = await fetch(`/api/subscriptions/${subscription._id}/mark-renewed`, {
        method: "POST"
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not mark subscription as renewed");
      }

      showSubscriptionMessage("Subscription renewed and payment recorded!");
      await loadSubscriptions();

    } catch (error) {
      showSubscriptionMessage(error.message, "error");
      console.error("Subscription renewal error:", error);
    }
  }

  // DELETE SUBSCRIPTION
  async function deleteSubscription(id) {
    if (!(await customConfirm("Are you sure you want to permanently delete this subscription?", "Delete", true))) {
      return;
    }

    try {
      const response = await fetch(`/api/subscriptions/${id}`, {
        method: "DELETE"
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not delete subscription");
      }

      showSubscriptionMessage("Subscription deleted successfully!");
      await loadSubscriptions();

    } catch (error) {
      showSubscriptionMessage(error.message, "error");
      console.error("Delete subscription error:", error);
    }
  }

  // FILTER SUBSCRIPTIONS
  subscriptionFilter.addEventListener("change", displaySubscriptions);

  // INITIAL LOAD
  loadSubscriptions();
}



// ===================================
// INCOME & SAVINGS
// ===================================

// -----------------------------------
// INCOME MANAGEMENT
// -----------------------------------

const incomeForm = document.getElementById("incomeForm");

if (incomeForm) {
  const incomeList = document.getElementById("incomeList");
  const incomeMessage = document.getElementById("incomeMessage");

  const totalIncomeElement = document.getElementById("totalIncome");
  const monthlyIncomeElement = document.getElementById("monthlyIncome");
  const incomeCountElement = document.getElementById("incomeCount");
  const averageIncomeElement = document.getElementById("averageIncome");

  let incomes = [];

  function showIncomeMessage(message, type = "success") {
    incomeMessage.textContent = message;
    incomeMessage.className = type === "error"
      ? "expense-message subscription-message-error"
      : "expense-message subscription-message-success";
  }

  async function loadIncomes() {
    try {
      const response = await fetch("/api/income");

      if (response.status === 401) {
        window.location.href = "/";
        return;
      }

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to load income records");
      }

      incomes = data.incomes || [];

      updateIncomeSummary();
      displayIncomes();

    } catch (error) {
      console.error("Income loading error:", error);
      incomeList.textContent = "Unable to load income records.";
    }
  }

  function updateIncomeSummary() {
    const today = getLocalDate();
    const currentMonth = today.substring(0, 7);

    let total = 0;
    let monthly = 0;

    incomes.forEach(income => {
      const amount = Number(income.amount) || 0;
      const incomeDate = getLocalDate(new Date(income.date));

      total += amount;

      if (incomeDate.startsWith(currentMonth)) {
        monthly += amount;
      }
    });

    const count = incomes.length;
    const average = count > 0 ? total / count : 0;

    totalIncomeElement.textContent = formatCurrency(total);
    monthlyIncomeElement.textContent = formatCurrency(monthly);
    incomeCountElement.textContent = count;
    averageIncomeElement.textContent = formatCurrency(average);
  }

  function displayIncomes() {
    incomeList.innerHTML = "";

    if (incomes.length === 0) {
      incomeList.innerHTML =
        '<p class="subscription-empty">No income records yet. Add your first income above.</p>';
      return;
    }

    incomes.forEach(income => {
      const row = document.createElement("div");
      row.className = "income-row";

      const details = document.createElement("div");
      details.className = "income-row-details";

      const title = document.createElement("strong");
      title.textContent = income.title;

      const info = document.createElement("span");
      info.textContent =
        `${income.source} · ${displayDate(income.date)}`;

      details.append(title, info);

      if (income.description) {
        const description = document.createElement("span");
        description.textContent = income.description;
        details.appendChild(description);
      }

      const actions = document.createElement("div");
      actions.className = "income-row-actions";

      const amount = document.createElement("strong");
      amount.className = "income-amount";
      amount.textContent = `+ ${formatCurrency(income.amount)}`;

      const editButton = document.createElement("button");
      editButton.type = "button";
      editButton.className = "income-action-btn";
      editButton.textContent = "Edit";
      editButton.addEventListener("click", () => editIncome(income));

      const deleteButton = document.createElement("button");
      deleteButton.type = "button";
      deleteButton.className = "income-action-btn delete";
      deleteButton.textContent = "Delete";
      deleteButton.addEventListener("click", () => deleteIncome(income._id));

      actions.append(amount, editButton, deleteButton);
      row.append(details, actions);

      incomeList.appendChild(row);
    });
  }

  incomeForm.addEventListener("submit", async event => {
    event.preventDefault();

    const incomeData = {
      title: document.getElementById("incomeTitle").value.trim(),
      source: document.getElementById("incomeSource").value,
      amount: Number(document.getElementById("incomeAmount").value),
      date: document.getElementById("incomeDate").value,
      description: document.getElementById("incomeDescription").value.trim()
    };

    if (
      !incomeData.title ||
      !incomeData.source ||
      !Number.isFinite(incomeData.amount) ||
      incomeData.amount <= 0 ||
      !incomeData.date
    ) {
      showIncomeMessage("Please enter valid income details.", "error");
      return;
    }

    try {
      const response = await fetch("/api/income", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(incomeData)
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not add income");
      }

      incomeForm.reset();
      document.getElementById("incomeDate").value = getLocalDate();

      showIncomeMessage("Income added successfully!");

      await loadIncomes();

    } catch (error) {
      showIncomeMessage(error.message, "error");
      console.error("Add income error:", error);
    }
  });

  async function editIncome(income) {
    const newTitle = prompt("Income title:", income.title);
    if (newTitle === null) return;

    const sources = [
      "Salary",
      "Freelance",
      "Business",
      "Allowance",
      "Investment",
      "Other"
    ];

    const newSource = prompt(
      `Income source (${sources.join(", ")}):`,
      income.source
    );

    if (newSource === null) return;

    if (!sources.includes(newSource)) {
      showIncomeMessage("Please enter a valid income source.", "error");
      return;
    }

    const newAmount = prompt("Income amount:", income.amount);
    if (newAmount === null) return;

    if (!Number.isFinite(Number(newAmount)) || Number(newAmount) <= 0) {
      showIncomeMessage("Enter a valid amount greater than zero.", "error");
      return;
    }

    const newDate = prompt(
      "Income date (YYYY-MM-DD):",
      String(income.date).slice(0, 10)
    );

    if (newDate === null) return;

    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(newDate) ||
      Number.isNaN(new Date(`${newDate}T00:00:00`).getTime())
    ) {
      showIncomeMessage("Please enter a valid date in YYYY-MM-DD format.", "error");
      return;
    }

    const newDescription = prompt(
      "Description:",
      income.description || ""
    );

    if (newDescription === null) return;

    if (!newTitle.trim()) {
      showIncomeMessage("Income title cannot be empty.", "error");
      return;
    }

    const updatedData = {
      title: newTitle.trim(),
      source: newSource,
      amount: Number(newAmount),
      date: newDate,
      description: newDescription.trim()
    };

    try {
      const response = await fetch(`/api/income/${income._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updatedData)
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not update income");
      }

      showIncomeMessage("Income updated successfully!");
      await loadIncomes();

    } catch (error) {
      showIncomeMessage(error.message, "error");
      console.error("Update income error:", error);
    }
  }

  async function deleteIncome(id) {
    if (!(await customConfirm("Are you sure you want to delete this income record?", "Delete", true))) {
      return;
    }

    try {
      const response = await fetch(`/api/income/${id}`, {
        method: "DELETE"
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not delete income");
      }

      showIncomeMessage("Income deleted successfully!");
      await loadIncomes();

    } catch (error) {
      showIncomeMessage(error.message, "error");
      console.error("Delete income error:", error);
    }
  }

  document.getElementById("incomeDate").value = getLocalDate();

  loadIncomes();
}


// -----------------------------------
// SAVINGS GOAL MANAGEMENT
// -----------------------------------

const savingsForm = document.getElementById("savingsForm");

if (savingsForm) {
  const savingsList = document.getElementById("savingsList");
  const savingsMessage = document.getElementById("savingsMessage");
  const savingsFilter = document.getElementById("savingsFilter");

  const totalSavedElement = document.getElementById("totalSaved");
  const totalTargetElement = document.getElementById("totalSavingsTarget");
  const activeGoalsElement = document.getElementById("activeSavingsGoals");
  const completedGoalsElement = document.getElementById("completedSavingsGoals");

  let savingsGoals = [];

  function showSavingsMessage(message, type = "success") {
    savingsMessage.textContent = message;
    savingsMessage.className = type === "error"
      ? "expense-message subscription-message-error"
      : "expense-message subscription-message-success";
  }

  async function loadSavingsGoals() {
    try {
      const response = await fetch("/api/savings");

      if (response.status === 401) {
        window.location.href = "/";
        return;
      }

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to load savings goals");
      }

      savingsGoals = data.goals || [];

      updateSavingsSummary();
      displaySavingsGoals();

    } catch (error) {
      console.error("Savings loading error:", error);
      savingsList.textContent = "Unable to load savings goals.";
    }
  }

  function updateSavingsSummary() {
    const totalSaved = savingsGoals.reduce(
      (sum, goal) => sum + (Number(goal.currentAmount) || 0),
      0
    );

    const totalTarget = savingsGoals.reduce(
      (sum, goal) => sum + (Number(goal.targetAmount) || 0),
      0
    );

    const activeCount = savingsGoals.filter(
      goal => goal.status === "Active"
    ).length;

    const completedCount = savingsGoals.filter(
      goal => goal.status === "Completed"
    ).length;

    totalSavedElement.textContent = formatCurrency(totalSaved);
    totalTargetElement.textContent = formatCurrency(totalTarget);
    activeGoalsElement.textContent = activeCount;
    completedGoalsElement.textContent = completedCount;
  }

  function displaySavingsGoals() {
    savingsList.innerHTML = "";

    const selectedFilter = savingsFilter.value;

    const filteredGoals = savingsGoals.filter(goal =>
      selectedFilter === "All" || goal.status === selectedFilter
    );

    if (filteredGoals.length === 0) {
      const emptyMessage = document.createElement("p");
      emptyMessage.className = "savings-empty";

      emptyMessage.textContent = selectedFilter === "All"
        ? "No savings goals yet. Create your first goal above."
        : `No ${selectedFilter.toLowerCase()} savings goals found.`;

      savingsList.appendChild(emptyMessage);
      return;
    }

    filteredGoals.forEach(goal => {
      const row = document.createElement("div");
      row.className = "savings-goal-row";

      const top = document.createElement("div");
      top.className = "savings-goal-top";

      const details = document.createElement("div");
      details.className = "savings-goal-details";

      const title = document.createElement("strong");
      title.textContent = goal.title;

      const category = document.createElement("span");
      category.textContent = goal.category;

      const targetDate = document.createElement("span");
      targetDate.textContent =
        `Target date: ${displayDate(goal.targetDate)}`;

      const status = document.createElement("span");
      status.className =
        `savings-status ${String(goal.status).toLowerCase()}`;
      status.textContent = goal.status;

      details.append(title, category, targetDate, status);

      const percentage = Math.min(
        100,
        Math.max(0, Number(goal.progress) || 0)
      );

      const progressTrack = document.createElement("div");
      progressTrack.className = "savings-progress-track";

      const progressFill = document.createElement("div");
      progressFill.className = "savings-progress-fill";
      progressFill.style.width = `${percentage}%`;

      progressTrack.appendChild(progressFill);

      const progressInfo = document.createElement("div");
      progressInfo.className = "savings-progress-info";

      const savedText = document.createElement("span");
      savedText.textContent =
        `${formatCurrency(goal.currentAmount)} saved`;

      const targetText = document.createElement("span");
      targetText.textContent =
        `${formatCurrency(goal.targetAmount)} target`;

      const percentageText = document.createElement("strong");
      percentageText.textContent = `${percentage.toFixed(1)}%`;

      progressInfo.append(savedText, targetText, percentageText);

      top.appendChild(details);

      const actions = document.createElement("div");
      actions.className = "savings-goal-actions";

      if (goal.status !== "Completed") {
        const contributeButton = document.createElement("button");
        contributeButton.type = "button";
        contributeButton.className = "income-action-btn";
        contributeButton.textContent = "Add Contribution";
        contributeButton.addEventListener(
          "click",
          () => contributeToGoal(goal)
        );

        actions.appendChild(contributeButton);
      }

      const editButton = document.createElement("button");
      editButton.type = "button";
      editButton.className = "income-action-btn";
      editButton.textContent = "Edit";
      editButton.addEventListener("click", () => editSavingsGoal(goal));

      const deleteButton = document.createElement("button");
      deleteButton.type = "button";
      deleteButton.className = "income-action-btn delete";
      deleteButton.textContent = "Delete";
      deleteButton.addEventListener(
        "click",
        () => deleteSavingsGoal(goal._id)
      );

      actions.append(editButton, deleteButton);

      row.append(top, progressTrack, progressInfo, actions);
      savingsList.appendChild(row);
    });
  }

  // CREATE SAVINGS GOAL

  savingsForm.addEventListener("submit", async event => {
    event.preventDefault();

    const savingsData = {
      title: document.getElementById("savingsTitle").value.trim(),
      category: document.getElementById("savingsCategory").value,
      targetAmount: Number(document.getElementById("savingsTarget").value),
      currentAmount: Number(document.getElementById("savingsCurrent").value || 0),
      targetDate: document.getElementById("savingsTargetDate").value,
      notes: document.getElementById("savingsNotes").value.trim()
    };

    if (
      !savingsData.title ||
      !savingsData.category ||
      !Number.isFinite(savingsData.targetAmount) ||
      savingsData.targetAmount <= 0 ||
      !Number.isFinite(savingsData.currentAmount) ||
      savingsData.currentAmount < 0 ||
      savingsData.currentAmount > savingsData.targetAmount ||
      !savingsData.targetDate
    ) {
      showSavingsMessage(
        "Enter valid goal details. Current savings cannot exceed the target.",
        "error"
      );
      return;
    }

    try {
      const response = await fetch("/api/savings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(savingsData)
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not create savings goal");
      }

      savingsForm.reset();

      showSavingsMessage("Savings goal created successfully!");

      await loadSavingsGoals();

    } catch (error) {
      showSavingsMessage(error.message, "error");
      console.error("Create savings goal error:", error);
    }
  });

  // ADD CONTRIBUTION

  async function contributeToGoal(goal) {
    const remaining = Math.max(
      0,
      Number(goal.targetAmount) - Number(goal.currentAmount)
    );

    const amount = prompt(
      `Enter contribution amount. Remaining target: ${formatCurrency(remaining)}`,
      ""
    );

    if (amount === null) return;

    const contribution = Number(amount);

    if (
      !Number.isFinite(contribution) ||
      contribution <= 0 ||
      contribution > remaining
    ) {
      showSavingsMessage("Enter a valid contribution within the remaining target amount.", "error");
      return;
    }

    try {
      const response = await fetch(
        `/api/savings/${goal._id}/contribute`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ amount: contribution })
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not add contribution");
      }

      showSavingsMessage("Contribution added successfully!");
      await loadSavingsGoals();

    } catch (error) {
      showSavingsMessage(error.message, "error");
      console.error("Savings contribution error:", error);
    }
  }

  // EDIT SAVINGS GOAL

  async function editSavingsGoal(goal) {
    const newTitle = prompt("Goal title:", goal.title);
    if (newTitle === null) return;

    const categories = [
      "Emergency Fund",
      "Education",
      "Travel",
      "Gadget",
      "Vehicle",
      "Home",
      "Other"
    ];

    const newCategory = prompt(
      `Category (${categories.join(", ")}):`,
      goal.category
    );

    if (newCategory === null) return;

    if (!categories.includes(newCategory)) {
      showSavingsMessage("Please enter a valid savings category.", "error");
      return;
    }

    const newTarget = prompt("Target amount:", goal.targetAmount);
    if (newTarget === null) return;

    if (
      !Number.isFinite(Number(newTarget)) ||
      Number(newTarget) <= 0 ||
      Number(newTarget) < Number(goal.currentAmount)
    ) {
      showSavingsMessage("Target must be greater than or equal to the current savings.", "error");
      return;
    }

    const newDate = prompt(
      "Target date (YYYY-MM-DD):",
      String(goal.targetDate).slice(0, 10)
    );

    if (newDate === null) return;

    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(newDate) ||
      Number.isNaN(new Date(`${newDate}T00:00:00`).getTime())
    ) {
      showSavingsMessage("Please enter a valid date in YYYY-MM-DD format.", "error");
      return;
    }

    const newNotes = prompt("Notes:", goal.notes || "");
    if (newNotes === null) return;

    if (!newTitle.trim()) {
      showSavingsMessage("Goal title cannot be empty.", "error");
      return;
    }

    const updatedData = {
      title: newTitle.trim(),
      category: newCategory,
      targetAmount: Number(newTarget),
      targetDate: newDate,
      notes: newNotes.trim()
    };

    try {
      const response = await fetch(`/api/savings/${goal._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updatedData)
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not update savings goal");
      }

      showSavingsMessage("Savings goal updated successfully!");
      await loadSavingsGoals();

    } catch (error) {
      showSavingsMessage(error.message, "error");
      console.error("Update savings goal error:", error);
    }
  }

  // DELETE SAVINGS GOAL

  async function deleteSavingsGoal(id) {
    if (!(await customConfirm("Are you sure you want to delete this savings goal?", "Delete", true))) {
      return;
    }

    try {
      const response = await fetch(`/api/savings/${id}`, {
        method: "DELETE"
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not delete savings goal");
      }

      showSavingsMessage("Savings goal deleted successfully!");
      await loadSavingsGoals();

    } catch (error) {
      showSavingsMessage(error.message, "error");
      console.error("Delete savings goal error:", error);
    }
  }

  // FILTER SAVINGS GOALS

  savingsFilter.addEventListener("change", displaySavingsGoals);

  // INITIAL LOAD

  loadSavingsGoals();
}


// ===================================
// BILLS & PAYMENTS
// ===================================

const billForm = document.getElementById("billForm");

if (billForm) {
  const billList = document.getElementById("billList");
  const billMessage = document.getElementById("billMessage");
  const billFilter = document.getElementById("billFilter");

  const totalBillsElement = document.getElementById("totalBills");
  const pendingBillsElement = document.getElementById("pendingBills");
  const overdueBillsElement = document.getElementById("overdueBills");
  const paidBillsElement = document.getElementById("paidBills");

  let bills = [];

  function billDateKey(value) {
    return value ? String(value).slice(0, 10) : "";
  }

  function displayBillDate(value) {
    const key = billDateKey(value);
    const [year, month, day] = key.split("-").map(Number);
    const date = new Date(year, month - 1, day);

    return date.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric"
    });
  }

  function getBillStatus(bill) {
    if (bill.status === "Paid") return "Paid";

    // Prefer the status calculated by the backend.
    if (bill.displayStatus) return bill.displayStatus;

    return billDateKey(bill.dueDate) < getLocalDate()
      ? "Overdue"
      : "Unpaid";
  }

  function showBillMessage(message, type = "success") {
    billMessage.textContent = message;
    billMessage.className = type === "error"
      ? "expense-message subscription-message-error"
      : "expense-message subscription-message-success";
  }

  // LOAD BILLS

  async function loadBills() {
    try {
      const response = await fetch("/api/bills");

      if (response.status === 401) {
        window.location.href = "/";
        return;
      }

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to load bills");
      }

      bills = data.bills || [];

      updateBillSummary();
      displayBills();

    } catch (error) {
      console.error("Bill loading error:", error);
      billList.textContent = "Unable to load bills.";
    }
  }

  // UPDATE SUMMARY

  function updateBillSummary() {
    let total = 0;
    let pending = 0;
    let paid = 0;
    let overdueCount = 0;

    bills.forEach(bill => {
      const amount = Number(bill.amount) || 0;
      const status = getBillStatus(bill);

      total += amount;

      if (status === "Paid") {
        paid += amount;
      } else {
        pending += amount;
      }

      if (status === "Overdue") {
        overdueCount++;
      }
    });

    totalBillsElement.textContent = formatCurrency(total);
    pendingBillsElement.textContent = formatCurrency(pending);
    overdueBillsElement.textContent = overdueCount;
    paidBillsElement.textContent = formatCurrency(paid);
  }

  // DISPLAY BILLS

  function displayBills() {
    billList.innerHTML = "";

    const selectedFilter = billFilter.value;

    const filteredBills = bills.filter(bill => {
      const status = getBillStatus(bill);

      return selectedFilter === "All" || status === selectedFilter;
    });

    if (filteredBills.length === 0) {
      const emptyMessage = document.createElement("p");
      emptyMessage.className = "bill-empty";

      emptyMessage.textContent = selectedFilter === "All"
        ? "No bills recorded yet. Add your first bill above."
        : `No ${selectedFilter.toLowerCase()} bills found.`;

      billList.appendChild(emptyMessage);
      return;
    }

    filteredBills.forEach(bill => {
      const row = document.createElement("div");
      row.className = "bill-row";

      const details = document.createElement("div");
      details.className = "bill-row-details";

      const title = document.createElement("strong");
      title.textContent = bill.title;

      const provider = document.createElement("span");
      provider.textContent =
        `${bill.provider || "No provider"} · ${bill.category}`;

      const dueDate = document.createElement("span");
      dueDate.textContent =
        `Due: ${displayBillDate(bill.dueDate)}`;

      const cycle = document.createElement("span");
      cycle.textContent = `Billing cycle: ${bill.billingCycle}`;

      const status = document.createElement("span");
      const currentStatus = getBillStatus(bill);

      status.className =
        `bill-status ${currentStatus.toLowerCase()}`;
      status.textContent = currentStatus;

      details.append(title, provider, dueDate, cycle, status);

      const actions = document.createElement("div");
      actions.className = "bill-row-actions";

      const amount = document.createElement("strong");
      amount.className = "bill-amount";
      amount.textContent = formatCurrency(bill.amount);

      actions.appendChild(amount);

      if (currentStatus !== "Paid") {
        const paidButton = document.createElement("button");
        paidButton.type = "button";
        paidButton.className = "bill-action-btn";
        paidButton.textContent = "Mark Paid";

        paidButton.addEventListener("click", () => {
          updateBillStatus(bill, "Paid");
        });

        actions.appendChild(paidButton);
      } else {
        const unpaidButton = document.createElement("button");
        unpaidButton.type = "button";
        unpaidButton.className = "bill-action-btn";
        unpaidButton.textContent = "Mark Unpaid";

        unpaidButton.addEventListener("click", () => {
          updateBillStatus(bill, "Unpaid");
        });

        actions.appendChild(unpaidButton);
      }

      const editButton = document.createElement("button");
      editButton.type = "button";
      editButton.className = "bill-action-btn";
      editButton.textContent = "Edit";
      editButton.addEventListener("click", () => editBill(bill));

      const deleteButton = document.createElement("button");
      deleteButton.type = "button";
      deleteButton.className = "bill-action-btn delete";
      deleteButton.textContent = "Delete";
      deleteButton.addEventListener("click", () => deleteBill(bill._id));

      actions.append(editButton, deleteButton);

      row.append(details, actions);
      billList.appendChild(row);
    });
  }

  // ADD BILL

  billForm.addEventListener("submit", async event => {
    event.preventDefault();

    const billData = {
      title: document.getElementById("billTitle").value.trim(),
      provider: document.getElementById("billProvider").value.trim(),
      category: document.getElementById("billCategory").value,
      amount: Number(document.getElementById("billAmount").value),
      dueDate: document.getElementById("billDueDate").value,
      billingCycle: document.getElementById("billCycle").value,
      reminderDays: Number(document.getElementById("billReminderDays").value),
      status: document.getElementById("billStatus").value,
      notes: document.getElementById("billNotes").value.trim()
    };

    if (
      !billData.title ||
      !billData.category ||
      !Number.isFinite(billData.amount) ||
      billData.amount <= 0 ||
      !billData.dueDate ||
      !["One-time", "Monthly", "Yearly"].includes(billData.billingCycle) ||
      !["Paid", "Unpaid"].includes(billData.status)
    ) {
      showBillMessage("Please enter valid bill details.", "error");
      return;
    }

    try {
      const response = await fetch("/api/bills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(billData)
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not add bill");
      }

      billForm.reset();

      document.getElementById("billReminderDays").value = "3";
      document.getElementById("billCycle").value = "One-time";
      document.getElementById("billStatus").value = "Unpaid";

      showBillMessage("Bill added successfully!");

      await loadBills();

    } catch (error) {
      showBillMessage(error.message, "error");
      console.error("Add bill error:", error);
    }
  });

  // EDIT BILL

  async function editBill(bill) {
    const newTitle = prompt("Bill name:", bill.title);
    if (newTitle === null) return;

    const newProvider = prompt("Provider:", bill.provider || "");
    if (newProvider === null) return;

    const categories = [
      "Electricity",
      "Water",
      "Internet",
      "Mobile",
      "Rent",
      "Credit Card",
      "Insurance",
      "Education",
      "Other"
    ];

    const newCategory = prompt(
      `Category (${categories.join(", ")}):`,
      bill.category
    );

    if (newCategory === null) return;

    if (!categories.includes(newCategory)) {
      showBillMessage("Please enter a valid bill category.", "error");
      return;
    }

    const newAmount = prompt("Bill amount:", bill.amount);
    if (newAmount === null) return;

    if (!Number.isFinite(Number(newAmount)) || Number(newAmount) <= 0) {
      showBillMessage("Enter a valid amount greater than zero.", "error");
      return;
    }

    const newDueDate = prompt(
      "Due date (YYYY-MM-DD):",
      billDateKey(bill.dueDate)
    );

    if (newDueDate === null) return;

    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(newDueDate) ||
      Number.isNaN(new Date(`${newDueDate}T00:00:00`).getTime())
    ) {
      showBillMessage("Please enter a valid due date.", "error");
      return;
    }

    const newCycle = prompt(
      "Billing cycle (One-time, Monthly or Yearly):",
      bill.billingCycle
    );

    if (newCycle === null) return;

    if (!["One-time", "Monthly", "Yearly"].includes(newCycle)) {
      showBillMessage("Please enter a valid billing cycle.", "error");
      return;
    }

    const newReminder = prompt(
      "Reminder days (0 to 30):",
      bill.reminderDays ?? 3
    );

    if (newReminder === null) return;

    if (
      !Number.isInteger(Number(newReminder)) ||
      Number(newReminder) < 0 ||
      Number(newReminder) > 30
    ) {
      showBillMessage("Reminder days must be a whole number from 0 to 30.", "error");
      return;
    }

    const newNotes = prompt("Notes:", bill.notes || "");
    if (newNotes === null) return;

    if (!newTitle.trim()) {
      showBillMessage("Bill name cannot be empty.", "error");
      return;
    }

    const updatedData = {
      title: newTitle.trim(),
      provider: newProvider.trim(),
      category: newCategory,
      amount: Number(newAmount),
      dueDate: newDueDate,
      billingCycle: newCycle,
      reminderDays: Number(newReminder),
      notes: newNotes.trim()
    };

    try {
      const response = await fetch(`/api/bills/${bill._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updatedData)
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not update bill");
      }

      showBillMessage("Bill updated successfully!");
      await loadBills();

    } catch (error) {
      showBillMessage(error.message, "error");
      console.error("Update bill error:", error);
    }
  }

  // UPDATE PAYMENT STATUS

  async function updateBillStatus(bill, newStatus) {
    if (!(await customConfirm(`Mark "${bill.title}" as ${newStatus}?`, "Confirm"))) {
      return;
    }

    try {
      const response = await fetch(`/api/bills/${bill._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not update payment status");
      }

      showBillMessage(`Bill marked as ${newStatus}.`);
      await loadBills();

    } catch (error) {
      showBillMessage(error.message, "error");
      console.error("Bill status update error:", error);
    }
  }

  // DELETE BILL

  async function deleteBill(id) {
    if (!(await customConfirm("Are you sure you want to permanently delete this bill?", "Delete", true))) {
      return;
    }

    try {
      const response = await fetch(`/api/bills/${id}`, {
        method: "DELETE"
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Could not delete bill");
      }

      showBillMessage("Bill deleted successfully!");
      await loadBills();

    } catch (error) {
      showBillMessage(error.message, "error");
      console.error("Delete bill error:", error);
    }
  }

  // FILTER BILLS

  billFilter.addEventListener("change", displayBills);

  // INITIAL LOAD

  loadBills();
}



// ===================================
// SAVINGS SIMULATOR
// ===================================

const simulatorForm = document.getElementById("simulatorForm");

if (simulatorForm) {
  const simulatorMessage = document.getElementById("simulatorMessage");
  const simulatorResults = document.getElementById("simulatorResults");

  const targetInput = document.getElementById("simTarget");
  const currentInput = document.getElementById("simCurrent");
  const monthlyInput = document.getElementById("simMonthly");
  const returnInput = document.getElementById("simReturn");

  const timeElement = document.getElementById("simTime");
  const contributionElement = document.getElementById("simContribution");
  const investedElement = document.getElementById("simInvested");
  const returnsElement = document.getElementById("simReturns");

  const progressFill = document.getElementById("simProgressFill");
  const progressText = document.getElementById("simProgressText");
  const remainingElement = document.getElementById("simRemaining");
  const finalAmountElement = document.getElementById("simFinalAmount");

  function showSimulatorMessage(message, type = "error") {
    simulatorMessage.textContent = message;
    simulatorMessage.style.color = type === "error"
      ? "#B76A5B"
      : "#287044";
  }

  function formatSimulatorDuration(months) {
    const years = Math.floor(months / 12);
    const remainingMonths = months % 12;

    if (years === 0) {
      return `${remainingMonths} month${remainingMonths === 1 ? "" : "s"}`;
    }

    if (remainingMonths === 0) {
      return `${years} year${years === 1 ? "" : "s"}`;
    }

    return `${years} year${years === 1 ? "" : "s"} ${remainingMonths} month${remainingMonths === 1 ? "" : "s"}`;
  }

  function calculateSavingsProjection(
    target,
    current,
    monthlyContribution,
    annualReturn
  ) {
    const monthlyRate = annualReturn / 100 / 12;

    let balance = current;
    let months = 0;
    let totalMonthlyContributions = 0;

    const maximumMonths = 1200;

    while (balance < target && months < maximumMonths) {
      // Apply one month of growth to the existing balance.
      balance *= (1 + monthlyRate);

      // Add the contribution at the end of the month.
      balance += monthlyContribution;

      totalMonthlyContributions += monthlyContribution;
      months++;
    }

    if (balance < target) {
      return null;
    }

    const totalInvested = current + totalMonthlyContributions;
    const estimatedReturns = balance - totalInvested;

    return {
      months,
      finalAmount: balance,
      totalInvested,
      estimatedReturns
    };
  }

  function displaySavingsProjection(result, target, current) {
    const progress = Math.min(100, (current / target) * 100);
    const remaining = Math.max(0, target - current);

    if (result.months === 0) {
      timeElement.textContent = "Already achieved";
    } else {
      timeElement.textContent =
        formatSimulatorDuration(result.months);
    }

    contributionElement.textContent =
      formatCurrency(Number(monthlyInput.value));

    investedElement.textContent =
      formatCurrency(result.totalInvested);

    returnsElement.textContent =
      formatCurrency(result.estimatedReturns);

    progressFill.style.width = `${progress}%`;

    progressText.textContent =
      `${progress.toFixed(1)}% currently saved`;

    remainingElement.textContent =
      `${formatCurrency(remaining)} remaining`;

    finalAmountElement.textContent =
      formatCurrency(result.finalAmount);

    simulatorResults.hidden = false;
  }

  simulatorForm.addEventListener("submit", event => {
    event.preventDefault();

    const target = Number(targetInput.value);
    const current = Number(currentInput.value);
    const monthlyContribution = Number(monthlyInput.value);
    const annualReturn = Number(returnInput.value);

    if (
      !Number.isFinite(target) ||
      !Number.isFinite(current) ||
      !Number.isFinite(monthlyContribution) ||
      !Number.isFinite(annualReturn) ||
      target <= 0 ||
      current < 0 ||
      monthlyContribution <= 0 ||
      annualReturn < 0 ||
      annualReturn > 100
    ) {
      showSimulatorMessage(
        "Enter valid values. Monthly contribution must be greater than zero and annual return must be between 0 and 100%."
      );

      simulatorResults.hidden = true;
      return;
    }

    if (current >= target) {
      const result = {
        months: 0,
        finalAmount: current,
        totalInvested: current,
        estimatedReturns: 0
      };

      displaySavingsProjection(result, target, current);

      showSimulatorMessage(
        "You have already reached your savings target!",
        "success"
      );

      return;
    }

    const result = calculateSavingsProjection(
      target,
      current,
      monthlyContribution,
      annualReturn
    );

    if (!result) {
      showSimulatorMessage(
        "This target could not be reached within the 100-year simulation limit. Increase your monthly contribution."
      );

      simulatorResults.hidden = true;
      return;
    }

    displaySavingsProjection(result, target, current);

    showSimulatorMessage(
      "Your savings projection has been calculated successfully.",
      "success"
    );
  });

  // HIDE OLD RESULTS WHEN INPUTS CHANGE

  simulatorForm.addEventListener("input", () => {
    simulatorResults.hidden = true;
    simulatorMessage.textContent = "";
  });
}


// ===================================
// MONTHLY FINANCIAL REPORTS
// ===================================

const reportMonthInput = document.getElementById("reportMonth");

if (reportMonthInput) {
  const reportIncomeElement = document.getElementById("reportIncome");
  const reportExpensesElement = document.getElementById("reportExpenses");
  const reportSavingsElement = document.getElementById("reportSavings");
  const reportSavingsRateElement = document.getElementById("reportSavingsRate");

  const transactionList = document.getElementById("reportTransactionList");
  const reportMessage = document.getElementById("reportMessage");
  const downloadReportBtn = document.getElementById("downloadReportBtn");

  let reportExpenses = [];
  let reportIncomes = [];

  let categoryChart = null;
  let cashFlowChart = null;

  // Set current month as default.

  reportMonthInput.value = getLocalDate().substring(0, 7);

  // LOAD REPORT DATA

  async function fetchReportData(endpoint) {
    const response = await fetch(endpoint);

    if (response.status === 401) {
      window.location.href = "/";
      throw new Error("Session expired. Please log in again.");
    }

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || `Unable to load ${endpoint}`);
    }

    return data;
  }

  async function loadReportData() {
    await generateMonthlyReport();
  }

  // GENERATE REPORT

  async function generateMonthlyReport() {
    const selectedMonth = reportMonthInput.value;

    if (!selectedMonth) return;

    // Fetch only the selected month instead of the full history.
    try {
      const [expenseData, incomeData] = await Promise.all([
        fetchReportData(`/api/expenses?month=${encodeURIComponent(selectedMonth)}`),
        fetchReportData(`/api/income?month=${encodeURIComponent(selectedMonth)}`)
      ]);

      reportExpenses = expenseData.expenses || [];
      reportIncomes = incomeData.incomes || [];
    } catch (error) {
      console.error("Monthly report loading error:", error);

      reportMessage.textContent =
        error.message || "Unable to load monthly report.";

      transactionList.innerHTML =
        '<tr><td colspan="5">Unable to load transactions.</td></tr>';
      return;
    }

    const monthlyExpenses = reportExpenses.filter(expense =>
      String(expense.date).slice(0, 7) === selectedMonth
    );

    const monthlyIncomes = reportIncomes.filter(income =>
      String(income.date).slice(0, 7) === selectedMonth
    );

    const totalIncome = monthlyIncomes.reduce(
      (sum, income) => sum + Number(income.amount || 0),
      0
    );

    const totalExpenses = monthlyExpenses.reduce(
      (sum, expense) => sum + Number(expense.amount || 0),
      0
    );

    const netSavings = totalIncome - totalExpenses;

    const savingsRate = totalIncome > 0
      ? (netSavings / totalIncome) * 100
      : 0;

    reportIncomeElement.textContent = formatCurrency(totalIncome);
    reportExpensesElement.textContent = formatCurrency(totalExpenses);
    reportSavingsElement.textContent = formatCurrency(netSavings);
    reportSavingsRateElement.textContent = `${savingsRate.toFixed(1)}%`;

    generateCategoryChart(monthlyExpenses);
    generateCashFlowChart(totalIncome, totalExpenses);
    generateTransactionTable(monthlyExpenses, monthlyIncomes);

    reportMessage.textContent =
      `Report generated for ${selectedMonth}.`;
  }

  // CATEGORY CHART

  function generateCategoryChart(monthlyExpenses) {
    const categoryTotals = {};

    monthlyExpenses.forEach(expense => {
      const category = expense.category || "Other";

      categoryTotals[category] =
        (categoryTotals[category] || 0) +
        Number(expense.amount || 0);
    });

    const categories = Object.keys(categoryTotals);
    const amounts = Object.values(categoryTotals);

    const context = document
      .getElementById("categoryChart")
      .getContext("2d");

    if (categoryChart) {
      categoryChart.destroy();
    }

    categoryChart = new Chart(context, {
      type: "doughnut",

      data: {
        labels: categories.length ? categories : ["No expenses"],
        datasets: [{
          data: amounts.length ? amounts : [1],
          backgroundColor: categories.length
            ? [
                "#234B3C",
                "#A8B9A5",
                "#D8B98C",
                "#C47D6A",
                "#7C91A0",
                "#B8A4C8",
                "#D2D7C9",
                "#8B9A84"
              ]
            : ["#E8ECE7"],
          borderWidth: 2,
          borderColor: "#FFFFFF"
        }]
      },

      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: "bottom"
          },
          tooltip: {
            callbacks: {
              label: context =>
                `${context.label}: ${formatCurrency(context.parsed)}`
            }
          }
        }
      }
    });
  }

  // INCOME VS EXPENSE CHART

function generateCashFlowChart(totalIncome, totalExpenses) {
  const context = document
    .getElementById("cashFlowChart")
    .getContext("2d");

  if (cashFlowChart) {
    cashFlowChart.destroy();
  }

  cashFlowChart = new Chart(context, {
    type: "bar",

    data: {
      labels: ["Income", "Expenses"],

      datasets: [{
        label: "Amount",
        data: [totalIncome, totalExpenses],
        backgroundColor: ["#234B3C", "#C47D6A"],
        borderRadius: 7,
        maxBarThickness: 75
      }]
    },

    options: {
      responsive: true,
      maintainAspectRatio: false,

      scales: {
        y: {
          beginAtZero: true,
          ticks: {
            callback: value => formatCurrency(value)
          }
        }
      },

      plugins: {
        legend: {
          display: false
        },
        tooltip: {
          callbacks: {
            label: context =>
              formatCurrency(context.parsed.y)
          }
        }
      }
    }
  });
}

  // TRANSACTION TABLE

  function generateTransactionTable(monthlyExpenses, monthlyIncomes) {
    transactionList.innerHTML = "";

    const transactions = [
      ...monthlyExpenses.map(expense => ({
        date: expense.date,
        title: expense.title,
        category: expense.category,
        type: "Expense",
        amount: Number(expense.amount)
      })),

      ...monthlyIncomes.map(income => ({
        date: income.date,
        title: income.title,
        category: income.source,
        type: "Income",
        amount: Number(income.amount)
      }))
    ];

    transactions.sort((a, b) =>
      String(b.date).localeCompare(String(a.date))
    );

    if (transactions.length === 0) {
      transactionList.innerHTML =
        '<tr><td colspan="5">No transactions found for this month.</td></tr>';
      return;
    }

    transactions.forEach(transaction => {
      const row = document.createElement("tr");

      const dateCell = document.createElement("td");
      dateCell.textContent = displayDate(transaction.date);

      const titleCell = document.createElement("td");
      titleCell.textContent = transaction.title;

      const categoryCell = document.createElement("td");
      categoryCell.textContent = transaction.category;

      const typeCell = document.createElement("td");
      typeCell.textContent = transaction.type;
      typeCell.className = transaction.type === "Income"
        ? "report-type-income"
        : "report-type-expense";

      const amountCell = document.createElement("td");
      amountCell.textContent =
        `${transaction.type === "Income" ? "+" : "-"} ${formatCurrency(transaction.amount)}`;

      row.append(
        dateCell,
        titleCell,
        categoryCell,
        typeCell,
        amountCell
      );

      transactionList.appendChild(row);
    });
  }

  // DOWNLOAD CSV REPORT
// DOWNLOAD CSV REPORT

function downloadMonthlyReport() {
  const selectedMonth = reportMonthInput.value;

  if (!selectedMonth) {
    reportMessage.textContent = "Please select a report month.";
    return;
  }

  const monthlyExpenses = reportExpenses.filter(expense =>
    String(expense.date).slice(0, 7) === selectedMonth
  );

  const monthlyIncomes = reportIncomes.filter(income =>
    String(income.date).slice(0, 7) === selectedMonth
  );

  const rows = [
    ["CENTS - Monthly Financial Report"],
    ["Report Month", selectedMonth],
    [],
    ["Date", "Description", "Category", "Type", "Amount"]
  ];

  monthlyIncomes.forEach(income => {
    rows.push([
      String(income.date).slice(0, 10),
      income.title,
      income.source,
      "Income",
      Number(income.amount).toFixed(2)
    ]);
  });

  monthlyExpenses.forEach(expense => {
    rows.push([
      String(expense.date).slice(0, 10),
      expense.title,
      expense.category,
      "Expense",
      Number(expense.amount).toFixed(2)
    ]);
  });

  const escapeCSV = value => {
    const text = String(value ?? "");
    return `"${text.replace(/"/g, '""')}"`;
  };

  const csvContent = rows
    .map(row => row.map(escapeCSV).join(","))
    .join("\r\n");

  const blob = new Blob(
    ["\uFEFF" + csvContent],
    { type: "text/csv;charset=utf-8;" }
  );

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = `CENTS_Report_${selectedMonth}.csv`;

  document.body.appendChild(link);
  link.click();
  link.remove();

  // Release the URL after the browser has started downloading.
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);

  reportMessage.textContent = "Monthly CSV report downloaded.";
}

  // EVENT LISTENERS

  reportMonthInput.addEventListener("change", generateMonthlyReport);

  downloadReportBtn.addEventListener("click", downloadMonthlyReport);

  // INITIAL LOAD

  loadReportData();
}



// ==========================================
// CENTS - NOTIFICATIONS MODULE
// ==========================================
// Alerts are generated and stored by the backend (POST /generate syncs
// them from bills, subscriptions and savings goals without duplicating),
// so they can be marked read or dismissed and survive page reloads.

(() => {
  const notificationList = document.getElementById("notificationList");

  // Run only on the Notifications page
  if (!notificationList) return;

  const notificationFilter = document.getElementById("notificationFilter");

  let allNotifications = [];

  function notificationDateLabel(date) {
    if (!date) return "Date unavailable";

    const parts = String(date).slice(0, 10).split("-").map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) return "Date unavailable";

    return new Date(parts[0], parts[1] - 1, parts[2]).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric"
    });
  }

  // Update summary cards
  function updateNotificationSummary(notifications) {
    document.getElementById("totalNotifications").textContent =
      notifications.length;

    document.getElementById("upcomingNotifications").textContent =
      notifications.filter(item => item.status === "Upcoming").length;

    document.getElementById("overdueNotifications").textContent =
      notifications.filter(item => item.status === "Overdue").length;

    document.getElementById("savingsNotifications").textContent =
      notifications.filter(item => item.type === "Savings").length;
  }

  async function updateNotification(id, action) {
    try {
      const response = await fetch(`/api/notifications/${id}/${action}`, {
        method: "PATCH"
      });

      if (response.status === 401) {
        window.location.href = "/";
        return;
      }

      if (!response.ok) {
        throw new Error("Unable to update notification.");
      }

      await loadNotifications(false);
    } catch (error) {
      console.error("Notification update error:", error);
    }
  }

  // Render notifications safely
  function renderNotifications() {
    const selectedType = notificationFilter
      ? notificationFilter.value
      : "All";

    let filtered = allNotifications;

    if (selectedType === "Unread") {
      filtered = allNotifications.filter(item => !item.isRead);
    } else if (selectedType !== "All") {
      filtered = allNotifications.filter(item => item.type === selectedType);
    }

    notificationList.innerHTML = "";

    if (filtered.length === 0) {
      const empty = document.createElement("div");
      empty.className = "notification-empty";
      empty.textContent = "You're all caught up. No notifications to display.";
      notificationList.appendChild(empty);
      return;
    }

    filtered.forEach((item) => {
      const card = document.createElement("div");
      card.className = "notification-item";
      if (item.isRead) card.classList.add("notification-read");

      const content = document.createElement("div");
      content.className = "notification-item-content";

      const title = document.createElement("h3");
      title.textContent = item.title;

      const message = document.createElement("p");
      message.textContent = item.message;

      const date = document.createElement("small");
      date.textContent = notificationDateLabel(item.date);

      const tag = document.createElement("span");
      tag.className = "notification-tag";

      if (item.status === "Overdue") {
        tag.classList.add("overdue");
      } else if (item.status === "Upcoming") {
        tag.classList.add("upcoming");
      } else {
        tag.classList.add("savings");
      }

      tag.textContent = item.type;

      const actions = document.createElement("div");
      actions.className = "notification-actions";

      const action = document.createElement("a");
      action.className = "notification-action";
      action.href = item.href || "/dashboard";
      action.textContent = "View details";
      actions.appendChild(action);

      if (!item.isRead) {
        const readButton = document.createElement("button");
        readButton.type = "button";
        readButton.className = "notification-action";
        readButton.textContent = "Mark read";
        readButton.addEventListener("click", () =>
          updateNotification(item._id, "read")
        );
        actions.appendChild(readButton);
      }

      const dismissButton = document.createElement("button");
      dismissButton.type = "button";
      dismissButton.className = "notification-action";
      dismissButton.textContent = "Dismiss";
      dismissButton.addEventListener("click", () =>
        updateNotification(item._id, "dismiss")
      );
      actions.appendChild(dismissButton);

      content.appendChild(title);
      content.appendChild(message);
      content.appendChild(date);

      card.appendChild(content);
      card.appendChild(tag);
      card.appendChild(actions);

      notificationList.appendChild(card);
    });
  }

  // Load stored notifications; generate=true first syncs new alerts
  // from the user's bills, subscriptions and savings goals.
  async function loadNotifications(generate) {
    try {
      notificationList.textContent = "Loading notifications...";

      const response = await fetch(
        generate ? "/api/notifications/generate" : "/api/notifications",
        generate ? { method: "POST" } : undefined
      );

      if (response.status === 401) {
        window.location.href = "/";
        return;
      }

      if (!response.ok) {
        throw new Error("Unable to load notifications.");
      }

      const data = await response.json();
      allNotifications = data.notifications || [];

      // Sort overdue alerts first, then by date
      allNotifications.sort((a, b) => {
        const priority = {
          Overdue: 0,
          Upcoming: 1,
          Savings: 2
        };

        const priorityDifference =
          priority[a.status] - priority[b.status];

        if (priorityDifference !== 0) {
          return priorityDifference;
        }

        return String(a.date).localeCompare(String(b.date));
      });

      updateNotificationSummary(allNotifications);
      renderNotifications();

    } catch (error) {
      console.error("Notification error:", error);

      notificationList.textContent =
        "Unable to load notifications. Please refresh the page.";
    }
  }

  if (notificationFilter) {
    notificationFilter.addEventListener("change", renderNotifications);
  }

  loadNotifications(true);
})();


// ==========================================
// CENTS - SETTINGS & PROFILE MODULE
// ==========================================

(() => {
  const profileForm = document.getElementById("profileForm");

  // Run only on the Settings page
  if (!profileForm) return;

  const profileName = document.getElementById("profileName");
  const profileEmail = document.getElementById("profileEmail");
  const profileMessage = document.getElementById("profileMessage");

  const passwordForm = document.getElementById("passwordForm");
  const currentPassword = document.getElementById("currentPassword");
  const newPassword = document.getElementById("newPassword");
  const confirmPassword = document.getElementById("confirmPassword");
  const passwordMessage = document.getElementById("passwordMessage");

  const currencyPreference = document.getElementById("currencyPreference");
  const greetingPreference = document.getElementById("greetingPreference");
  const savePreferencesBtn = document.getElementById("savePreferencesBtn");
  const preferenceMessage = document.getElementById("preferenceMessage");

  const profilePicPreview = document.getElementById("profilePicPreview");
  const profilePicInput = document.getElementById("profilePicInput");
  const saveProfilePicBtn = document.getElementById("saveProfilePicBtn");
  const removeProfilePicBtn = document.getElementById("removeProfilePicBtn");
  let pendingProfilePic = null;

  // Display messages consistently
  function showSettingsMessage(element, message, success) {
    element.textContent = message;
    element.style.color = success ? "#234b3c" : "#c0392b";
  }

  // Load saved preferences
  function loadPreferences() {
    const savedCurrency =
      localStorage.getItem("centsCurrency") || "INR";

    const savedGreeting =
      localStorage.getItem("centsGreeting") !== "false";

    currencyPreference.value = savedCurrency;
    greetingPreference.checked = savedGreeting;
  }

  // Load existing user profile
  async function loadProfile() {
    try {
      const response = await fetch("/api/auth/profile");

      if (response.status === 401) {
        window.location.href = "/";
        return;
      }

      if (!response.ok) {
        throw new Error("Unable to load profile.");
      }

      const data = await response.json();

      // Supports either a direct user object or { user: ... }
      const user = data.user || data;

      profileName.value = user.name || "";
      profileEmail.value = user.email || "";

      renderSidebarProfile(user);
      renderAvatarInto(profilePicPreview, user);
      renderAdditionalEmails(user);

      if (user.preferences) {
        if (user.preferences.currency) {
          currencyPreference.value = user.preferences.currency;
          localStorage.setItem("centsCurrency", user.preferences.currency);
        }
        if (typeof user.preferences.greetingEnabled === "boolean") {
          greetingPreference.checked = user.preferences.greetingEnabled;
          localStorage.setItem(
            "centsGreeting",
            String(user.preferences.greetingEnabled)
          );
        }
      }

    } catch (error) {
      console.error("Profile loading error:", error);

      showSettingsMessage(
        profileMessage,
        "Unable to load your profile.",
        false
      );
    }
  }

  // Update profile
  profileForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const name = profileName.value.trim();
    const email = profileEmail.value.trim();

    if (!name || !email) {
      showSettingsMessage(
        profileMessage,
        "Please enter your name and email.",
        false
      );
      return;
    }

    try {
      const response = await fetch("/api/auth/profile", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ name, email })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Profile update failed.");
      }

      showSettingsMessage(
        profileMessage,
        data.message || "Profile updated successfully.",
        true
      );

      renderSidebarProfile(data.user);
      renderAvatarInto(profilePicPreview, data.user);

      const welcomeUser = document.getElementById("welcomeUser");

      if (welcomeUser) {
       const greetingEnabled =localStorage.getItem("centsGreeting") !== "false";

       welcomeUser.textContent = greetingEnabled ? `Welcome, ${name}` : "Welcome";
}

    } catch (error) {
      showSettingsMessage(
        profileMessage,
        error.message,
        false
      );
    }
  });

  // Change password
  passwordForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const current = currentPassword.value;
    const newPass = newPassword.value;
    const confirm = confirmPassword.value;

    const missingNewRequirement = firstMissingPasswordRequirement(newPass);

    if (missingNewRequirement) {
      showSettingsMessage(
        passwordMessage,
        `Password must include ${missingNewRequirement}.`,
        false
      );
      return;
    }

    if (newPass !== confirm) {
      showSettingsMessage(
        passwordMessage,
        "New password and confirmation do not match.",
        false
      );
      return;
    }

    try {
      const response = await fetch("/api/auth/change-password", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          currentPassword: current,
          newPassword: newPass
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Password update failed.");
      }

      showSettingsMessage(
        passwordMessage,
        data.message || "Password changed successfully.",
        true
      );

      passwordForm.reset();

    } catch (error) {
      showSettingsMessage(
        passwordMessage,
        error.message,
        false
      );
    }
  });

  // Save application preferences (to the account, with localStorage as cache)
  savePreferencesBtn.addEventListener("click", async () => {
    const currency = currencyPreference.value;
    const greetingEnabled = greetingPreference.checked;

    try {
      const response = await fetch("/api/auth/preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currency, greetingEnabled })
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.message || "Preferences could not be saved.");
      }

      localStorage.setItem("centsCurrency", currency);
      localStorage.setItem("centsGreeting", String(greetingEnabled));

      showSettingsMessage(
        preferenceMessage,
        "Preferences saved successfully.",
        true
      );

      // Refresh the page so displayed currency values update
      setTimeout(() => {
        window.location.reload();
      }, 500);
    } catch (error) {
      showSettingsMessage(preferenceMessage, error.message, false);
      console.error("Preferences save error:", error);
    }
  });


  // Profile picture: pick -> preview -> save (or remove)
  if (profilePicInput) {
    profilePicInput.addEventListener("change", () => {
      const file = profilePicInput.files && profilePicInput.files[0];
      if (!file) return;

      if (!file.type.startsWith("image/")) {
        showSettingsMessage(profileMessage, "Please choose an image file.", false);
        profilePicInput.value = "";
        return;
      }

      if (file.size > 5 * 1024 * 1024) {
        showSettingsMessage(profileMessage, "Profile picture must be under 5 MB.", false);
        profilePicInput.value = "";
        return;
      }

      const reader = new FileReader();
      reader.onload = () => {
        pendingProfilePic = reader.result;
        renderAvatarInto(profilePicPreview, { profilePic: pendingProfilePic });
        showSettingsMessage(
          profileMessage,
          "Photo selected — click Save Picture to apply it.",
          true
        );
      };
      reader.readAsDataURL(file);
    });
  }

  async function updateProfilePicture(profilePic, successMessage) {
    const response = await fetch("/api/auth/profile-picture", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ profilePic })
    });

    if (response.status === 401) {
      window.location.href = "/";
      throw new Error("Session expired. Please log in again.");
    }

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.message || "Profile picture could not be saved.");
    }

    pendingProfilePic = null;
    if (profilePicInput) profilePicInput.value = "";
    renderSidebarProfile(data.user);
    renderAvatarInto(profilePicPreview, data.user);
    showSettingsMessage(profileMessage, successMessage, true);
  }

  if (saveProfilePicBtn) {
    saveProfilePicBtn.addEventListener("click", async () => {
      if (!pendingProfilePic) {
        showSettingsMessage(profileMessage, "Choose a photo first, then save it.", false);
        return;
      }
      try {
        await updateProfilePicture(pendingProfilePic, "Profile picture updated successfully.");
      } catch (error) {
        showSettingsMessage(profileMessage, error.message, false);
        console.error("Profile picture save error:", error);
      }
    });
  }

  if (removeProfilePicBtn) {
    removeProfilePicBtn.addEventListener("click", async () => {
      try {
        await updateProfilePicture("", "Profile picture removed.");
      } catch (error) {
        showSettingsMessage(profileMessage, error.message, false);
        console.error("Profile picture remove error:", error);
      }
    });
  }


  // Additional email addresses (verified by code)
  const primaryEmailLabel = document.getElementById("primaryEmailLabel");
  const additionalEmailList = document.getElementById("additionalEmailList");
  const additionalEmailInput = document.getElementById("additionalEmailInput");
  const addEmailCodeRow = document.getElementById("addEmailCodeRow");
  const addEmailCodeInput = document.getElementById("addEmailCodeInput");
  const sendAddEmailCodeBtn = document.getElementById("sendAddEmailCodeBtn");
  const verifyAddEmailBtn = document.getElementById("verifyAddEmailBtn");
  const resendAddEmailCodeBtn = document.getElementById("resendAddEmailCodeBtn");
  const addEmailMessage = document.getElementById("addEmailMessage");
  let pendingAddEmail = "";

  function showAddEmailMessage(message, success = true) {
    if (!addEmailMessage) return;
    addEmailMessage.textContent = message;
    addEmailMessage.style.color = success ? "#234b3c" : "#c0392b";
  }

  async function removeAdditionalEmail(email) {
    if (!(await customConfirm(`Remove ${email} from your account?`, "Remove", true))) return;

    try {
      const response = await fetch("/api/auth/additional-email", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email })
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        showAddEmailMessage(data.message || "Could not remove that email.", false);
        return;
      }

      showAddEmailMessage(data.message || "Email removed.");
      await loadProfile();
    } catch (error) {
      showAddEmailMessage("Unable to connect to the server.", false);
      console.error("Remove additional email error:", error);
    }
  }

  function renderAdditionalEmails(user) {
    if (primaryEmailLabel) {
      primaryEmailLabel.textContent = user.email || "";
    }
    if (!additionalEmailList) return;

    additionalEmailList.innerHTML = "";

    const extras = user.additionalEmails || [];

    const limitNote = document.getElementById("addRecoveryLimitNote");
    const hasRecoveryEmail = extras.length >= 1;
    if (limitNote) limitNote.hidden = !hasRecoveryEmail;
    if (additionalEmailInput) {
      additionalEmailInput.disabled = hasRecoveryEmail;
      const inputGroup = additionalEmailInput.closest(".form-group");
      if (inputGroup) inputGroup.style.display = hasRecoveryEmail ? "none" : "";
    }
    if (sendAddEmailCodeBtn) sendAddEmailCodeBtn.hidden = hasRecoveryEmail;
    if (hasRecoveryEmail && addEmailCodeRow) addEmailCodeRow.hidden = true;

    if (extras.length === 0) {
      const empty = document.createElement("p");
      empty.className = "additional-email-empty";
      empty.textContent = "No additional emails linked yet.";
      additionalEmailList.appendChild(empty);
      return;
    }

    extras.forEach(entry => {
      const row = document.createElement("div");
      row.className = "additional-email-row";

      const main = document.createElement("div");
      main.className = "additional-email-main";

      const address = document.createElement("strong");
      address.textContent = entry.email;

      const badge = document.createElement("span");
      badge.className = "verified-badge";
      badge.textContent = "Verified";

      main.append(address, badge);

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "additional-email-remove-btn";
      removeBtn.textContent = "Remove";
      removeBtn.addEventListener("click", () => removeAdditionalEmail(entry.email));

      row.append(main, removeBtn);
      additionalEmailList.appendChild(row);
    });
  }

  function showAddEmailCodeStep(email) {
    pendingAddEmail = email;
    if (addEmailCodeRow) addEmailCodeRow.hidden = false;
    if (verifyAddEmailBtn) verifyAddEmailBtn.hidden = false;
    if (resendAddEmailCodeBtn) resendAddEmailCodeBtn.hidden = false;
    if (sendAddEmailCodeBtn) sendAddEmailCodeBtn.hidden = true;
    if (addEmailCodeInput) {
      addEmailCodeInput.value = "";
      addEmailCodeInput.focus();
    }
  }

  function hideAddEmailCodeStep() {
    pendingAddEmail = "";
    if (addEmailCodeRow) addEmailCodeRow.hidden = true;
    if (verifyAddEmailBtn) verifyAddEmailBtn.hidden = true;
    if (resendAddEmailCodeBtn) resendAddEmailCodeBtn.hidden = true;
    if (sendAddEmailCodeBtn) sendAddEmailCodeBtn.hidden = false;
    if (additionalEmailInput) additionalEmailInput.value = "";
    if (addEmailCodeInput) addEmailCodeInput.value = "";
  }

  if (sendAddEmailCodeBtn) {
    sendAddEmailCodeBtn.addEventListener("click", async () => {
      const email = additionalEmailInput ? additionalEmailInput.value.trim().toLowerCase() : "";

      if (!email) {
        showAddEmailMessage("Please enter the email address to add.", false);
        return;
      }

      try {
        const response = await fetch("/api/auth/add-email", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email })
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          showAddEmailMessage(data.message || "Could not send the verification code.", false);
          return;
        }

        showAddEmailCodeStep(data.email || email);
        showAddEmailMessage(data.devMode ? "SMTP is not configured yet — the code is printed in the server terminal (search for [Cents mail])." : "Verification code sent to that email. Check its inbox (and spam folder).");
      } catch (error) {
        showAddEmailMessage("Unable to connect to the server.", false);
        console.error("Add email error:", error);
      }
    });
  }

  if (verifyAddEmailBtn) {
    verifyAddEmailBtn.addEventListener("click", async () => {
      const code = addEmailCodeInput ? addEmailCodeInput.value.trim() : "";

      if (code.length !== 6) {
        showAddEmailMessage("Please enter the 6-character code from that email.", false);
        return;
      }

      try {
        const response = await fetch("/api/auth/verify-add-email", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: pendingAddEmail, code })
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          showAddEmailMessage(data.message || "Verification failed.", false);
          return;
        }

        if (data.user) renderAdditionalEmails(data.user);
        hideAddEmailCodeStep();
        showAddEmailMessage("Email address added and verified.");
        await loadProfile();
      } catch (error) {
        showAddEmailMessage("Unable to connect to the server.", false);
        console.error("Verify add-email error:", error);
      }
    });
  }

  if (resendAddEmailCodeBtn) {
    resendAddEmailCodeBtn.addEventListener("click", async () => {
      if (!pendingAddEmail) return;

      try {
        const response = await fetch("/api/auth/resend-add-email-code", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: pendingAddEmail })
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          showAddEmailMessage(data.message || "Could not resend the code.", false);
          return;
        }

        if (addEmailCodeInput) addEmailCodeInput.value = "";
        showAddEmailMessage(data.devMode ? "SMTP is not configured yet — the code is printed in the server terminal (search for [Cents mail])." : "A new verification code has been sent to that email.");
      } catch (error) {
        showAddEmailMessage("Unable to connect to the server.", false);
        console.error("Resend add-email code error:", error);
      }
    });
  }

  // Delete account (confirmation popup)
  const deleteAccountBtn = document.getElementById("deleteAccountBtn");
  const deleteAccountModal = document.getElementById("deleteAccountModal");
  const deletePasswordInput = document.getElementById("deletePasswordInput");
  const deleteAccountMessage = document.getElementById("deleteAccountMessage");
  const cancelDeleteBtn = document.getElementById("cancelDeleteBtn");
  const confirmDeleteBtn = document.getElementById("confirmDeleteBtn");

  attachPasswordChecklist(
    newPassword,
    confirmPassword,
    document.getElementById("newPasswordRequirements"),
    document.getElementById("settingsConfirmWarning"),
    document.getElementById("newPasswordRequirementsToggle")
  );

  function showDeleteMessage(message, success = true) {
    if (!deleteAccountMessage) return;
    deleteAccountMessage.textContent = message;
    deleteAccountMessage.style.color = success ? "#234b3c" : "#c0392b";
  }

  function closeDeleteModal() {
    if (deleteAccountModal) deleteAccountModal.hidden = true;
  }

  if (deleteAccountBtn && deleteAccountModal) {
    deleteAccountBtn.addEventListener("click", () => {
      deletePasswordInput.value = "";
      showDeleteMessage("");
      deleteAccountModal.hidden = false;
      deletePasswordInput.focus();
    });
  }

  if (cancelDeleteBtn) {
    cancelDeleteBtn.addEventListener("click", closeDeleteModal);
  }

  if (deleteAccountModal) {
    deleteAccountModal.addEventListener("click", (event) => {
      if (event.target === deleteAccountModal) closeDeleteModal();
    });
  }

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && deleteAccountModal && !deleteAccountModal.hidden) {
      closeDeleteModal();
    }
  });

  if (confirmDeleteBtn) {
    confirmDeleteBtn.addEventListener("click", async () => {
      const password = deletePasswordInput.value;

      if (!password) {
        showDeleteMessage("Please enter your password to confirm deletion.", false);
        return;
      }

      confirmDeleteBtn.disabled = true;
      confirmDeleteBtn.textContent = "Deleting...";

      try {
        const response = await fetch("/api/auth/account", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ password })
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          showDeleteMessage(data.message || "Could not delete your account.", false);
          return;
        }

        closeDeleteModal();
        window.location.href = "/";
      } catch (error) {
        showDeleteMessage("Unable to connect to the server.", false);
        console.error("Delete account error:", error);
      } finally {
        confirmDeleteBtn.disabled = false;
        confirmDeleteBtn.textContent = "Delete Permanently";
      }
    });
  }

  loadPreferences();
  loadProfile();

})();


/* ==========================================
   CENTS - SMART SPENDING INSIGHTS
========================================== */

const categoryInsightsContainer =
  document.getElementById("categoryInsights");

if (categoryInsightsContainer) {

  const smartInsightsContainer =
    document.getElementById("smartInsights");

  const recommendationsContainer =
    document.getElementById("spendingRecommendations");

  const insightMessage =
    document.getElementById("insightMessage");

  const insightCurrency =
    localStorage.getItem("centsCurrency") || "INR";

  const insightCurrencyLocales = {
    INR: "en-IN",
    USD: "en-US",
    EUR: "de-DE",
    GBP: "en-GB"
  };

  const insightMoney = amount => {
    return new Intl.NumberFormat(
      insightCurrencyLocales[insightCurrency] || "en-IN",
      {
        style: "currency",
        currency: insightCurrency,
        maximumFractionDigits: 2
      }
    ).format(amount || 0);
  };

  const insightDateKey = value => {
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return "";
    }

    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");

    return `${year}-${month}`;
  };

  const insightMonthLabel = value => {
    return new Date(value).toLocaleDateString("en-IN", {
      month: "long",
      year: "numeric"
    });
  };

  const insightElement = (tag, className, content) => {
    const element = document.createElement(tag);

    if (className) {
      element.className = className;
    }

    element.textContent = content;

    return element;
  };

  const addInsightCard = (container, title, description, type = "normal") => {
    const card = document.createElement("article");

    card.className = `insight-card ${type}`;

    const heading = insightElement("h3", "", title);
    const paragraph = insightElement("p", "", description);

    card.append(heading, paragraph);
    container.appendChild(card);
  };

  const getCurrentMonthRecords = records => {
    const currentMonth = insightDateKey(new Date());

    return records.filter(record => {
      return insightDateKey(record.date) === currentMonth;
    });
  };

  const getMonthlyTotal = records => {
    return records.reduce(
      (total, record) => total + Number(record.amount || 0),
      0
    );
  };

  async function loadSmartInsights() {

    try {

      if (insightMessage) {
        insightMessage.textContent = "";
      }

      // Insights only need the previous and current month of transactions,
      // so ask the server to filter instead of shipping the full history.
      const previousMonthStart = new Date();
      previousMonthStart.setDate(1);
      previousMonthStart.setMonth(previousMonthStart.getMonth() - 1);
      const fromDate = previousMonthStart.toISOString().slice(0, 10);
      const currentMonthKey = insightDateKey(new Date());

      const endpoints = [
        `/api/expenses?from=${fromDate}`,
        `/api/income?from=${fromDate}`,
        "/api/subscriptions",
        "/api/bills",
        `/api/budgets?month=${currentMonthKey}`
      ];

      const responses = await Promise.all(
        endpoints.map(endpoint => fetch(endpoint))
      );

      if (responses.some(response => response.status === 401)) {
        window.location.href = "/";
        return;
      }

      if (responses.some(response => !response.ok)) {
        throw new Error("Unable to retrieve financial records.");
      }

      const [
        expenseData,
        incomeData,
        subscriptionData,
        billData,
        budgetData
      ] = await Promise.all(
        responses.map(response => response.json())
      );

      const expenses = expenseData.expenses || [];
      const incomes = incomeData.incomes || [];
      const subscriptions = subscriptionData.subscriptions || [];
      const bills = billData.bills || [];
      const budgets = budgetData.budgets || [];

      const monthlyExpenses = getCurrentMonthRecords(expenses);
      const monthlyIncome = getCurrentMonthRecords(incomes);

      const totalExpenses = getMonthlyTotal(monthlyExpenses);
      const totalIncome = getMonthlyTotal(monthlyIncome);

      const netSavings = totalIncome - totalExpenses;

      const savingsRate = totalIncome > 0
        ? (netSavings / totalIncome) * 100
        : 0;

      document.getElementById("insightIncome").textContent =
        insightMoney(totalIncome);

      document.getElementById("insightExpenses").textContent =
        insightMoney(totalExpenses);

      document.getElementById("insightSavings").textContent =
        insightMoney(netSavings);

      document.getElementById("insightSavingsRate").textContent =
        `${savingsRate.toFixed(1)}%`;

      generateCategoryInsights(monthlyExpenses);

      generateFinancialObservations({
        expenses,
        incomes,
        subscriptions,
        bills,
        monthlyExpenses,
        totalIncome,
        totalExpenses,
        netSavings,
        savingsRate
      });

      generateSpendingRecommendations({
        monthlyExpenses,
        expenses,
        subscriptions,
        bills,
        budgets,
        totalIncome,
        totalExpenses,
        savingsRate
      });

    } catch (error) {

      console.error("Smart Insights error:", error);

      if (insightMessage) {
        insightMessage.textContent =
          "Unable to load insights. Please refresh the page.";
      }

    }
  }


  // CATEGORY ANALYSIS
  function generateCategoryInsights(expenses) {

    categoryInsightsContainer.replaceChildren();

    if (expenses.length === 0) {
      categoryInsightsContainer.appendChild(
        insightElement(
          "p",
          "empty-state",
          "No expenses recorded this month. Add expenses to see your category analysis."
        )
      );

      return;
    }

    const categoryTotals = {};

    expenses.forEach(expense => {

      const category = expense.category || "Other";

      categoryTotals[category] =
        (categoryTotals[category] || 0) +
        Number(expense.amount || 0);

    });

    const sortedCategories = Object.entries(categoryTotals)
      .sort((a, b) => b[1] - a[1]);

    const total = expenses.reduce(
      (sum, expense) => sum + Number(expense.amount || 0),
      0
    );

    sortedCategories.forEach(([category, amount]) => {

      const percentage = total > 0
        ? (amount / total) * 100
        : 0;

      const item = document.createElement("div");
      item.className = "category-insight-item";

      const details = document.createElement("div");
      details.className = "category-insight-details";

      const name = insightElement("span", "category-name", category);
      const value = insightElement(
        "span",
        "category-amount",
        insightMoney(amount)
      );

      details.append(name, value);

      const progressTrack = document.createElement("div");
      progressTrack.className = "insight-progress-track";

      const progressFill = document.createElement("div");
      progressFill.className = "insight-progress-fill";

      progressFill.style.width = `${percentage}%`;

      progressTrack.appendChild(progressFill);

      const percentageText = insightElement(
        "span",
        "category-percentage",
        `${percentage.toFixed(1)}%`
      );

      item.append(details, progressTrack, percentageText);

      categoryInsightsContainer.appendChild(item);

    });
  }


  // FINANCIAL OBSERVATIONS
  function generateFinancialObservations(data) {

    smartInsightsContainer.replaceChildren();

    const {
      expenses,
      incomes,
      subscriptions,
      bills,
      monthlyExpenses,
      totalIncome,
      totalExpenses,
      netSavings,
      savingsRate
    } = data;

    const observations = [];

    const previousDate = new Date();
    previousDate.setMonth(previousDate.getMonth() - 1);

    const previousMonth = insightDateKey(previousDate);

    const previousExpenses = expenses.filter(expense => {
      return insightDateKey(expense.date) === previousMonth;
    });

    const previousTotal = getMonthlyTotal(previousExpenses);

    if (previousTotal > 0) {

      const change =
        ((totalExpenses - previousTotal) / previousTotal) * 100;

      if (change > 0) {
        observations.push({
          title: "Spending increased",
          description:
            `Your expenses increased by ${change.toFixed(1)}% compared with ${insightMonthLabel(previousDate)}.`,
          type: "warning"
        });
      } else if (change < 0) {
        observations.push({
          title: "Spending decreased",
          description:
            `Your expenses decreased by ${Math.abs(change).toFixed(1)}% compared with ${insightMonthLabel(previousDate)}.`,
          type: "positive"
        });
      } else {
        observations.push({
          title: "Spending remained stable",
          description: "Your expenses are unchanged compared with the previous month.",
          type: "normal"
        });
      }

    }

    if (totalIncome > 0) {

      observations.push({
        title: "Savings performance",
        description:
          `You currently have ${insightMoney(netSavings)} in net monthly savings, representing ${savingsRate.toFixed(1)}% of your recorded income.`,
        type: netSavings >= 0 ? "positive" : "warning"
      });

    } else {

      observations.push({
        title: "Income records missing",
        description:
          "Add your income records to calculate your monthly savings rate accurately.",
        type: "normal"
      });

    }

    const categoryTotals = {};

    monthlyExpenses.forEach(expense => {
      categoryTotals[expense.category] =
        (categoryTotals[expense.category] || 0) +
        Number(expense.amount || 0);
    });

    const topCategory = Object.entries(categoryTotals)
      .sort((a, b) => b[1] - a[1])[0];

    if (topCategory) {

      observations.push({
        title: "Highest spending category",
        description:
          `${topCategory[0]} is your highest expense category this month, accounting for ${insightMoney(topCategory[1])}.`,
        type: "normal"
      });

    }

    const activeSubscriptions = subscriptions.filter(
      subscription => subscription.status === "Active"
    );

    const monthlySubscriptionCost = activeSubscriptions.reduce(
      (total, subscription) => {

        const amount = Number(subscription.amount || 0);

        return total + (
          subscription.billingCycle === "Yearly"
            ? amount / 12
            : amount
        );

      },
      0
    );

    if (activeSubscriptions.length > 0) {

      observations.push({
        title: "Active subscriptions",
        description:
          `You have ${activeSubscriptions.length} active subscriptions with an estimated monthly cost of ${insightMoney(monthlySubscriptionCost)}.`,
        type: "normal"
      });

    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const overdueBills = bills.filter(bill => {
      if (bill.status === "Paid") return false;

      const dueDate = new Date(bill.dueDate);
      dueDate.setHours(0, 0, 0, 0);

      return dueDate < today;
    });

    if (overdueBills.length > 0) {

      observations.push({
        title: "Overdue payments",
        description:
          `You have ${overdueBills.length} unpaid bill(s) past their due date. Review them to avoid late payment charges.`,
        type: "warning"
      });

    }

    if (observations.length === 0) {
      observations.push({
        title: "Start building your financial history",
        description:
          "Add income and expense records to unlock meaningful financial observations.",
        type: "normal"
      });
    }

    observations.forEach(item => {
      addInsightCard(
        smartInsightsContainer,
        item.title,
        item.description,
        item.type
      );
    });

  }


  // SPENDING RECOMMENDATIONS
  function generateSpendingRecommendations(data) {

    recommendationsContainer.replaceChildren();

    const {
      monthlyExpenses,
      expenses,
      subscriptions,
      bills,
      budgets,
      totalIncome,
      totalExpenses,
      savingsRate
    } = data;

    const recommendations = [];

    if (monthlyExpenses.length === 0) {

      recommendations.push({
        title: "Track your spending",
        description:
          "Record your daily expenses consistently to identify spending patterns."
      });

    }

    if (totalIncome > 0 && totalExpenses > totalIncome) {

      recommendations.push({
        title: "Review your monthly budget",
        description:
          "Your recorded expenses exceed your recorded income. Identify non-essential spending and consider reducing it."
      });

    } else if (totalIncome > 0 && savingsRate < 20) {

      recommendations.push({
        title: "Improve your savings rate",
        description:
          "Your current savings rate is below 20%. Consider setting aside a fixed amount whenever you receive income."
      });

    } else if (totalIncome > 0 && savingsRate >= 20) {

      recommendations.push({
        title: "Maintain your savings habit",
        description:
          "Your savings rate is at least 20%. Continue maintaining this discipline while reviewing your monthly expenses."
      });

    }

    const categoryTotals = {};

    monthlyExpenses.forEach(expense => {

      const category = expense.category || "Other";

      categoryTotals[category] =
        (categoryTotals[category] || 0) +
        Number(expense.amount || 0);

    });

    const highestCategory = Object.entries(categoryTotals)
      .sort((a, b) => b[1] - a[1])[0];

    if (
      highestCategory &&
      totalExpenses > 0 &&
      highestCategory[1] / totalExpenses >= 0.4
    ) {

      recommendations.push({
        title: "Review your largest spending category",
        description:
          `${highestCategory[0]} accounts for ${((highestCategory[1] / totalExpenses) * 100).toFixed(1)}% of your expenses. Review whether some spending in this category can be reduced.`
      });

    }

    const activeSubscriptions = subscriptions.filter(
      subscription => subscription.status === "Active"
    );

    const subscriptionCost = activeSubscriptions.reduce(
      (total, subscription) => {

        const amount = Number(subscription.amount || 0);

        return total + (
          subscription.billingCycle === "Yearly"
            ? amount / 12
            : amount
        );

      },
      0
    );

    if (
      totalIncome > 0 &&
      subscriptionCost > totalIncome * 0.1
    ) {

      recommendations.push({
        title: "Review recurring subscriptions",
        description:
          "Your estimated monthly subscription cost is above 10% of your recorded income. Review services you no longer use."
      });

    }

    const unpaidBills = bills.filter(
      bill => bill.status !== "Paid"
    );

    if (unpaidBills.length > 0) {

      recommendations.push({
        title: "Plan upcoming bill payments",
        description:
          `You have ${unpaidBills.length} unpaid bill(s). Keep enough funds available for their due dates.`
      });

    }

    (budgets || []).forEach(budget => {

      if (budget.exceeded) {

        recommendations.push({
          title: `Budget exceeded: ${budget.category}`,
          description:
            `You spent ${insightMoney(budget.spent)} against your ${insightMoney(budget.limitAmount)} ${budget.category} budget for ${budget.month}.`
        });

      } else if (Number(budget.percentUsed) >= 80) {

        recommendations.push({
          title: `Budget almost used up: ${budget.category}`,
          description:
            `You have used ${budget.percentUsed}% of your ${budget.category} budget (${insightMoney(budget.spent)} of ${insightMoney(budget.limitAmount)}).`
        });

      }

    });

    if (recommendations.length === 0) {

      recommendations.push({
        title: "Keep monitoring your finances",
        description:
          "Continue recording your transactions. Regular tracking helps you make better financial decisions."
      });

    }

    recommendations.forEach(item => {

      addInsightCard(
        recommendationsContainer,
        item.title,
        item.description,
        "recommendation"
      );

    });

  }

  loadSmartInsights();

}


// ==========================================
// CENTS - DASHBOARD OVERVIEW MODULE
// ==========================================

(() => {
  const dashBalance = document.getElementById("dashBalance");

  // Only run on the dashboard page.
  if (!dashBalance) return;

  const dashIncome = document.getElementById("dashIncome");
  const dashExpenses = document.getElementById("dashExpenses");
  const dashSavings = document.getElementById("dashSavings");
  const dashBalanceNote = document.getElementById("dashBalanceNote");
  const dashTransactions = document.getElementById("dashTransactions");
  const dashboardDate = document.getElementById("dashboardDate");

  if (dashboardDate) {
    dashboardDate.textContent = new Date()
      .toLocaleDateString("en-IN", { month: "long", year: "numeric" })
      .toUpperCase();
  }

  async function fetchDashboardData(endpoint) {
    const response = await fetch(endpoint);

    if (response.status === 401) {
      window.location.href = "/";
      throw new Error("Session expired.");
    }

    if (!response.ok) {
      throw new Error(`Unable to load ${endpoint}`);
    }

    return response.json();
  }

  const sumAmounts = list =>
    list.reduce((sum, item) => sum + Number(item.amount || 0), 0);

  function buildTransactionRow(item) {
    const row = document.createElement("div");
    row.className = "transaction-item";

    const details = document.createElement("div");

    const title = document.createElement("strong");
    title.textContent = item.title || "Untitled";

    const meta = document.createElement("span");
    meta.textContent = `${item.label} · ${displayDate(item.date)}`;

    details.append(title, meta);

    const amount = document.createElement("strong");
    amount.className = item.type === "income" ? "income" : "expense";
    amount.textContent =
      `${item.type === "income" ? "+" : "−"} ${formatCurrency(item.amount)}`;

    row.append(details, amount);

    return row;
  }

  function renderRecentTransactions(expenses, incomes) {
    const combined = [
      ...expenses.map(expense => ({
        type: "expense",
        title: expense.title,
        label: expense.category || "Expense",
        amount: expense.amount,
        date: expense.date
      })),
      ...incomes.map(income => ({
        type: "income",
        title: income.title,
        label: income.source || "Income",
        amount: income.amount,
        date: income.date
      }))
    ]
      .filter(item => item.date)
      .sort((a, b) => new Date(b.date) - new Date(a.date))
      .slice(0, 6);

    dashTransactions.replaceChildren();

    if (combined.length === 0) {
      const empty = document.createElement("div");
      empty.className = "transaction-item";
      empty.innerHTML = "<div><strong>No transactions yet</strong>" +
        "<span>Add income or expenses to see them here.</span></div>";
      dashTransactions.appendChild(empty);
      return;
    }

    combined.forEach(item => {
      dashTransactions.appendChild(buildTransactionRow(item));
    });
  }

  async function loadDashboardOverview() {
    const [expenseResult, incomeResult, savingsResult] =
      await Promise.allSettled([
        fetchDashboardData("/api/expenses"),
        fetchDashboardData("/api/income"),
        fetchDashboardData("/api/savings")
      ]);

    const expenses = expenseResult.status === "fulfilled"
      ? expenseResult.value.expenses || []
      : [];

    const incomes = incomeResult.status === "fulfilled"
      ? incomeResult.value.incomes || []
      : [];

    const savingsLoaded = savingsResult.status === "fulfilled";

    const totalSaved = savingsLoaded
      ? Number(savingsResult.value.totalSaved || 0)
      : 0;

    const currentMonth = getLocalDate().substring(0, 7);

    const monthIncome = sumAmounts(
      incomes.filter(item => String(item.date).slice(0, 7) === currentMonth)
    );

    const monthExpenses = sumAmounts(
      expenses.filter(item => String(item.date).slice(0, 7) === currentMonth)
    );

    const balance = sumAmounts(incomes) - sumAmounts(expenses);

    dashBalance.textContent = formatCurrency(balance);
    dashIncome.textContent = formatCurrency(monthIncome);
    dashExpenses.textContent = formatCurrency(monthExpenses);
    dashSavings.textContent = savingsLoaded
      ? formatCurrency(totalSaved)
      : "Unavailable";

    if (dashBalanceNote) {
      dashBalanceNote.textContent = "Total income minus total expenses";
    }

    if (expenseResult.status === "rejected" && incomeResult.status === "rejected") {
      dashTransactions.innerHTML =
        '<div class="transaction-item"><div><strong>Unable to load transactions</strong>' +
        "<span>Please refresh the page.</span></div></div>";
      return;
    }

    renderRecentTransactions(expenses, incomes);
  }


  // Rotating finance quote on the insights card — a fresh quote on every
  // Dashboard visit, never repeating the previous visit's quote.
  function setDashboardQuote() {
    const quoteTextEl = document.getElementById("dashQuoteText");
    const quoteAuthorEl = document.getElementById("dashQuoteAuthor");
    if (!quoteTextEl) return;

    const quotes = [
      { text: "Do not save what is left after spending, but spend what is left after saving.", author: "Warren Buffett" },
      { text: "An investment in knowledge pays the best interest.", author: "Benjamin Franklin" },
      { text: "Beware of little expenses; a small leak will sink a great ship.", author: "Benjamin Franklin" },
      { text: "Wealth is the ability to fully experience life.", author: "Henry David Thoreau" },
      { text: "The habit of saving is itself an education.", author: "T. T. Munger" },
      { text: "A big part of financial freedom is having your heart and mind free from worry.", author: "Suze Orman" },
      { text: "Financial freedom is available to those who learn about it and work for it.", author: "Robert Kiyosaki" },
      { text: "A penny saved is a penny earned.", author: "Benjamin Franklin" },
      { text: "Small savings, made often, become big security.", author: "Cents" },
      { text: "Every cent tracked is a cent in control.", author: "Cents" },
      { text: "Spend with intention, save with pride.", author: "Cents" },
      { text: "Slow money habits beat sudden motivation.", author: "Cents" }
    ];

    let index = Math.floor(Math.random() * quotes.length);

    try {
      const lastIndex = Number(localStorage.getItem("centsLastQuoteIndex"));
      if (quotes.length > 1 && index === lastIndex) {
        index = (index + 1) % quotes.length;
      }
      localStorage.setItem("centsLastQuoteIndex", String(index));
    } catch (error) {
      // localStorage unavailable — a purely random quote is fine.
    }

    quoteTextEl.textContent = "\u201C" + quotes[index].text + "\u201D";
    if (quoteAuthorEl) {
      quoteAuthorEl.textContent = "\u2014 " + quotes[index].author;
    }
  }

  setDashboardQuote();

  loadDashboardOverview().catch(error => {
    console.error("Dashboard overview error:", error);
  });
})();

// ==========================================
// CENTS - BUDGETS MODULE
// ==========================================

(() => {
  const budgetForm = document.getElementById("budgetForm");

  // Run only on the Budgets page
  if (!budgetForm) return;

  const budgetCategory = document.getElementById("budgetCategory");
  const budgetMonth = document.getElementById("budgetMonth");
  const budgetAmount = document.getElementById("budgetAmount");
  const budgetNotes = document.getElementById("budgetNotes");
  const budgetMessage = document.getElementById("budgetMessage");
  const budgetList = document.getElementById("budgetList");
  const budgetFilterMonth = document.getElementById("budgetFilterMonth");

  const budgetCount = document.getElementById("budgetCount");
  const budgetTotalLimit = document.getElementById("budgetTotalLimit");
  const budgetTotalSpent = document.getElementById("budgetTotalSpent");
  const budgetExceededCount = document.getElementById("budgetExceededCount");

  let budgets = [];

  const currentMonth = () => getLocalDate().substring(0, 7);

  budgetMonth.value = currentMonth();
  budgetFilterMonth.value = currentMonth();

  function showBudgetMessage(message, success = true) {
    budgetMessage.textContent = message;
    budgetMessage.style.color = success ? "#234b3c" : "#c0392b";
  }

  async function budgetFetch(endpoint, options) {
    const response = await fetch(endpoint, options);

    if (response.status === 401) {
      window.location.href = "/";
      throw new Error("Session expired. Please log in again.");
    }

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.message || "Unable to load budgets.");
    }

    return data;
  }

  function updateBudgetSummary() {
    budgetCount.textContent = budgets.length;

    budgetTotalLimit.textContent = formatCurrency(
      budgets.reduce((sum, budget) => sum + Number(budget.limitAmount || 0), 0)
    );

    budgetTotalSpent.textContent = formatCurrency(
      budgets.reduce((sum, budget) => sum + Number(budget.spent || 0), 0)
    );

    budgetExceededCount.textContent =
      budgets.filter(budget => budget.exceeded).length;
  }

  function displayBudgets() {
    budgetList.innerHTML = "";

    if (budgets.length === 0) {
      const empty = document.createElement("p");
      empty.textContent = "No budgets set for this month yet. Add your first budget above.";
      budgetList.appendChild(empty);
      return;
    }

    budgets.forEach(budget => {
      const row = document.createElement("div");
      row.className = "budget-row";

      const details = document.createElement("div");
      details.className = "budget-row-details";

      const title = document.createElement("strong");
      title.textContent = budget.category;

      const info = document.createElement("span");
      info.textContent =
        `${budget.month} · Limit ${formatCurrency(budget.limitAmount)} · Spent ${formatCurrency(budget.spent)}`;

      const track = document.createElement("div");
      track.className = "budget-progress-track";

      const fill = document.createElement("div");
      fill.className = "budget-progress-fill";
      if (budget.exceeded) fill.classList.add("exceeded");
      fill.style.width = `${Math.min(100, Number(budget.percentUsed) || 0)}%`;
      track.appendChild(fill);

      const status = document.createElement("span");
      status.className = "budget-row-status";
      status.textContent = budget.exceeded
        ? `${formatCurrency(Math.abs(Number(budget.remaining) || 0))} over limit (${budget.percentUsed}%)`
        : `${formatCurrency(budget.remaining)} remaining (${budget.percentUsed}%)`;

      details.append(title, info, track, status);

      const actions = document.createElement("div");
      actions.className = "budget-row-actions";

      const editButton = document.createElement("button");
      editButton.type = "button";
      editButton.className = "budget-action-btn";
      editButton.textContent = "Edit";
      editButton.addEventListener("click", () => editBudget(budget));

      const deleteButton = document.createElement("button");
      deleteButton.type = "button";
      deleteButton.className = "budget-action-btn delete";
      deleteButton.textContent = "Delete";
      deleteButton.addEventListener("click", () => deleteBudget(budget));

      actions.append(editButton, deleteButton);
      row.append(details, actions);
      budgetList.appendChild(row);
    });
  }

  async function loadBudgets() {
    try {
      const month = budgetFilterMonth.value;
      const endpoint = month
        ? `/api/budgets?month=${encodeURIComponent(month)}`
        : "/api/budgets";

      const data = await budgetFetch(endpoint);
      budgets = data.budgets || [];

      updateBudgetSummary();
      displayBudgets();
    } catch (error) {
      console.error("Budget loading error:", error);
      showBudgetMessage(error.message, false);
    }
  }

  async function editBudget(budget) {
    const newLimit = prompt(
      `Monthly limit for ${budget.category} (${budget.month}):`,
      budget.limitAmount
    );
    if (newLimit === null) return;

    const newMonth = prompt(
      "Budget month (YYYY-MM):",
      budget.month
    );
    if (newMonth === null) return;

    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(newMonth.trim())) {
      showBudgetMessage("Month must be in YYYY-MM format.", false);
      return;
    }

    if (!Number.isFinite(Number(newLimit)) || Number(newLimit) <= 0) {
      showBudgetMessage("Limit must be a valid positive amount.", false);
      return;
    }

    try {
      await budgetFetch(`/api/budgets/${budget._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          limitAmount: Number(newLimit),
          month: newMonth.trim()
        })
      });

      showBudgetMessage("Budget updated successfully.");
      budgetFilterMonth.value = newMonth.trim();
      await loadBudgets();
    } catch (error) {
      showBudgetMessage(error.message, false);
      console.error("Budget update error:", error);
    }
  }

  async function deleteBudget(budget) {
    if (!(await customConfirm(`Delete the ${budget.category} budget for ${budget.month}?`, "Delete", true))) {
      return;
    }

    try {
      await budgetFetch(`/api/budgets/${budget._id}`, { method: "DELETE" });
      showBudgetMessage("Budget deleted successfully.");
      await loadBudgets();
    } catch (error) {
      showBudgetMessage(error.message, false);
      console.error("Budget delete error:", error);
    }
  }

  budgetForm.addEventListener("submit", async event => {
    event.preventDefault();

    try {
      await budgetFetch("/api/budgets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category: budgetCategory.value,
          month: budgetMonth.value,
          limitAmount: Number(budgetAmount.value),
          notes: budgetNotes.value.trim()
        })
      });

      showBudgetMessage("Budget added successfully.");
      budgetFilterMonth.value = budgetMonth.value;
      budgetForm.reset();
      budgetMonth.value = currentMonth();
      await loadBudgets();
    } catch (error) {
      showBudgetMessage(error.message, false);
      console.error("Budget create error:", error);
    }
  });

  budgetFilterMonth.addEventListener("change", loadBudgets);

  loadBudgets();
})();

