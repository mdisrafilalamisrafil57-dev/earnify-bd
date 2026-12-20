"use strict";

(() => {
  const root = document.documentElement;
  const languageButton = document.querySelector("#language-toggle");
  const themeButton = document.querySelector("#theme-toggle");
  const menuButton = document.querySelector("#menu-toggle");
  const mobileMenu = document.querySelector("#mobile-menu");
  const dialog = document.querySelector("#notice-dialog");
  const dialogTitle = document.querySelector("#dialog-title");
  const dialogMessage = document.querySelector("#dialog-message");
  const authMessage = document.querySelector("#auth-message");
  const authPanel = document.querySelector("#auth-panel");
  const accountPanel = document.querySelector("#account-panel");
  const authForm = document.querySelector("#auth-form");
  const profileForm = document.querySelector("#profile-form");
  const submitButton = document.querySelector("#auth-submit");
  const closeDialog = document.querySelector("#dialog-close");
  const okayButton = document.querySelector("#dialog-ok");
  const dashboard = document.querySelector("#dashboard");
  const notificationToggle = document.querySelector("#notification-toggle");
  const notificationPanel = document.querySelector("#notification-panel");
  const savedLanguage = readPreference("earnify-language");
  let language = savedLanguage === "en" ? "en" : "bn";
  const savedTheme = readPreference("earnify-theme");
  let theme = savedTheme === "light" ? "light" : "dark";
  let authMode = "login";
  let previousFocus = null;
  let supabaseClient = null;
  let currentSession = null;
  let passwordRecovery = false;

  function readPreference(key) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function savePreference(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Preferences remain usable for this page view when storage is disabled.
    }
  }

  function translated(element) {
    return element?.dataset[language] || "";
  }

  function applyLanguage() {
    root.lang = language;
    document.querySelectorAll("[data-bn][data-en]").forEach((element) => {
      const value = translated(element);
      if (element.matches("h1")) element.innerHTML = value;
      else element.textContent = value;
    });

    languageButton.textContent = language === "bn" ? "EN" : "বাংলা";
    languageButton.setAttribute("aria-label", language === "bn" ? "Switch to English" : "বাংলায় পরিবর্তন করুন");
    closeDialog.setAttribute("aria-label", language === "bn" ? "বন্ধ করুন" : "Close");
    document.querySelector("#current-year").textContent = new Date().getFullYear();
    menuButton.setAttribute("aria-label", language === "bn" ? "মেনু খুলুন" : "Open menu");
    renderAuthMode();
    renderSession(currentSession);
  }

  function applyTheme() {
    root.dataset.theme = theme;
    themeButton.firstElementChild.textContent = theme === "dark" ? "☼" : "☾";
    themeButton.setAttribute("aria-label", theme === "dark" ? "Switch to light theme" : "Switch to dark theme");
    document.querySelector('meta[name="theme-color"]').content = theme === "dark" ? "#090711" : "#f7f6fb";
  }

  function showMessage(message, kind = "info") {
    authMessage.textContent = message;
    authMessage.dataset.kind = kind;
    authMessage.hidden = false;
  }

  function clearMessage() {
    authMessage.textContent = "";
    authMessage.hidden = true;
    delete authMessage.dataset.kind;
  }

  function setFieldError(input, message = "") {
    const error = input.closest(".auth-field")?.querySelector(".field-error");
    if (error) error.textContent = message;
    input.setAttribute("aria-invalid", message ? "true" : "false");
  }

  function clearFieldErrors(form) {
    form.querySelectorAll(".auth-field input").forEach((input) => setFieldError(input));
  }

  function validateFields(form, names) {
    let firstInvalid = null;
    for (const [name, valid, message] of names) {
      const input = form.elements.namedItem(name);
      setFieldError(input, valid ? "" : message);
      if (!valid && !firstInvalid) firstInvalid = input;
    }
    if (firstInvalid) firstInvalid.focus();
    return !firstInvalid;
  }

  function renderAuthMode() {
    const showRecoveryForm = Boolean(currentSession) && authMode === "recovery";
    const loginTab = document.querySelector("#tab-login");
    const registerTab = document.querySelector("#tab-register");
    loginTab.classList.toggle("selected", authMode === "login");
    registerTab.classList.toggle("selected", authMode === "register");
    loginTab.setAttribute("aria-selected", String(authMode === "login"));
    registerTab.setAttribute("aria-selected", String(authMode === "register"));
    document.querySelectorAll(".field-register").forEach((field) => {
      field.hidden = authMode !== "register";
    });
    document.querySelectorAll(".field-password").forEach((field) => {
      field.hidden = authMode === "reset";
    });
    document.querySelectorAll(".field-confirm").forEach((field) => {
      field.hidden = authMode !== "register" && authMode !== "recovery";
    });
    document.querySelectorAll(".field-email").forEach((field) => {
      field.hidden = authMode === "recovery";
    });
    document.querySelector("#tab-login").hidden = authMode === "reset" || authMode === "recovery";
    document.querySelector("#tab-register").hidden = authMode === "reset" || authMode === "recovery";
    document.querySelector("#forgot-password").hidden = authMode !== "login";
    document.querySelector("#dialog-message").hidden = Boolean(currentSession);
    authPanel.hidden = Boolean(currentSession) && !showRecoveryForm;
    accountPanel.hidden = !currentSession || showRecoveryForm;

    const email = authForm.elements.namedItem("email");
    const password = authForm.elements.namedItem("password");
    const confirmation = authForm.elements.namedItem("password_confirm");
    email.required = authMode !== "recovery";
    password.required = authMode !== "reset";
    confirmation.required = authMode === "register" || authMode === "recovery";
    password.autocomplete = authMode === "register" || authMode === "recovery" ? "new-password" : "current-password";
    submitButton.textContent = language === "bn"
      ? ({ login: "লগইন", register: "অ্যাকাউন্ট তৈরি করুন", reset: "রিসেট লিংক পাঠান", recovery: "নতুন পাসওয়ার্ড সংরক্ষণ" }[authMode])
      : ({ login: "Log in", register: "Create account", reset: "Send reset link", recovery: "Save new password" }[authMode]);
  }

  function renderSession(session) {
    currentSession = session;
    const signedIn = Boolean(session);
    const showRecoveryForm = signedIn && authMode === "recovery";
    authPanel.hidden = signedIn && !showRecoveryForm;
    accountPanel.hidden = !signedIn || showRecoveryForm;
    document.querySelector("#dialog-message").hidden = signedIn;
    if (!signedIn) {
      dashboard.hidden = true;
      notificationToggle.hidden = true;
      notificationPanel.hidden = true;
      document.querySelector("#admin-review").hidden = true;
      document.querySelector("#earn-coins").hidden = true;
      document.querySelector("#payouts").hidden = true;
      document.querySelectorAll("[data-auth].desktop-action").forEach((button) => {
        button.hidden = false;
      });
      return;
    }

    document.querySelector("#account-email").textContent = session.user.email || "";
    const verified = Boolean(session.user.email_confirmed_at);
    document.querySelector("#verification-status").textContent = language === "bn"
      ? (verified ? "ইমেইল যাচাই করা হয়েছে" : "ইমেইল যাচাই এখনো বাকি")
      : (verified ? "Email verified" : "Email verification pending");
    document.querySelector("#profile-id").textContent = language === "bn" ? "ইউজার আইডি লোড হচ্ছে…" : "Loading user ID…";
    dashboard.hidden = false;
    notificationToggle.hidden = false;
    document.querySelectorAll("[data-auth]").forEach((button) => {
      if (button.classList.contains("desktop-action")) {
        button.hidden = true;
      }
    });
    if (supabaseClient) window.setTimeout(() => {
      void loadProfile(session);
      void loadDashboardData(session);
      void loadPhase4Data(session);
      void loadAdminReview(session);
    }, 0);
  }

  function openAccount(action = "login") {
    previousFocus = document.activeElement;
    clearMessage();
    clearFieldErrors(authForm);
    if (passwordRecovery && currentSession) authMode = "recovery";
    else authMode = currentSession ? "login" : action;
    dialogTitle.textContent = currentSession
      ? (language === "bn" ? "আপনার প্রোফাইল" : "Your profile")
      : (language === "bn" ? "আপনার অ্যাকাউন্ট" : "Your account");
    dialogMessage.textContent = language === "bn"
      ? "ইমেইল দিয়ে নিবন্ধন বা লগইন করুন।"
      : "Register or log in with your email.";
    renderAuthMode();
    if (typeof dialog.showModal === "function" && !dialog.open) dialog.showModal();
    else dialog.setAttribute("open", "");
    (currentSession
      ? document.querySelector("#profile-form input")
      : authForm.querySelector(".auth-field:not([hidden]) input"))?.focus();
  }

  function getClient() {
    if (supabaseClient) return supabaseClient;
    const config = window.EARNIFY_CONFIG;
    const sdk = window.supabase;
    if (!sdk?.createClient) return null;
    if (!config?.supabaseUrl || !config?.supabaseAnonKey) return null;
    try {
      supabaseClient = sdk.createClient(config.supabaseUrl, config.supabaseAnonKey, {
        auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true }
      });
    } catch (error) {
      console.error("Earnify Supabase configuration is invalid:", error);
      return null;
    }
    return supabaseClient;
  }

  function describeError(error) {
    console.error("Earnify account request failed:", error);
    const message = error?.message || "";
    if (/invalid login credentials/i.test(message)) {
      return language === "bn" ? "ইমেইল বা পাসওয়ার্ড সঠিক নয়।" : "Email or password is incorrect.";
    }
    if (/email not confirmed/i.test(message)) {
      return language === "bn" ? "লগইন করার আগে ইমেইল যাচাই করুন।" : "Verify your email before logging in.";
    }
    if (/already registered|already been registered/i.test(message)) {
      return language === "bn" ? "এই ইমেইল দিয়ে আগে থেকেই অ্যাকাউন্ট আছে। লগইন করুন।" : "An account already uses this email. Please log in.";
    }
    if (/duplicate key|unique constraint/i.test(message)) {
      return language === "bn" ? "এই মোবাইল নম্বরটি আগে থেকেই নিবন্ধিত।" : "This mobile number is already registered.";
    }
    if (/fetch|network|failed to send/i.test(message)) {
      return language === "bn" ? "সার্ভারে সংযোগ করা যায়নি। সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।" : "Could not reach the service. Check your connection and try again.";
    }
    return message || (language === "bn" ? "অনুরোধটি সম্পন্ন হয়নি। আবার চেষ্টা করুন।" : "The request could not be completed. Please try again.");
  }

  function configured() {
    const client = getClient();
    if (client) return client;
    showMessage(language === "bn"
      ? "Supabase এখনো কনফিগার করা হয়নি। README-এর সেটআপ ধাপ সম্পন্ন করে আবার চেষ্টা করুন।"
      : "Supabase is not configured yet. Complete the setup steps in README and try again.", "warning");
    return null;
  }

  async function loadProfile(session) {
    if (!supabaseClient || !session) return;
    const { data, error } = await supabaseClient
      .from("user_profiles")
      .select("public_id, full_name, mobile_number, language, notifications_enabled, private_profile, account_status, profile_picture_url")
      .eq("id", session.user.id)
      .single();
    if (error) {
      showMessage(describeError(error), "error");
      document.querySelector("#profile-id").textContent = "";
      return;
    }
    profileForm.elements.namedItem("profile_full_name").value = data.full_name;
    profileForm.elements.namedItem("profile_mobile_number").value = data.mobile_number;
    profileForm.elements.namedItem("profile_language").value = data.language || "bn";
    profileForm.elements.namedItem("profile_notifications").checked = data.notifications_enabled !== false;
    profileForm.elements.namedItem("profile_private").checked = data.private_profile === true;
    document.querySelector("#profile-id").textContent = `${language === "bn" ? "ইউজার আইডি" : "User ID"}: ${data.public_id}`;
    document.querySelector("#dashboard-name").textContent = data.full_name || session.user.email || "—";
    document.querySelector("#dashboard-user-id").textContent = data.public_id;
    document.querySelector("#dashboard-status").textContent = data.account_status === "active"
      ? (language === "bn" ? "সক্রিয়" : "Active")
      : (language === "bn" ? "স্থগিত" : "Suspended");
    if (data.language && data.language !== language) {
      language = data.language;
      savePreference("earnify-language", language);
      applyLanguage();
    }
  }

  async function loadDashboardData(session) {
    if (!supabaseClient || !session) return;

    const [{ data: history, error: historyError }, { data: notices, error: noticeError }] = await Promise.all([
      supabaseClient
        .from("login_history")
        .select("signed_in_at, user_agent")
        .eq("user_id", session.user.id)
        .eq("verified", true)
        .order("signed_in_at", { ascending: false })
        .limit(10),
      supabaseClient
        .from("notifications")
        .select("id, title, body, read_at, created_at")
        .eq("user_id", session.user.id)
        .order("created_at", { ascending: false })
        .limit(20)
    ]);

    const historyElement = document.querySelector("#login-history");
    if (historyError) {
      historyElement.innerHTML = `<p class="empty-state">${language === "bn" ? "লগইন ইতিহাস লোড করা যায়নি।" : "Could not load sign-in history."}</p>`;
    } else if (!history?.length) {
      historyElement.innerHTML = `<p class="empty-state">${language === "bn" ? "এখনও কোনো লগইন রেকর্ড নেই।" : "No sign-in history yet."}</p>`;
    } else {
      historyElement.innerHTML = history.map((item) => {
        const date = new Date(item.signed_in_at);
        const label = Number.isNaN(date.getTime()) ? "—" : date.toLocaleString(language === "bn" ? "bn-BD" : "en-US");
        return `<div class="login-history-row"><span>${label}</span><span>${language === "bn" ? "সঠিক সেশন" : "Verified session"}</span></div>`;
      }).join("");
    }

    const unreadCount = noticeError ? 0 : (notices || []).filter((item) => !item.read_at).length;
    document.querySelector("#dashboard-notification-stat").textContent = String(unreadCount);
    document.querySelectorAll("#notification-count, #dashboard-notification-count").forEach((count) => {
      count.textContent = String(unreadCount);
      count.hidden = unreadCount === 0;
    });

    const notificationList = document.querySelector("#notification-list");
    if (noticeError) {
      notificationList.innerHTML = `<p class="empty-state">${language === "bn" ? "নোটিফিকেশন লোড করা যায়নি।" : "Could not load notifications."}</p>`;
    } else if (!notices?.length) {
      notificationList.innerHTML = `<p class="empty-state">${language === "bn" ? "কোনো নোটিফিকেশন নেই।" : "No notifications yet."}</p>`;
    } else {
      notificationList.innerHTML = notices.map((item) => {
        const date = new Date(item.created_at);
        const label = Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString(language === "bn" ? "bn-BD" : "en-US");
        return `<article class="notification-item" data-notification-id="${item.id}"><strong>${escapeText(item.title)}</strong><p>${escapeText(item.body)}</p><p>${label}</p></article>`;
      }).join("");
    }
  }

  async function loadPhase4Data(session) {
    if (!supabaseClient || !session) return;
    const phase4Section = document.querySelector("#earn-coins");
    const payoutSection = document.querySelector("#payouts");
    phase4Section.hidden = false;
    payoutSection.hidden = false;

    const [{ data: wallet, error: walletError }, { data: transactions, error: transactionError }] = await Promise.all([
      supabaseClient.from("wallets").select("available_coins,reserved_coins,total_earned,total_redeemed").eq("user_id",session.user.id).single(),
      supabaseClient.from("coin_transactions").select("transaction_id,amount,transaction_type,status,description,created_at").eq("user_id",session.user.id).order("created_at",{ascending:false}).limit(20)
    ]);

    if (!walletError && wallet) {
      document.querySelector("#dashboard-balance").textContent = String(wallet.available_coins);
      document.querySelector("#reserved-coins").textContent = String(wallet.reserved_coins);
    } else {
      document.querySelector("#dashboard-balance").textContent = "0";
      document.querySelector("#reserved-coins").textContent = "0";
    }

    const transactionList = document.querySelector("#transaction-list");
    if (transactionError || !transactions?.length) {
      transactionList.innerHTML = `<p class="empty-state">${language==="bn"?"কোনো লেজার লেনদেন নেই।":"No ledger transactions yet."}</p>`;
    } else {
      transactionList.innerHTML = transactions.map((item) => {
        const date = new Date(item.created_at);
        const label = Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString(language==="bn"?"bn-BD":"en-US");
        const sign = item.amount > 0 ? "+" : "";
        return `<div class="ledger-row"><span><strong>${escapeText(item.transaction_id)}</strong><br>${escapeText(item.description)} · ${escapeText(item.status)}</span><span>${sign}${item.amount} E-Coins<br>${label}</span></div>`;
      }).join("");
    }

    const dateParts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Dhaka",
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).formatToParts(new Date());
    const datePart = (type) => dateParts.find((part) => part.type === type)?.value || "";
    const today = `${datePart("year")}-${datePart("month")}-${datePart("day")}`;
    const [{ data: tasks, error: taskError }, { data: submissions, error: submissionError }] = await Promise.all([
      supabaseClient
      .from("daily_task_rules")
      .select("task_key,title_bn,title_en,instructions_bn,instructions_en,reward_coins")
      .eq("active",true)
      .order("id"),
      supabaseClient
        .from("daily_task_completions")
        .select("task_key,status,admin_note,created_at")
        .eq("user_id", session.user.id)
        .eq("task_date", today)
        .order("created_at", { ascending: false })
    ]);

    const taskList = document.querySelector("#daily-task-list");
    if (taskError || submissionError) {
      taskList.innerHTML = `<p class="empty-state">${language==="bn"?"টাস্ক লোড করা যায়নি।":"Could not load tasks."}</p>`;
    } else if (!tasks?.length) {
      taskList.innerHTML = `<p class="empty-state">${language==="bn"?"কোনো সক্রিয় টাস্ক নেই।":"No active tasks."}</p>`;
    } else {
      const latestSubmission = new Map();
      (submissions || []).forEach((submission) => {
        if (!latestSubmission.has(submission.task_key)) latestSubmission.set(submission.task_key, submission);
      });
      taskList.innerHTML = tasks.map((task) => {
        const submission = latestSubmission.get(task.task_key);
        const locked = submission?.status === "pending" || submission?.status === "approved";
        const state = submission
          ? (submission.status === "pending"
            ? (language === "bn" ? "পর্যালোচনাধীন" : "Under review")
            : submission.status === "approved"
              ? (language === "bn" ? "অনুমোদিত" : "Approved")
              : (language === "bn" ? "প্রত্যাখ্যাত — আবার জমা দিন" : "Rejected — submit again"))
          : "";
        return `<div class="task-row"><span class="task-description"><strong>${escapeText(language==="bn"?task.title_bn:task.title_en)}</strong><br>${escapeText(language==="bn"?task.instructions_bn:task.instructions_en)}<br>+${task.reward_coins} E-Coins${state?`<br><small>${escapeText(state)}${submission.admin_note?`: ${escapeText(submission.admin_note)}`:""}</small>`:""}</span><div class="task-proof"><textarea data-task-evidence="${escapeText(task.task_key)}" rows="2" maxlength="2000" placeholder="${language==="bn"?"কাজের প্রমাণ লিখুন বা লিংক দিন":"Describe the proof or paste a link"}" aria-label="${language==="bn"?"কাজের প্রমাণ":"Task proof"}" ${locked?"hidden":""}></textarea><button class="button button-outline" type="button" data-task-key="${escapeText(task.task_key)}" ${locked?"hidden":""}>${language==="bn"?"প্রমাণ জমা দিন":"Submit proof"}</button></div></div>`;
      }).join("");
      taskList.querySelectorAll("[data-task-key]").forEach((button) => {
        button.addEventListener("click", () => submitDailyTask(button.dataset.taskKey, button));
      });
    }

    const { data: payouts, error: payoutError } = await supabaseClient
      .from("payout_requests")
      .select("request_id,payment_method,account_masked,coin_amount,bdt_amount,status,admin_note,requested_at")
      .eq("user_id",session.user.id)
      .order("requested_at",{ascending:false})
      .limit(20);
    const payoutList = document.querySelector("#payout-history-list");
    if (payoutError || !payouts?.length) {
      payoutList.innerHTML = `<p class="empty-state">${language==="bn"?"কোনো পেআউট অনুরোধ নেই।":"No payout requests."}</p>`;
    } else {
      payoutList.innerHTML = payouts.map((item) => {
        const date = new Date(item.requested_at);
        const label = Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString(language==="bn"?"bn-BD":"en-US");
        return `<div class="payout-row"><span><strong>${escapeText(item.request_id)}</strong><br>${escapeText(item.payment_method)} · ${escapeText(item.account_masked)}<br>${escapeText(item.admin_note||"")}</span><span>${item.status}<br>${item.bdt_amount} BDT<br>${label}</span></div>`;
      }).join("");
    }
  }

  async function loadAdminReview(session) {
    const section = document.querySelector("#admin-review");
    if (!supabaseClient || !session) {
      section.hidden = true;
      return;
    }

    const { data: isAdmin, error: accessError } = await supabaseClient.rpc("is_admin");
    if (accessError) {
      console.error("Could not verify admin access:", accessError);
      section.hidden = true;
      return;
    }
    if (isAdmin !== true) {
      section.hidden = true;
      return;
    }
    section.hidden = false;

    const [payoutResult, taskResult, auditResult] = await Promise.all([
      supabaseClient.rpc("list_admin_payout_queue"),
      supabaseClient.rpc("list_admin_task_queue"),
      supabaseClient.from("admin_audit_logs")
        .select("action,entity_type,entity_id,details,created_at")
        .order("created_at", { ascending: false })
        .limit(20)
    ]);

    const payoutList = document.querySelector("#admin-payout-list");
    if (payoutResult.error) {
      console.error("Could not load the admin payout queue:", payoutResult.error);
      payoutList.innerHTML = `<p class="empty-state">${language==="bn"?"পেআউট কিউ লোড করা যায়নি।":"Could not load the payout queue."}</p>`;
    } else if (!payoutResult.data?.length) {
      payoutList.innerHTML = `<p class="empty-state">${language==="bn"?"কোনো পেন্ডিং পেআউট নেই।":"No pending payouts."}</p>`;
    } else {
      payoutList.innerHTML = payoutResult.data.map((item) => {
        const destination = item.destination
          ? escapeText(item.destination)
          : `${language==="bn"?"শুধু আংশিক নম্বর":"Masked only"}: ${escapeText(item.account_masked)}`;
        const paidAction = item.destination
          ? `<button class="button button-outline" type="button" data-payout-review="Paid" data-request-id="${escapeText(item.request_id)}">${language==="bn"?"পরিশোধিত":"Mark paid"}</button>`
          : "";
        return `<article class="admin-review-row"><div><strong>${escapeText(item.request_id)} · ${escapeText(item.user_name)} (${escapeText(item.public_id||"")})</strong><p>${escapeText(item.payment_method)} · ${destination} · ${item.coin_amount} E-Coins / ${item.bdt_amount} BDT</p></div><textarea rows="2" maxlength="2000" data-payout-note="${escapeText(item.request_id)}" placeholder="${language==="bn"?"অ্যাডমিন নোট":"Admin note"}"></textarea><input type="text" maxlength="100" data-payout-reference="${escapeText(item.request_id)}" placeholder="${language==="bn"?"পেমেন্ট রেফারেন্স":"Payment reference"}" ${item.destination?"":"hidden"}><div class="admin-review-actions">${paidAction}<button class="button button-outline" type="button" data-payout-review="Rejected" data-request-id="${escapeText(item.request_id)}">${language==="bn"?"প্রত্যাখ্যান":"Reject"}</button></div></article>`;
      }).join("");
      payoutList.querySelectorAll("[data-payout-review]").forEach((button) => {
        button.addEventListener("click", () => reviewPayout(button));
      });
    }

    const taskList = document.querySelector("#admin-task-list");
    if (taskResult.error) {
      console.error("Could not load the admin task queue:", taskResult.error);
      taskList.innerHTML = `<p class="empty-state">${language==="bn"?"টাস্ক কিউ লোড করা যায়নি।":"Could not load the task queue."}</p>`;
    } else if (!taskResult.data?.length) {
      taskList.innerHTML = `<p class="empty-state">${language==="bn"?"কোনো পেন্ডিং টাস্ক নেই।":"No pending task proofs."}</p>`;
    } else {
      taskList.innerHTML = taskResult.data.map((item) => `<article class="admin-review-row"><div><strong>${escapeText(item.user_name)} (${escapeText(item.public_id||"")}) · ${escapeText(item.task_title)}</strong><p>${escapeText(item.task_date)} · ${item.reward_coins} E-Coins</p><p class="admin-evidence">${escapeText(item.evidence)}</p></div><textarea rows="2" maxlength="2000" data-task-note="${item.completion_id}" placeholder="${language==="bn"?"অ্যাডমিন নোট":"Admin note"}"></textarea><div class="admin-review-actions"><button class="button button-outline" type="button" data-task-review="approved" data-completion-id="${item.completion_id}">${language==="bn"?"অনুমোদন":"Approve"}</button><button class="button button-outline" type="button" data-task-review="rejected" data-completion-id="${item.completion_id}">${language==="bn"?"প্রত্যাখ্যান":"Reject"}</button></div></article>`).join("");
      taskList.querySelectorAll("[data-task-review]").forEach((button) => {
        button.addEventListener("click", () => reviewTask(button));
      });
    }

    const auditList = document.querySelector("#admin-audit-list");
    if (auditResult.error) {
      console.error("Could not load the admin audit log:", auditResult.error);
      auditList.innerHTML = `<p class="empty-state">${language==="bn"?"অডিট লগ লোড করা যায়নি।":"Could not load the audit log."}</p>`;
    } else if (!auditResult.data?.length) {
      auditList.innerHTML = `<p class="empty-state">${language==="bn"?"এখনো কোনো অ্যাডমিন রিভিউ নেই।":"No admin reviews yet."}</p>`;
    } else {
      auditList.innerHTML = auditResult.data.map((item) => {
        const date = new Date(item.created_at);
        const dateLabel = Number.isNaN(date.getTime()) ? "" : date.toLocaleString(language==="bn"?"bn-BD":"en-US");
        return `<div class="ledger-row"><span><strong>${escapeText(item.action)}</strong><br>${escapeText(item.entity_type)} · ${escapeText(item.entity_id)}<br>${escapeText(JSON.stringify(item.details))}</span><span>${dateLabel}</span></div>`;
      }).join("");
    }
  }

  async function reviewPayout(button) {
    const row = button.closest(".admin-review-row");
    const requestId = button.dataset.requestId;
    const status = button.dataset.payoutReview;
    const note = row.querySelector("[data-payout-note]").value.trim();
    const referenceInput = row.querySelector("[data-payout-reference]");
    const reference = referenceInput.value.trim();
    if (status === "Paid" && !reference) {
      referenceInput.focus();
      showMessage(language==="bn"?"পরিশোধিত হিসেবে চিহ্নিত করতে পেমেন্ট রেফারেন্স দিন।":"Enter a payment reference before marking this payout paid.","warning");
      return;
    }
    button.disabled = true;
    try {
      const { error } = await supabaseClient.rpc("review_payout", {
        p_request_id: requestId,
        p_status: status,
        p_admin_note: note || null,
        p_payment_reference: reference || null
      });
      if (error) throw error;
      showAdminMessage(language==="bn"?"পেআউট পর্যালোচনা সংরক্ষিত হয়েছে।":"Payout review saved.","success");
      await Promise.all([loadAdminReview(currentSession), loadPhase4Data(currentSession)]);
    } catch (error) {
      showAdminMessage(describeError(error), "error");
    } finally {
      button.disabled = false;
    }
  }

  async function reviewTask(button) {
    const completionId = Number(button.dataset.completionId);
    const status = button.dataset.taskReview;
    const note = button.closest(".admin-review-row").querySelector(`[data-task-note="${completionId}"]`).value.trim();
    button.disabled = true;
    try {
      const { error } = await supabaseClient.rpc("review_daily_task", {
        p_completion_id: completionId,
        p_status: status,
        p_admin_note: note || null
      });
      if (error) throw error;
      showAdminMessage(language==="bn"?"টাস্ক পর্যালোচনা সংরক্ষিত হয়েছে।":"Task review saved.","success");
      await Promise.all([loadAdminReview(currentSession), loadPhase4Data(currentSession)]);
    } catch (error) {
      showAdminMessage(describeError(error), "error");
    } finally {
      button.disabled = false;
    }
  }

  async function submitDailyTask(taskKey, button) {
    if (!supabaseClient || !currentSession) return;
    const evidence = button.closest(".task-row").querySelector("[data-task-evidence]").value.trim();
    const evidenceInput = button.closest(".task-row").querySelector("[data-task-evidence]");
    if (!evidence || evidence.length > 2000) {
      evidenceInput.focus();
      showMessage(language === "bn" ? "জমা দেওয়ার আগে কাজের প্রমাণ লিখুন।" : "Provide task proof before submitting.", "warning");
      return;
    }
    button.disabled=true;
    try {
      const { error } = await supabaseClient.rpc("submit_daily_task",{p_task_key:taskKey,p_evidence:evidence});
      if (error) throw error;
      showMessage(language==="bn"
        ? "প্রমাণ জমা হয়েছে। অনুমোদনের পর E-Coins যোগ হবে।"
        : "Proof submitted. E-Coins are added after approval.", "success");
      await loadPhase4Data(currentSession);
      await loadDashboardData(currentSession);
    } catch (error) {
      showMessage(describeError(error),"error");
    } finally {
      button.disabled=false;
    }
  }

  function escapeText(value) {
    const element = document.createElement("div");
    element.textContent = String(value ?? "");
    return element.innerHTML;
  }

  function showPayoutMessage(message, kind) {
    const element=document.querySelector("#payout-message");
    element.textContent=message;
    element.dataset.kind=kind;
    element.hidden=false;
  }

  function showAdminMessage(message, kind) {
    const element = document.querySelector("#admin-review-message");
    element.textContent = message;
    element.dataset.kind = kind;
    element.hidden = false;
  }

  async function submitAuth(event) {
    event.preventDefault();
    clearMessage();
    clearFieldErrors(authForm);
    const client = configured();
    if (!client) return;

    const emailInput = authForm.elements.namedItem("email");
    const passwordInput = authForm.elements.namedItem("password");
    const confirmInput = authForm.elements.namedItem("password_confirm");
    const fullName = authForm.elements.namedItem("full_name").value.trim();
    const mobile = authForm.elements.namedItem("mobile_number").value.trim();
    const referralCode = authForm.elements.namedItem("referral_code").value.trim();
    const email = emailInput.value.trim();
    const password = passwordInput.value;
    const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 254;

    const validations = [];
    if (authMode !== "recovery") {
      validations.push(["email", emailValid, language === "bn" ? "সঠিক ইমেইল ঠিকানা লিখুন।" : "Enter a valid email address."]);
    }
    if (authMode === "register") {
      validations.push(["full_name", fullName.length >= 2 && fullName.length <= 100, language === "bn" ? "পূর্ণ নাম ২–১০০ অক্ষরের মধ্যে লিখুন।" : "Enter a full name between 2 and 100 characters."]);
      validations.push(["mobile_number", /^01[3-9]\d{8}$/.test(mobile), language === "bn" ? "১১ সংখ্যার সঠিক বাংলাদেশি মোবাইল নম্বর লিখুন।" : "Enter a valid 11-digit Bangladesh mobile number."]);
      validations.push(["referral_code", /^[A-Za-z0-9]{0,16}$/.test(referralCode), language === "bn" ? "রেফারেল কোডে শুধু অক্ষর ও সংখ্যা থাকতে পারে।" : "Referral codes may contain only letters and numbers."]);
    }
    if (authMode === "login" || authMode === "register") {
      validations.push(["password", password.length >= 8 && password.length <= 128, language === "bn" ? "পাসওয়ার্ড ৮–১২৮ অক্ষরের হতে হবে।" : "Password must be 8–128 characters."]);
    }
    if (authMode === "register" || authMode === "recovery") {
      validations.push(["password_confirm", confirmInput.value === password && password.length >= 8, language === "bn" ? "পাসওয়ার্ড দুটি মিলছে না বা খুব ছোট।" : "Passwords do not match or are too short."]);
    }
    if (!validateFields(authForm, validations)) return;

    submitButton.disabled = true;
    try {
      if (authMode === "register") {
        const { data, error } = await client.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: new URL(window.location.pathname, window.location.origin).toString(),
            data: { full_name: fullName, mobile_number: mobile, referral_code: referralCode || null }
          }
        });
        if (error) throw error;
        if (data.session) {
          renderSession(data.session);
          showMessage(language === "bn" ? "অ্যাকাউন্ট তৈরি হয়েছে। আপনার ইমেইল যাচাই করুন।" : "Account created. Please verify your email.", "success");
        } else {
          authMode = "login";
          renderAuthMode();
          showMessage(language === "bn"
            ? "নিবন্ধন অনুরোধ পেয়েছি। লগইনের আগে আপনার ইনবক্সে পাঠানো যাচাই লিংকে ক্লিক করুন।"
            : "Registration received. Click the verification link sent to your inbox before logging in.", "success");
        }
      } else if (authMode === "login") {
        const { data, error } = await client.auth.signInWithPassword({ email, password });
        if (error) throw error;
        if (!data.user.email_confirmed_at) {
          await client.auth.signOut();
          showMessage(language === "bn" ? "লগইন করার আগে ইমেইল যাচাই করুন।" : "Verify your email before logging in.", "warning");
          return;
        }
        renderSession(data.session);
        showMessage(language === "bn" ? "সফলভাবে লগইন হয়েছে।" : "You are signed in.", "success");
      } else if (authMode === "reset") {
        const { error } = await client.auth.resetPasswordForEmail(email, {
          redirectTo: new URL(window.location.pathname, window.location.origin).toString()
        });
        if (error) throw error;
        authMode = "login";
        renderAuthMode();
        showMessage(language === "bn" ? "যদি এই ইমেইলে অ্যাকাউন্ট থাকে, পাসওয়ার্ড রিসেটের নির্দেশ পাঠানো হয়েছে।" : "If an account exists for this email, password reset instructions have been sent.", "success");
      } else if (authMode === "recovery") {
        const { error } = await client.auth.updateUser({ password });
        if (error) throw error;
        const { error: signOutError } = await client.auth.signOut();
        if (signOutError) throw signOutError;
        passwordRecovery = false;
        authMode = "login";
        renderSession(null);
        renderAuthMode();
        showMessage(language === "bn" ? "পাসওয়ার্ড পরিবর্তন হয়েছে। এখন নতুন পাসওয়ার্ড দিয়ে লগইন করুন।" : "Password updated. Log in with your new password.", "success");
      }
    } catch (error) {
      showMessage(describeError(error), "error");
    } finally {
      submitButton.disabled = false;
      passwordInput.value = "";
      confirmInput.value = "";
    }
  }

  async function updateProfile(event) {
    event.preventDefault();
    clearMessage();
    clearFieldErrors(profileForm);
    const client = configured();
    if (!client || !currentSession) return;
    const nameInput = profileForm.elements.namedItem("profile_full_name");
    const mobileInput = profileForm.elements.namedItem("profile_mobile_number");
    const languageInput = profileForm.elements.namedItem("profile_language");
    const notificationsInput = profileForm.elements.namedItem("profile_notifications");
    const privateInput = profileForm.elements.namedItem("profile_private");
    const name = nameInput.value.trim();
    const mobile = mobileInput.value.trim();
    const valid = validateFields(profileForm, [
      ["profile_full_name", name.length >= 2 && name.length <= 100, language === "bn" ? "পূর্ণ নাম ২–১০০ অক্ষরের মধ্যে লিখুন।" : "Enter a full name between 2 and 100 characters."],
      ["profile_mobile_number", /^01[3-9]\d{8}$/.test(mobile), language === "bn" ? "১১ সংখ্যার সঠিক বাংলাদেশি মোবাইল নম্বর লিখুন।" : "Enter a valid 11-digit Bangladesh mobile number."]
    ]);
    if (!valid) return;
    const saveButton = profileForm.querySelector('button[type="submit"]');
    saveButton.disabled = true;
    try {
      const { error } = await client.from("user_profiles")
        .update({
          full_name: name,
          mobile_number: mobile,
          language: languageInput.value,
          notifications_enabled: notificationsInput.checked,
          private_profile: privateInput.checked
        })
        .eq("id", currentSession.user.id);
      if (error) throw error;
      if (languageInput.value !== language) {
        language = languageInput.value;
        savePreference("earnify-language", language);
        applyLanguage();
      }
      showMessage(language === "bn" ? "প্রোফাইল সংরক্ষণ হয়েছে।" : "Profile saved.", "success");
      await loadProfile(currentSession);
    } catch (error) {
      showMessage(describeError(error), "error");
    } finally {
      saveButton.disabled = false;
    }
  }

  async function signOut() {
    const client = configured();
    if (!client) return;
    const button = document.querySelector("#sign-out");
    button.disabled = true;
    try {
      const { error } = await client.auth.signOut();
      if (error) throw error;
      renderSession(null);
      authMode = "login";
      clearMessage();
      renderAuthMode();
      dialog.close();
    } catch (error) {
      showMessage(describeError(error), "error");
    } finally {
      button.disabled = false;
    }
  }

  languageButton.addEventListener("click", () => {
    language = language === "bn" ? "en" : "bn";
    savePreference("earnify-language", language);
    applyLanguage();
  });

  themeButton.addEventListener("click", () => {
    theme = theme === "dark" ? "light" : "dark";
    savePreference("earnify-theme", theme);
    applyTheme();
  });

  menuButton.addEventListener("click", () => {
    const isExpanded = menuButton.getAttribute("aria-expanded") === "true";
    menuButton.setAttribute("aria-expanded", String(!isExpanded));
    menuButton.setAttribute("aria-label", language === "bn"
      ? (isExpanded ? "মেনু খুলুন" : "মেনু বন্ধ করুন")
      : (isExpanded ? "Open menu" : "Close menu"));
    mobileMenu.hidden = isExpanded;
    menuButton.firstElementChild.textContent = isExpanded ? "☰" : "×";
  });

  mobileMenu.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      mobileMenu.hidden = true;
      menuButton.setAttribute("aria-expanded", "false");
      menuButton.firstElementChild.textContent = "☰";
    });
  });

  document.querySelectorAll("[data-auth]").forEach((button) => {
    button.addEventListener("click", () => {
      mobileMenu.hidden = true;
      menuButton.setAttribute("aria-expanded", "false");
      menuButton.firstElementChild.textContent = "☰";
      openAccount(button.dataset.auth);
    });
  });

  document.querySelector("#tab-login").addEventListener("click", () => {
    authMode = "login"; clearMessage(); clearFieldErrors(authForm); renderAuthMode();
  });
  document.querySelector("#tab-register").addEventListener("click", () => {
    authMode = "register"; clearMessage(); clearFieldErrors(authForm); renderAuthMode();
  });
  document.querySelector("#forgot-password").addEventListener("click", () => {
    authMode = "reset"; clearMessage(); clearFieldErrors(authForm); renderAuthMode();
    authForm.elements.namedItem("email").focus();
  });
  authForm.addEventListener("submit", submitAuth);
  profileForm.addEventListener("submit", updateProfile);
  document.querySelector("#sign-out").addEventListener("click", signOut);

  notificationToggle.addEventListener("click", () => {
    notificationPanel.hidden = !notificationPanel.hidden;
  });
  document.querySelector("#dashboard-notifications").addEventListener("click", () => {
    notificationPanel.hidden = !notificationPanel.hidden;
  });
  document.querySelector("#mark-all-read").addEventListener("click", async () => {
    if (!supabaseClient || !currentSession) return;
    const unread = document.querySelectorAll(".notification-item");
    if (!unread.length) return;
    const ids = Array.from(unread).map((item) => Number(item.dataset.notificationId)).filter(Number.isFinite);
    const { error } = await supabaseClient
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .in("id", ids);
    if (error) {
      showMessage(describeError(error), "error");
      return;
    }
    await loadDashboardData(currentSession);
  });
  document.querySelector('[name="coin_amount"]').addEventListener("input",(event)=>{
    const amount=Number(event.target.value);
    const estimate=document.querySelector("#payout-estimate");
    if (!Number.isInteger(amount)||amount<0) {
      estimate.textContent=language==="bn"
        ?"প্রয়োজন: সর্বনিম্ন ১০০০ কয়েন (১০০ কয়েন = ১ টাকা)।"
        :"Required: minimum 1,000 coins (100 coins = 1 BDT).";
      return;
    }
    estimate.textContent=language==="bn"
      ?`আনুমানিক পরিমাণ: ${(amount/100).toFixed(2)} টাকা`
      :`Estimated amount: ${(amount/100).toFixed(2)} BDT`;
  });

  document.querySelector("#daily-checkin-button").addEventListener("click", async (event) => {
    if (!supabaseClient || !currentSession) return;
    const button=event.currentTarget;
    button.disabled=true;
    try {
      const { data,error } = await supabaseClient.rpc("daily_checkin",{p_idempotency_key:null});
      if (error) throw error;
      showMessage(language==="bn"
        ? `চেক-ইন সফল। ${data.reward} E-Coins যোগ হয়েছে।`
        : `Check-in complete. ${data.reward} E-Coins were added.`, "success");
      await loadPhase4Data(currentSession);
      await loadDashboardData(currentSession);
    } catch (error) {
      showMessage(describeError(error),"error");
    } finally {
      button.disabled=false;
    }
  });

  document.querySelector("#payout-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form=event.currentTarget;
    const account=form.elements.namedItem("account_number");
    const coins=form.elements.namedItem("coin_amount");
    const method=form.elements.namedItem("payment_method").value;
    const accountError=account.closest(".auth-field").querySelector(".field-error");
    const coinError=coins.closest(".auth-field").querySelector(".field-error");
    const digits=account.value.replace(/[^0-9]/g,"");
    const amount=Number(coins.value);
    accountError.textContent=digits.length===11?"":(language==="bn"?"১১ সংখ্যার অ্যাকাউন্ট নম্বর দিন।":"Enter an 11-digit account number.");
    coinError.textContent=Number.isInteger(amount)&&amount>=1000&&amount%100===0?"":(language==="bn"?"সর্বনিম্ন ১০০০ এবং ১০০-এর গুণিতক দিন।":"Use at least 1,000 coins in multiples of 100.");
    account.setAttribute("aria-invalid",digits.length===11?"false":"true");
    coins.setAttribute("aria-invalid",Number.isInteger(amount)&&amount>=1000&&amount%100===0?"false":"true");
    if (!digits.length || digits.length!==11 || !Number.isInteger(amount)||amount<1000||amount%100!==0) {
      (digits.length===11?coins:account).focus();
      return;
    }
    if (!supabaseClient || !currentSession) {
      showPayoutMessage(language==="bn"?"লগইন করা প্রয়োজন।":"Please sign in first.","warning");
      return;
    }
    const submit=form.querySelector('button[type="submit"]');
    submit.disabled=true;
    try {
      const { data,error }=await supabaseClient.rpc("request_payout",{
        p_payment_method:method,
        p_account:digits,
        p_coin_amount:amount
      });
      if (error) throw error;
      showPayoutMessage(language==="bn"
        ? `${data.request_id}: Pending review। ${data.coin_amount} কয়েন সংরক্ষিত।`
        : `${data.request_id}: Pending review. ${data.coin_amount} coins reserved.`,"success");
      form.reset();
      await loadPhase4Data(currentSession);
      await loadDashboardData(currentSession);
    } catch (error) {
      showPayoutMessage(describeError(error),"error");
    } finally {
      submit.disabled=false;
    }
  });
  document.querySelectorAll("[data-phase-action]").forEach((button) => {
    button.addEventListener("click", () => {
      const action=button.dataset.phaseAction;
      if (action==="withdraw"||action==="wallet") {
        document.querySelector("#payouts").scrollIntoView({behavior:"smooth",block:"start"});
      } else if (action==="earn"||action==="checkin"||action==="tasks") {
        document.querySelector("#earn-coins").scrollIntoView({behavior:"smooth",block:"start"});
      } else {
        showMessage(language==="bn"
          ? "এই সুবিধাটি পরবর্তী ধাপে যুক্ত হবে।"
          : "This feature will be enabled in a later phase.", "info");
      }
    });
  });

  function dismissDialog() {
    if (typeof dialog.close === "function" && dialog.open) dialog.close();
    else dialog.removeAttribute("open");
    if (previousFocus && typeof previousFocus.focus === "function") previousFocus.focus();
  }

  closeDialog.addEventListener("click", dismissDialog);
  okayButton.addEventListener("click", dismissDialog);
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dismissDialog();
  });
  dialog.addEventListener("close", () => {
    if (passwordRecovery) {
      const url = new URL(window.location.href);
      url.hash = "";
      url.searchParams.delete("code");
      window.history.replaceState({}, "", url.toString());
    }
  });

  applyLanguage();
  applyTheme();
  document.querySelector("#dialog-message").textContent = language === "bn"
    ? "ইমেইল দিয়ে নিবন্ধন বা লগইন করুন।"
    : "Register or log in with your email.";

  const client = getClient();
  if (client) {
    client.auth.onAuthStateChange((event, session) => {
      currentSession = session;
      renderSession(session);
      if (event === "PASSWORD_RECOVERY") {
        passwordRecovery = true;
        authMode = "recovery";
        openAccount("login");
        showMessage(language === "bn" ? "নতুন পাসওয়ার্ড সেট করুন।" : "Set a new password.", "info");
      } else if (event === "SIGNED_OUT") {
        passwordRecovery = false;
        renderSession(null);
      }
    });
    client.auth.getSession().then(({ data, error }) => {
      if (error) {
        console.error("Could not restore the Earnify session:", error);
        return;
      }
      renderSession(data.session);
      if (window.location.hash.includes("type=recovery")) {
        passwordRecovery = true;
        authMode = "recovery";
        openAccount("login");
        showMessage(language === "bn" ? "নতুন পাসওয়ার্ড সেট করুন।" : "Set a new password.", "info");
      }
    }).catch((error) => console.error("Could not restore the Earnify session:", error));
  }
})();
