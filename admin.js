"use strict";

(() => {
  const SESSION_KEY = "church4all_admin_session";
  const BROWSER_NOTIF_KEY = "church4all_browser_birthday_alerts";

  const state = {
    session: null,
    members: [],
    rsvps: [],
    eventRegistrations: [],
    knownEvents: [],
    birthdays: {
      todayYmd: "",
      today: [],
      upcoming7: [],
      upcoming: [],
      notifications: [],
      unreadCount: 0,
    },
    activeTab: "birthdays",
  };

  // DOM Elements
  const loginView = document.getElementById("login-view");
  const dashboardView = document.getElementById("dashboard-view");
  const loginForm = document.getElementById("admin-login-form");
  const loginError = document.getElementById("login-error");
  const loginSubmitBtn = document.getElementById("login-submit-btn");
  const togglePasswordBtn = document.getElementById("toggle-password-btn");
  const passwordInput = document.getElementById("login-password");

  const adminUserPill = document.getElementById("admin-user-pill");
  const bellBtn = document.getElementById("notification-bell-btn");
  const bellBadge = document.getElementById("bell-badge");
  const signOutBtn = document.getElementById("sign-out-btn");

  const toastBanner = document.getElementById("toast-banner");
  const memberModal = document.getElementById("member-modal");
  const memberForm = document.getElementById("member-form");
  const memberModalTitle = document.getElementById("member-modal-title");

  let toastTimer = null;
  function showToast(message) {
    toastBanner.textContent = message;
    toastBanner.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastBanner.classList.add("hidden");
    }, 4200);
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function loadSession() {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function saveSession(session) {
    state.session = session;
    if (session) {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } else {
      sessionStorage.removeItem(SESSION_KEY);
    }
  }

  async function refreshSessionToken() {
    if (!state.session || !state.session.refreshToken) return false;
    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "refresh",
          refreshToken: state.session.refreshToken,
        }),
      });
      if (!res.ok) return false;
      const data = await res.json();
      saveSession(data);
      return true;
    } catch {
      return false;
    }
  }

  async function apiFetch(path, options = {}, retried = false) {
    const headers = { ...(options.headers || {}) };
    if (options.body && !headers["Content-Type"]) {
      headers["Content-Type"] = "application/json";
    }
    if (state.session && state.session.accessToken) {
      headers.Authorization = `Bearer ${state.session.accessToken}`;
    }

    const res = await fetch(path, { ...options, headers });
    if (res.status === 401 && !retried && state.session?.refreshToken) {
      const refreshed = await refreshSessionToken();
      if (refreshed) {
        return apiFetch(path, options, true);
      }
      signOut("Your session expired. Please sign in again.");
      throw new Error("Session expired.");
    }

    const contentType = res.headers.get("content-type") || "";
    if (!res.ok) {
      const errData = contentType.includes("application/json")
        ? await res.json().catch(() => ({}))
        : {};
      throw new Error(errData.error || `Request failed (${res.status})`);
    }

    if (contentType.includes("text/csv")) {
      return res.text();
    }
    return res.json();
  }

  function setAuthenticatedUI(isAuthenticated) {
    loginView.classList.toggle("hidden", isAuthenticated);
    dashboardView.classList.toggle("hidden", !isAuthenticated);
    adminUserPill.classList.toggle("hidden", !isAuthenticated);
    bellBtn.classList.toggle("hidden", !isAuthenticated);
    signOutBtn.classList.toggle("hidden", !isAuthenticated);

    if (isAuthenticated && state.session?.admin) {
      adminUserPill.textContent = state.session.admin.fullName || state.session.admin.email;
    }
  }

  function signOut(errorMessage = "") {
    saveSession(null);
    setAuthenticatedUI(false);
    if (errorMessage) {
      loginError.textContent = errorMessage;
      loginError.classList.remove("hidden");
    } else {
      loginError.classList.add("hidden");
    }
  }

  function switchTab(tabName) {
    state.activeTab = tabName;
    document.querySelectorAll(".admin-tab").forEach((btn) => {
      const active = btn.dataset.tab === tabName;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", String(active));
    });
    document.getElementById("panel-birthdays").classList.toggle("hidden", tabName !== "birthdays");
    document.getElementById("panel-members").classList.toggle("hidden", tabName !== "members");
    document.getElementById("panel-rsvps").classList.toggle("hidden", tabName !== "rsvps");
    document.getElementById("panel-events").classList.toggle("hidden", tabName !== "events");
  }

  function formatServiceChoice(choice) {
    const map = {
      service: "Sunday Service",
      rsvp: "Counselling Session",
      volunteer: "Volunteer / Serve",
      other: "Other",
    };
    return map[choice] || choice;
  }

  function renderDashboard() {
    const { todayYmd, today, upcoming7, upcoming, notifications, unreadCount } = state.birthdays;

    // KPIs
    document.getElementById("kpi-members").textContent = String(state.members.length);
    const withDob = state.members.filter((m) => Boolean(m.date_of_birth)).length;
    document.getElementById("kpi-members-sub").textContent = `${withDob} with birthday recorded`;
    document.getElementById("kpi-bday-today").textContent = String(today.length);
    document.getElementById("kpi-today-date").textContent = todayYmd
      ? `Today: ${todayYmd} (Harare)`
      : "Harare Time (CAT)";
    document.getElementById("kpi-bday-week").textContent = String(upcoming7.length);
    const newRsvps = state.rsvps.filter((r) => r.status === "new").length;
    document.getElementById("kpi-rsvps-new").textContent = String(newRsvps);
    document.getElementById("kpi-rsvps-total").textContent = `${state.rsvps.length} total submissions`;

    const newEvents = state.eventRegistrations.filter((r) => r.status === "new").length;
    document.getElementById("kpi-events-new").textContent = String(newEvents);
    document.getElementById("kpi-events-total").textContent = `${state.eventRegistrations.length} total registrations`;

    // Counts & Bell Badge
    const alertBadgeTotal = Math.max(unreadCount, today.length);
    bellBadge.textContent = String(alertBadgeTotal);
    bellBadge.classList.toggle("hidden", alertBadgeTotal === 0);
    document.getElementById("tab-count-alerts").textContent = String(alertBadgeTotal);
    document.getElementById("tab-count-members").textContent = String(state.members.length);
    document.getElementById("tab-count-rsvps").textContent = String(state.rsvps.length);
    document.getElementById("tab-count-events").textContent = String(state.eventRegistrations.length);

    // Today's Birthday Spotlight Banner
    const banner = document.getElementById("today-birthday-banner");
    const todayListEl = document.getElementById("today-birthday-list");
    if (today.length > 0) {
      banner.classList.remove("hidden");
      todayListEl.innerHTML = today
        .map((m) => {
          const age = m.birthday.turningAge !== null ? `Turning ${m.birthday.turningAge}` : "Birthday";
          return `
            <div class="today-birthday-item">
              <div>
                <strong>${escapeHtml(m.full_name)}</strong><br>
                <span style="font-size:12px;color:#6b7280;">${escapeHtml(age)} &bull; ${escapeHtml(m.department || "General")} &bull; ${escapeHtml(m.phone)}</span>
              </div>
              <div class="row-actions">
                ${
                  m.birthday.whatsappUrl
                    ? `<a class="btn-sm btn-whatsapp" href="${escapeHtml(m.birthday.whatsappUrl)}" target="_blank" rel="noreferrer">WhatsApp Wish</a>`
                    : ""
                }
                <a class="btn-sm btn-ghost" href="tel:${escapeHtml(m.phone)}">Call</a>
              </div>
            </div>
          `;
        })
        .join("");
    } else {
      banner.classList.add("hidden");
      todayListEl.innerHTML = "";
    }

    // Upcoming Birthdays List
    const upcomingContainer = document.getElementById("upcoming-birthdays-container");
    const combinedUpcoming = [...today, ...upcoming];
    if (combinedUpcoming.length === 0) {
      upcomingContainer.innerHTML = `<div class="empty-state">No birthdays found in this window. Add members with dates of birth to track them here.</div>`;
    } else {
      upcomingContainer.innerHTML = `
        <div class="table-wrap">
          <table class="admin-table">
            <thead>
              <tr>
                <th>Member</th>
                <th>When</th>
                <th>Phone</th>
                <th>Quick Action</th>
              </tr>
            </thead>
            <tbody>
              ${combinedUpcoming
                .map((m) => {
                  const days = m.birthday.daysUntil;
                  const whenBadge =
                    days === 0
                      ? `<span class="badge badge-today">Today!</span>`
                      : days === 1
                        ? `<span class="badge badge-upcoming">Tomorrow</span>`
                        : `<span class="badge badge-upcoming">In ${days} days</span>`;
                  const ageText =
                    m.birthday.turningAge !== null ? `Turning ${m.birthday.turningAge}` : "";
                  return `
                    <tr>
                      <td>
                        <strong>${escapeHtml(m.full_name)}</strong><br>
                        <span style="font-size:12px;color:#6b7280;">${escapeHtml(m.department || "General")} ${ageText ? "• " + escapeHtml(ageText) : ""}</span>
                      </td>
                      <td>
                        ${whenBadge}<br>
                        <span style="font-size:12px;color:#6b7280;">${escapeHtml(m.birthday.nextBirthdayYmd)}</span>
                      </td>
                      <td>${escapeHtml(m.phone)}</td>
                      <td>
                        <div class="row-actions">
                          ${
                            m.birthday.whatsappUrl
                              ? `<a class="btn-sm btn-whatsapp" href="${escapeHtml(m.birthday.whatsappUrl)}" target="_blank" rel="noreferrer">WhatsApp Wish</a>`
                              : ""
                          }
                        </div>
                      </td>
                    </tr>
                  `;
                })
                .join("")}
            </tbody>
          </table>
        </div>
      `;
    }

    // Notification Log
    const logContainer = document.getElementById("notifications-log-container");
    if (!notifications || notifications.length === 0) {
      logContainer.innerHTML = `<div class="empty-state">No birthday alerts generated yet. Click <strong>Send Birthday Alerts</strong> above to run a check now.</div>`;
    } else {
      logContainer.innerHTML = notifications
        .map((n) => {
          const memberName = n.members?.full_name || "Member";
          const typeLabel = n.reminder_type === "today" ? "Birthday Today" : "7-Day Reminder";
          const emailStatus = n.email_sent
            ? "Email sent"
            : n.email_error
              ? `Email failed: ${n.email_error}`
              : "In-app alert";
          return `
            <div class="notif-card ${n.is_read ? "" : "is-unread"}">
              <div>
                <strong>${escapeHtml(memberName)}</strong>
                <span class="badge ${n.reminder_type === "today" ? "badge-today" : "badge-upcoming"}" style="margin-left:6px;">${escapeHtml(typeLabel)}</span>
                <div style="font-size:12px;color:#6b7280;margin-top:4px;">
                  Birthday: ${escapeHtml(n.birthday_date)} &bull; ${escapeHtml(emailStatus)}
                </div>
              </div>
              <div class="row-actions">
                ${
                  !n.is_read
                    ? `<button class="btn-sm btn-ghost" type="button" data-mark-read="${escapeHtml(n.id)}">Mark Read</button>`
                    : `<span style="font-size:11px;color:#6b7280;padding-top:6px;">Read</span>`
                }
              </div>
            </div>
          `;
        })
        .join("");
    }

    renderMembersTable();
    renderRsvpsTable();
    renderEventRegistrationsTable();
  }

  function renderMembersTable() {
    const tbody = document.getElementById("members-table-body");
    if (!state.members || state.members.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="empty-state">No member records match your filters. Click <strong>+ Add Member</strong> to add one manually.</td></tr>`;
      return;
    }

    tbody.innerHTML = state.members
      .map((m) => {
        const dobDisplay = m.date_of_birth ? escapeHtml(m.date_of_birth) : "—";
        let bdayBadge = "";
        if (m.birthday) {
          if (m.birthday.daysUntil === 0) {
            bdayBadge = `<div><span class="badge badge-today">Birthday Today!</span></div>`;
          } else if (m.birthday.daysUntil <= 7) {
            bdayBadge = `<div><span class="badge badge-upcoming">In ${m.birthday.daysUntil}d</span></div>`;
          }
        }
        return `
          <tr>
            <td>
              <strong>${escapeHtml(m.full_name)}</strong>
              ${m.notes ? `<div style="font-size:12px;color:#6b7280;max-width:240px;">${escapeHtml(m.notes)}</div>` : ""}
            </td>
            <td>${dobDisplay}${bdayBadge}</td>
            <td>
              <a href="tel:${escapeHtml(m.phone)}" style="font-weight:600;">${escapeHtml(m.phone)}</a>
              ${m.email ? `<div style="font-size:12px;color:#6b7280;">${escapeHtml(m.email)}</div>` : ""}
            </td>
            <td>
              <div>${escapeHtml(m.city_area || "—")}</div>
              <div style="font-size:12px;color:#6b7280;">${escapeHtml(m.department || "General")}</div>
            </td>
            <td><span class="badge badge-${escapeHtml(m.membership_status)}">${escapeHtml(m.membership_status)}</span></td>
            <td>
              <div class="row-actions">
                <button class="btn-sm btn-ghost" type="button" data-edit-member="${escapeHtml(m.id)}">Edit</button>
                ${
                  m.whatsappUrl
                    ? `<a class="btn-sm btn-whatsapp" href="${escapeHtml(m.whatsappUrl)}" target="_blank" rel="noreferrer">Wish</a>`
                    : ""
                }
                <button class="btn-sm btn-danger" type="button" data-delete-member="${escapeHtml(m.id)}">Delete</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join("");
  }

  function renderRsvpsTable() {
    const tbody = document.getElementById("rsvps-table-body");
    if (!state.rsvps || state.rsvps.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="empty-state">No RSVP submissions yet.</td></tr>`;
      return;
    }

    tbody.innerHTML = state.rsvps
      .map((r) => {
        const created = r.created_at ? String(r.created_at).slice(0, 10) : "—";
        const isEventRegistration =
          typeof r.notes === "string" && r.notes.startsWith("Event Registration: ");
        const choiceLabel = isEventRegistration
          ? "Event Registration"
          : formatServiceChoice(r.service_choice);
        const digits = String(r.phone || "").replace(/[^\d]/g, "");
        const waReply = digits
          ? `https://wa.me/${digits}?text=${encodeURIComponent(
              `Hello ${r.full_name}! Thank you for reaching out to Church4All Zimbabwe. We look forward to welcoming you!`
            )}`
          : "";

        return `
          <tr>
            <td style="white-space:nowrap;">${escapeHtml(created)}</td>
            <td>
              <strong>${escapeHtml(r.full_name)}</strong>
              ${r.date_of_birth ? `<div style="font-size:12px;color:#6b7280;">DOB: ${escapeHtml(r.date_of_birth)}</div>` : ""}
              ${r.city_area ? `<div style="font-size:12px;color:#6b7280;">Area: ${escapeHtml(r.city_area)}</div>` : ""}
            </td>
            <td>
              <a href="tel:${escapeHtml(r.phone)}" style="font-weight:600;">${escapeHtml(r.phone)}</a>
              ${r.email ? `<div style="font-size:12px;color:#6b7280;">${escapeHtml(r.email)}</div>` : ""}
            </td>
            <td>
              <strong>${escapeHtml(choiceLabel)}</strong>
              ${r.referral_source ? `<div style="font-size:12px;color:#6b7280;">Referral: ${escapeHtml(r.referral_source)}</div>` : ""}
              ${r.notes ? `<div style="font-size:12px;color:#6b7280;max-width:260px;">${escapeHtml(r.notes)}</div>` : ""}
            </td>
            <td>
              <select class="admin-select" data-rsvp-status="${escapeHtml(r.id)}" aria-label="RSVP status for ${escapeHtml(r.full_name)}">
                <option value="new" ${r.status === "new" ? "selected" : ""}>New</option>
                <option value="contacted" ${r.status === "contacted" ? "selected" : ""}>Contacted</option>
                <option value="attended" ${r.status === "attended" ? "selected" : ""}>Attended</option>
                <option value="archived" ${r.status === "archived" ? "selected" : ""}>Archived</option>
              </select>
            </td>
            <td>
              <div class="row-actions">
                ${
                  waReply
                    ? `<a class="btn-sm btn-whatsapp" href="${escapeHtml(waReply)}" target="_blank" rel="noreferrer">WhatsApp</a>`
                    : ""
                }
                <button class="btn-sm btn-danger" type="button" data-delete-rsvp="${escapeHtml(r.id)}">Delete</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join("");
  }

  function updateEventFilterOptions() {
    const select = document.getElementById("event-name-filter");
    if (!select) return;
    const current = select.value || "all";
    const names = Array.from(new Set(state.knownEvents)).sort((a, b) => a.localeCompare(b));
    select.innerHTML = `<option value="all">All Events</option>${names
      .map((name) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`)
      .join("")}`;
    select.value = names.includes(current) ? current : "all";
  }

  function renderEventRegistrationsTable() {
    const tbody = document.getElementById("events-table-body");
    if (!tbody) return;
    if (!state.eventRegistrations || state.eventRegistrations.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="empty-state">No event registrations yet.</td></tr>`;
      return;
    }

    tbody.innerHTML = state.eventRegistrations
      .map((r) => {
        const created = r.created_at ? String(r.created_at).slice(0, 10) : "—";
        const digits = String(r.phone || "").replace(/[^\d]/g, "");
        const waReply = digits
          ? `https://wa.me/${digits}?text=${encodeURIComponent(
              `Hello ${r.full_name}! Thank you for registering for ${r.event_name} with Church4All Zimbabwe. We look forward to welcoming you!`
            )}`
          : "";

        return `
          <tr>
            <td style="white-space:nowrap;">${escapeHtml(created)}</td>
            <td>
              <strong>${escapeHtml(r.full_name)}</strong>
              ${r.date_of_birth ? `<div style="font-size:12px;color:#6b7280;">DOB: ${escapeHtml(r.date_of_birth)}</div>` : ""}
              ${r.city_area ? `<div style="font-size:12px;color:#6b7280;">Area: ${escapeHtml(r.city_area)}</div>` : ""}
            </td>
            <td>
              <a href="tel:${escapeHtml(r.phone)}" style="font-weight:600;">${escapeHtml(r.phone)}</a>
              ${r.email ? `<div style="font-size:12px;color:#6b7280;">${escapeHtml(r.email)}</div>` : ""}
            </td>
            <td>
              <strong>${escapeHtml(r.event_name)}</strong>
              ${r.referral_source ? `<div style="font-size:12px;color:#6b7280;">Referral: ${escapeHtml(r.referral_source)}</div>` : ""}
              ${r.notes ? `<div style="font-size:12px;color:#6b7280;max-width:260px;">${escapeHtml(r.notes)}</div>` : ""}
            </td>
            <td>
              <select class="admin-select" data-event-reg-status="${escapeHtml(r.id)}" aria-label="Registration status for ${escapeHtml(r.full_name)}">
                <option value="new" ${r.status === "new" ? "selected" : ""}>New</option>
                <option value="contacted" ${r.status === "contacted" ? "selected" : ""}>Contacted</option>
                <option value="attended" ${r.status === "attended" ? "selected" : ""}>Attended</option>
                <option value="archived" ${r.status === "archived" ? "selected" : ""}>Archived</option>
              </select>
            </td>
            <td>
              <div class="row-actions">
                ${
                  waReply
                    ? `<a class="btn-sm btn-whatsapp" href="${escapeHtml(waReply)}" target="_blank" rel="noreferrer">WhatsApp</a>`
                    : ""
                }
                <button class="btn-sm btn-danger" type="button" data-delete-event-reg="${escapeHtml(r.id)}">Delete</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join("");
  }

  function buildMembersQueryString() {
    const params = new URLSearchParams();
    const search = document.getElementById("member-search-input").value.trim();
    const status = document.getElementById("member-status-filter").value;
    const dept = document.getElementById("member-dept-filter").value;
    const month = document.getElementById("member-month-filter").value;
    if (search) params.set("search", search);
    if (status && status !== "all") params.set("status", status);
    if (dept && dept !== "all") params.set("department", dept);
    if (month && month !== "0") params.set("birthMonth", month);
    const qs = params.toString();
    return qs ? `?${qs}` : "";
  }

  async function fetchMembers() {
    const data = await apiFetch(`/api/members${buildMembersQueryString()}`);
    state.members = data.members || [];
    renderMembersTable();
    document.getElementById("kpi-members").textContent = String(state.members.length);
    document.getElementById("tab-count-members").textContent = String(state.members.length);
  }

  async function fetchRsvps() {
    const status = document.getElementById("rsvp-status-filter").value;
    const qs = status && status !== "all" ? `?status=${encodeURIComponent(status)}` : "";
    const data = await apiFetch(`/api/rsvps${qs}`);
    state.rsvps = data.rsvps || [];
    renderRsvpsTable();
  }

  function buildEventsQueryString() {
    const params = new URLSearchParams();
    const search = document.getElementById("event-search-input").value.trim();
    const eventName = document.getElementById("event-name-filter").value;
    const status = document.getElementById("event-status-filter").value;
    if (search) params.set("search", search);
    if (eventName && eventName !== "all") params.set("event", eventName);
    if (status && status !== "all") params.set("status", status);
    const qs = params.toString();
    return qs ? `?${qs}` : "";
  }

  async function fetchEventRegistrations() {
    const qs = buildEventsQueryString();
    const data = await apiFetch(`/api/event-registrations${qs}`);
    state.eventRegistrations = data.registrations || [];
    const seen = new Set(state.knownEvents);
    for (const r of state.eventRegistrations) {
      if (r.event_name) seen.add(r.event_name);
    }
    state.knownEvents = Array.from(seen);
    updateEventFilterOptions();
    renderEventRegistrationsTable();
    document.getElementById("kpi-events-new").textContent = String(
      state.eventRegistrations.filter((r) => r.status === "new").length
    );
    document.getElementById("kpi-events-total").textContent = `${state.eventRegistrations.length} total registrations`;
    document.getElementById("tab-count-events").textContent = String(state.eventRegistrations.length);
  }

  async function fetchBirthdays() {
    const days = document.getElementById("upcoming-days-select").value || "30";
    const data = await apiFetch(`/api/birthdays?days=${encodeURIComponent(days)}`);
    state.birthdays = data;
  }

  async function loadAllData() {
    await Promise.all([fetchMembers(), fetchRsvps(), fetchEventRegistrations(), fetchBirthdays()]);
    renderDashboard();
    maybeNotifyBrowserForTodayBirthdays();
  }

  function maybeNotifyBrowserForTodayBirthdays() {
    if (localStorage.getItem(BROWSER_NOTIF_KEY) !== "enabled") return;
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    const today = state.birthdays.today || [];
    if (today.length === 0) return;

    const notifKey = `church4all_notified_${state.birthdays.todayYmd}`;
    if (sessionStorage.getItem(notifKey)) return;
    sessionStorage.setItem(notifKey, "1");

    const names = today.map((m) => m.full_name).join(", ");
    new Notification("Church4All Birthdays Today!", {
      body: `Celebrating today: ${names}`,
      icon: "images/favicon.jpg",
    });
  }

  function openMemberModal(member = null) {
    memberForm.reset();
    if (member) {
      memberModalTitle.textContent = "Edit Member Record";
      document.getElementById("member-id").value = member.id;
      document.getElementById("m-full-name").value = member.full_name || "";
      document.getElementById("m-phone").value = member.phone || "";
      document.getElementById("m-dob").value = member.date_of_birth || "";
      document.getElementById("m-email").value = member.email || "";
      document.getElementById("m-city").value = member.city_area || "";
      document.getElementById("m-dept").value = member.department || "General";
      document.getElementById("m-status").value = member.membership_status || "member";
      document.getElementById("m-referral").value = member.referral_source || "";
      document.getElementById("m-notes").value = member.notes || "";
    } else {
      memberModalTitle.textContent = "Add Member Record";
      document.getElementById("member-id").value = "";
      document.getElementById("m-dept").value = "General";
      document.getElementById("m-status").value = "member";
    }
    memberModal.showModal();
  }

  // Event Listeners
  togglePasswordBtn.addEventListener("click", () => {
    const isHidden = passwordInput.type === "password";
    passwordInput.type = isHidden ? "text" : "password";
    togglePasswordBtn.textContent = isHidden ? "Hide" : "Show";
  });

  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    loginError.classList.add("hidden");
    loginSubmitBtn.disabled = true;
    loginSubmitBtn.textContent = "Signing in...";

    try {
      const email = document.getElementById("login-email").value.trim();
      const password = passwordInput.value;
      const data = await apiFetch("/api/auth", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      saveSession(data);
      setAuthenticatedUI(true);
      await loadAllData();
      showToast("Welcome back to Church4All Admin Portal.");
    } catch (error) {
      loginError.textContent = error.message || "Sign in failed.";
      loginError.classList.remove("hidden");
    } finally {
      loginSubmitBtn.disabled = false;
      loginSubmitBtn.textContent = "Sign In to Portal";
    }
  });

  signOutBtn.addEventListener("click", async () => {
    if (state.session?.accessToken) {
      await fetch("/api/auth", {
        method: "DELETE",
        headers: { Authorization: `Bearer ${state.session.accessToken}` },
      }).catch(() => {});
    }
    signOut();
    showToast("Signed out.");
  });

  bellBtn.addEventListener("click", () => {
    switchTab("birthdays");
    document.getElementById("panel-birthdays").scrollIntoView({ behavior: "smooth" });
  });

  document.querySelectorAll(".admin-tab").forEach((tabBtn) => {
    tabBtn.addEventListener("click", () => switchTab(tabBtn.dataset.tab));
  });

  document.getElementById("open-add-member-btn").addEventListener("click", () => openMemberModal());
  document.getElementById("add-member-table-btn").addEventListener("click", () => openMemberModal());
  document.getElementById("close-member-modal-btn").addEventListener("click", () => memberModal.close());
  document.getElementById("cancel-member-modal-btn").addEventListener("click", () => memberModal.close());

  memberForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const saveBtn = document.getElementById("save-member-btn");
    saveBtn.disabled = true;
    saveBtn.textContent = "Saving...";

    const id = document.getElementById("member-id").value;
    const payload = {
      fullName: document.getElementById("m-full-name").value.trim(),
      phone: document.getElementById("m-phone").value.trim(),
      dateOfBirth: document.getElementById("m-dob").value || null,
      email: document.getElementById("m-email").value.trim() || null,
      cityArea: document.getElementById("m-city").value.trim() || null,
      department: document.getElementById("m-dept").value,
      membershipStatus: document.getElementById("m-status").value,
      referralSource: document.getElementById("m-referral").value.trim() || null,
      notes: document.getElementById("m-notes").value.trim() || null,
    };

    try {
      if (id) {
        await apiFetch(`/api/members?id=${encodeURIComponent(id)}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        showToast("Member record updated.");
      } else {
        await apiFetch("/api/members", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        showToast("New member record saved.");
      }
      memberModal.close();
      await loadAllData();
    } catch (error) {
      showToast(error.message || "Could not save member record.");
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = "Save Record";
    }
  });

  document.getElementById("members-table-body").addEventListener("click", async (e) => {
    const editBtn = e.target.closest("[data-edit-member]");
    if (editBtn) {
      const member = state.members.find((m) => m.id === editBtn.dataset.editMember);
      if (member) openMemberModal(member);
      return;
    }

    const delBtn = e.target.closest("[data-delete-member]");
    if (delBtn) {
      const id = delBtn.dataset.deleteMember;
      const member = state.members.find((m) => m.id === id);
      if (!confirm(`Delete record for "${member?.full_name || "this member"}"? This cannot be undone.`)) {
        return;
      }
      try {
        await apiFetch(`/api/members?id=${encodeURIComponent(id)}`, { method: "DELETE" });
        showToast("Member record deleted.");
        await loadAllData();
      } catch (error) {
        showToast(error.message || "Failed to delete record.");
      }
    }
  });

  document.getElementById("rsvps-table-body").addEventListener("change", async (e) => {
    const select = e.target.closest("[data-rsvp-status]");
    if (!select) return;
    const id = select.dataset.rsvpStatus;
    try {
      await apiFetch(`/api/rsvps?id=${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify({ status: select.value }),
      });
      showToast("RSVP status updated.");
      await fetchRsvps();
      renderDashboard();
    } catch (error) {
      showToast(error.message || "Could not update RSVP status.");
    }
  });

  document.getElementById("rsvps-table-body").addEventListener("click", async (e) => {
    const delBtn = e.target.closest("[data-delete-rsvp]");
    if (!delBtn) return;
    if (!confirm("Delete this RSVP submission?")) return;
    try {
      await apiFetch(`/api/rsvps?id=${encodeURIComponent(delBtn.dataset.deleteRsvp)}`, {
        method: "DELETE",
      });
      showToast("RSVP deleted.");
      await loadAllData();
    } catch (error) {
      showToast(error.message || "Failed to delete RSVP.");
    }
  });

  document.getElementById("events-table-body").addEventListener("change", async (e) => {
    const select = e.target.closest("[data-event-reg-status]");
    if (!select) return;
    const id = select.dataset.eventRegStatus;
    try {
      await apiFetch(`/api/event-registrations?id=${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify({ status: select.value }),
      });
      showToast("Registration status updated.");
      await fetchEventRegistrations();
      renderDashboard();
    } catch (error) {
      showToast(error.message || "Could not update registration status.");
    }
  });

  document.getElementById("events-table-body").addEventListener("click", async (e) => {
    const delBtn = e.target.closest("[data-delete-event-reg]");
    if (!delBtn) return;
    if (!confirm("Delete this event registration?")) return;
    try {
      await apiFetch(`/api/event-registrations?id=${encodeURIComponent(delBtn.dataset.deleteEventReg)}`, {
        method: "DELETE",
      });
      showToast("Event registration deleted.");
      await loadAllData();
    } catch (error) {
      showToast(error.message || "Failed to delete event registration.");
    }
  });

  document.getElementById("notifications-log-container").addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-mark-read]");
    if (!btn) return;
    try {
      await apiFetch(`/api/birthdays?id=${encodeURIComponent(btn.dataset.markRead)}`, {
        method: "PATCH",
        body: JSON.stringify({ isRead: true }),
      });
      await fetchBirthdays();
      renderDashboard();
    } catch (error) {
      showToast(error.message || "Could not update notification.");
    }
  });

  document.getElementById("mark-all-read-btn").addEventListener("click", async () => {
    try {
      await apiFetch("/api/birthdays", {
        method: "PATCH",
        body: JSON.stringify({ markAll: true }),
      });
      await fetchBirthdays();
      renderDashboard();
      showToast("All birthday alerts marked as read.");
    } catch (error) {
      showToast(error.message || "Could not mark alerts read.");
    }
  });

  document.getElementById("run-bday-check-btn").addEventListener("click", async () => {
    const btn = document.getElementById("run-bday-check-btn");
    btn.disabled = true;
    btn.textContent = "Checking...";
    try {
      const res = await apiFetch("/api/birthdays", {
        method: "POST",
        body: JSON.stringify({ sendEmail: true, forceEmail: true }),
      });
      await fetchBirthdays();
      renderDashboard();
      const emailMsg = res.emailResult?.sent
        ? "Email alert sent!"
        : res.emailResult?.reason || "In-app alerts updated.";
      showToast(
        `Birthdays checked (${res.todayCount} today, ${res.upcoming7Count} next 7d). ${emailMsg}`
      );
    } catch (error) {
      showToast(error.message || "Birthday check failed.");
    } finally {
      btn.disabled = false;
      btn.textContent = "Send Birthday Alerts";
    }
  });

  document.getElementById("enable-browser-notif-btn").addEventListener("click", async () => {
    if (!("Notification" in window)) {
      showToast("This browser does not support desktop notifications.");
      return;
    }
    const permission = await Notification.requestPermission();
    if (permission === "granted") {
      localStorage.setItem(BROWSER_NOTIF_KEY, "enabled");
      showToast("Browser birthday alerts enabled!");
      maybeNotifyBrowserForTodayBirthdays();
    } else {
      showToast("Notification permission was not granted.");
    }
  });

  document.getElementById("refresh-data-btn").addEventListener("click", async () => {
    try {
      await loadAllData();
      showToast("Records refreshed.");
    } catch (error) {
      showToast(error.message || "Refresh failed.");
    }
  });

  document.getElementById("export-csv-btn").addEventListener("click", async () => {
    try {
      const qs = buildMembersQueryString();
      const sep = qs ? "&" : "?";
      const csv = await apiFetch(`/api/members${qs}${sep}format=csv`);
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `church4all-members-${state.birthdays.todayYmd || "export"}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast("Member directory exported to CSV.");
    } catch (error) {
      showToast(error.message || "Export failed.");
    }
  });

  document.getElementById("export-events-csv-btn").addEventListener("click", async () => {
    try {
      const qs = buildEventsQueryString();
      const sep = qs ? "&" : "?";
      const csv = await apiFetch(`/api/event-registrations${qs}${sep}format=csv`);
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `church4all-event-registrations-${state.birthdays.todayYmd || "export"}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast("Event registrations exported to CSV.");
    } catch (error) {
      showToast(error.message || "Export failed.");
    }
  });

  // Filters
  let searchDebounce = null;
  document.getElementById("member-search-input").addEventListener("input", () => {
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(() => fetchMembers().catch((e) => showToast(e.message)), 220);
  });
  ["member-status-filter", "member-dept-filter", "member-month-filter"].forEach((id) => {
    document.getElementById(id).addEventListener("change", () => {
      fetchMembers().catch((e) => showToast(e.message));
    });
  });
  let eventSearchDebounce = null;
  document.getElementById("event-search-input").addEventListener("input", () => {
    clearTimeout(eventSearchDebounce);
    eventSearchDebounce = setTimeout(
      () => fetchEventRegistrations().catch((e) => showToast(e.message)),
      220
    );
  });
  ["event-name-filter", "event-status-filter"].forEach((id) => {
    document.getElementById(id).addEventListener("change", () => {
      fetchEventRegistrations().catch((e) => showToast(e.message));
    });
  });
  document.getElementById("rsvp-status-filter").addEventListener("change", () => {
    fetchRsvps().then(renderRsvpsTable).catch((e) => showToast(e.message));
  });
  document.getElementById("upcoming-days-select").addEventListener("change", () => {
    fetchBirthdays().then(renderDashboard).catch((e) => showToast(e.message));
  });

  // Restore session on page load
  (async function init() {
    const existing = loadSession();
    if (!existing || !existing.accessToken) {
      setAuthenticatedUI(false);
      return;
    }
    state.session = existing;
    try {
      await apiFetch("/api/auth");
      setAuthenticatedUI(true);
      await loadAllData();
    } catch {
      signOut();
    }
  })();
})();
