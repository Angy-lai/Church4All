"use strict";

const { getConfig } = require("./config");
const { restRequest } = require("./supabase");

function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function getTodayYmd(timeZone) {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: timeZone || "Africa/Harare",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function formatYmd(year, month, day) {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function resolveOccurrence(year, month, day) {
  const effectiveDay = month === 2 && day === 29 && !isLeapYear(year) ? 28 : day;
  return {
    year,
    month,
    day: effectiveDay,
    ymd: formatYmd(year, month, effectiveDay),
    utcMs: Date.UTC(year, month - 1, effectiveDay),
  };
}

function computeBirthdayInfo(dateOfBirth, todayYmd) {
  if (!dateOfBirth || !/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) {
    return null;
  }
  const [by, bm, bd] = dateOfBirth.split("-").map(Number);
  const [ty, tm, td] = todayYmd.split("-").map(Number);
  const todayUtc = Date.UTC(ty, tm - 1, td);

  let nextOcc = resolveOccurrence(ty, bm, bd);
  if (nextOcc.utcMs < todayUtc) {
    nextOcc = resolveOccurrence(ty + 1, bm, bd);
  }

  const daysUntil = Math.round((nextOcc.utcMs - todayUtc) / 86400000);
  const turningAge = by > 1900 && nextOcc.year >= by ? nextOcc.year - by : null;

  return {
    birthYear: by,
    birthMonth: bm,
    birthDay: bd,
    birthdayYear: nextOcc.year,
    nextBirthdayYmd: nextOcc.ymd,
    daysUntil,
    isToday: daysUntil === 0,
    turningAge,
  };
}

function buildWhatsAppBirthdayLink(member) {
  const digits = String(member.phone || "").replace(/[^\d]/g, "");
  if (!digits) return null;
  const firstName = String(member.full_name || "Friend").trim().split(/\s+/)[0];
  const message = `Happy Birthday ${firstName}! Church4All Zimbabwe celebrates you today. May God bless you abundantly with joy, peace, and a brighter tomorrow!`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

function enrichMembersWithBirthdays(members, todayYmd) {
  const enriched = [];
  for (const member of members || []) {
    const info = computeBirthdayInfo(member.date_of_birth, todayYmd);
    if (!info) continue;
    enriched.push({
      ...member,
      birthday: {
        ...info,
        whatsappUrl: buildWhatsAppBirthdayLink(member),
      },
    });
  }
  enriched.sort((a, b) => {
    if (a.birthday.daysUntil !== b.birthday.daysUntil) {
      return a.birthday.daysUntil - b.birthday.daysUntil;
    }
    return String(a.full_name).localeCompare(String(b.full_name));
  });
  return enriched;
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildBirthdayEmailHtml({ todayYmd, todayList, upcomingList }) {
  const renderRows = (items, showDays) =>
    items
      .map((item) => {
        const ageLabel =
          item.birthday.turningAge !== null ? `Turning ${item.birthday.turningAge}` : "Birthday";
        const whenLabel = showDays
          ? `In ${item.birthday.daysUntil} day${item.birthday.daysUntil === 1 ? "" : "s"} (${item.birthday.nextBirthdayYmd})`
          : "Today";
        const waButton = item.birthday.whatsappUrl
          ? `<a href="${escapeHtml(item.birthday.whatsappUrl)}" style="display:inline-block;padding:6px 12px;background:#25d366;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:bold;font-size:12px;">Send WhatsApp Wish</a>`
          : "";
        return `
          <tr>
            <td style="padding:10px 12px;border-bottom:1px solid #e5e7eb;">
              <strong>${escapeHtml(item.full_name)}</strong><br>
              <span style="color:#6b7280;font-size:12px;">${escapeHtml(item.department || "General")} &bull; ${escapeHtml(ageLabel)}</span>
            </td>
            <td style="padding:10px 12px;border-bottom:1px solid #e5e7eb;font-size:13px;">${escapeHtml(whenLabel)}</td>
            <td style="padding:10px 12px;border-bottom:1px solid #e5e7eb;font-size:13px;">${escapeHtml(item.phone)}</td>
            <td style="padding:10px 12px;border-bottom:1px solid #e5e7eb;">${waButton}</td>
          </tr>
        `;
      })
      .join("");

  const todaySection =
    todayList.length > 0
      ? `
      <h2 style="color:#081a38;margin:20px 0 8px;">🎉 Birthdays Today (${todayList.length})</h2>
      <table style="width:100%;border-collapse:collapse;background:#ffffff;border:1px solid #e5e7eb;">
        <tbody>${renderRows(todayList, false)}</tbody>
      </table>`
      : "";

  const upcomingSection =
    upcomingList.length > 0
      ? `
      <h2 style="color:#081a38;margin:24px 0 8px;">📅 Upcoming Birthdays (Next 7 Days — ${upcomingList.length})</h2>
      <table style="width:100%;border-collapse:collapse;background:#ffffff;border:1px solid #e5e7eb;">
        <tbody>${renderRows(upcomingList, true)}</tbody>
      </table>`
      : "";

  return `
    <div style="font-family:Arial,sans-serif;max-width:640px;margin:0 auto;padding:24px;background:#f8f7f2;color:#141c2b;">
      <div style="background:#040c1a;color:#ffffff;padding:20px 24px;border-radius:12px 12px 0 0;border-bottom:3px solid #f5a623;">
        <h1 style="margin:0;font-size:20px;color:#fed976;">Church4All Zimbabwe — Birthday Reminders</h1>
        <p style="margin:6px 0 0;font-size:13px;color:#d1d5db;">Daily pastoral care alert for ${escapeHtml(todayYmd)}</p>
      </div>
      <div style="background:#ffffff;padding:20px 24px;border-radius:0 0 12px 12px;border:1px solid #dedad0;">
        ${todaySection}
        ${upcomingSection}
        <p style="margin-top:24px;font-size:12px;color:#6b7280;">
          Manage church member records and birthday alerts in your Church4All Admin Portal.
        </p>
      </div>
    </div>
  `;
}

async function resolveAdminRecipients(config) {
  if (config.adminNotificationEmail) {
    return config.adminNotificationEmail
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  const admins = await restRequest("admin_users?role=eq.admin&select=email", {
    method: "GET",
    useServiceRole: true,
  });
  return (admins || []).map((a) => a.email).filter(Boolean);
}

async function sendBirthdayEmail({ config, todayYmd, todayList, upcomingList }) {
  if (!config.resendApiKey) {
    return { sent: false, reason: "RESEND_API_KEY not configured (in-app notifications saved)." };
  }
  const recipients = await resolveAdminRecipients(config);
  if (recipients.length === 0) {
    return { sent: false, reason: "No admin recipient email configured." };
  }

  const subjectParts = [];
  if (todayList.length > 0) {
    subjectParts.push(`${todayList.length} Birthday${todayList.length > 1 ? "s" : ""} Today`);
  }
  if (upcomingList.length > 0) {
    subjectParts.push(`${upcomingList.length} Upcoming`);
  }

  const subject = `🎂 Church4All Birthdays (${todayYmd}): ${subjectParts.join(" • ")}`;
  const html = buildBirthdayEmailHtml({ todayYmd, todayList, upcomingList });

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.resendApiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: config.emailFrom,
      to: recipients,
      subject,
      html,
    }),
  });

  const payload = await res.json().catch(() => ({}));
  if (!res.ok) {
    return {
      sent: false,
      reason: payload.message || payload.error || `Resend HTTP ${res.status}`,
    };
  }
  return { sent: true, id: payload.id || null, recipients };
}

async function getBirthdayOverview({
  useServiceRole = false,
  userToken = null,
  upcomingDays = 30,
} = {}) {
  const config = getConfig();
  const todayYmd = getTodayYmd(config.churchTimezone);

  const members = await restRequest(
    "members?date_of_birth=not.is.null&select=id,full_name,date_of_birth,phone,email,city_area,department,membership_status",
    {
      method: "GET",
      useServiceRole,
      userToken,
    }
  );

  const enriched = enrichMembersWithBirthdays(members, todayYmd);
  const today = enriched.filter((m) => m.birthday.daysUntil === 0);
  const upcoming7 = enriched.filter((m) => m.birthday.daysUntil >= 1 && m.birthday.daysUntil <= 7);
  const upcomingWindow = enriched.filter(
    (m) => m.birthday.daysUntil >= 1 && m.birthday.daysUntil <= upcomingDays
  );

  return {
    todayYmd,
    timezone: config.churchTimezone,
    today,
    upcoming7,
    upcoming: upcomingWindow,
    totalWithBirthday: enriched.length,
  };
}

async function runBirthdayNotificationsJob({ sendEmail = true, forceEmail = false } = {}) {
  const config = getConfig();
  const overview = await getBirthdayOverview({
    useServiceRole: true,
    upcomingDays: 7,
  });

  const rowsToInsert = [];
  for (const m of overview.today) {
    rowsToInsert.push({
      member_id: m.id,
      birthday_year: m.birthday.birthdayYear,
      birthday_date: m.birthday.nextBirthdayYmd,
      reminder_type: "today",
      channel: config.resendApiKey ? "both" : "in_app",
      email_sent: false,
      is_read: false,
    });
  }
  for (const m of overview.upcoming7) {
    rowsToInsert.push({
      member_id: m.id,
      birthday_year: m.birthday.birthdayYear,
      birthday_date: m.birthday.nextBirthdayYmd,
      reminder_type: "upcoming_7d",
      channel: config.resendApiKey ? "both" : "in_app",
      email_sent: false,
      is_read: false,
    });
  }

  let createdNotifications = [];
  if (rowsToInsert.length > 0) {
    createdNotifications = await restRequest(
      "birthday_notifications?on_conflict=member_id,birthday_year,reminder_type",
      {
        method: "POST",
        body: rowsToInsert,
        useServiceRole: true,
        prefer: "resolution=ignore-duplicates,return=representation",
      }
    );
  }

  const createdList = Array.isArray(createdNotifications) ? createdNotifications : [];
  const hasNewAlerts = createdList.length > 0;
  const hasAnyBirthdays = overview.today.length > 0 || overview.upcoming7.length > 0;

  let emailResult = { sent: false, reason: "No new birthday alerts to email." };
  if (sendEmail && hasAnyBirthdays && (hasNewAlerts || forceEmail)) {
    emailResult = await sendBirthdayEmail({
      config,
      todayYmd: overview.todayYmd,
      todayList: overview.today,
      upcomingList: overview.upcoming7,
    });

    if (createdList.length > 0) {
      const ids = createdList.map((n) => n.id);
      await restRequest(`birthday_notifications?id=in.(${ids.join(",")})`, {
        method: "PATCH",
        body: {
          email_sent: Boolean(emailResult.sent),
          email_error: emailResult.sent ? null : emailResult.reason || null,
        },
        useServiceRole: true,
      });
    }
  }

  return {
    todayYmd: overview.todayYmd,
    timezone: overview.timezone,
    todayCount: overview.today.length,
    upcoming7Count: overview.upcoming7.length,
    createdNotificationsCount: createdList.length,
    emailResult,
  };
}

module.exports = {
  getTodayYmd,
  computeBirthdayInfo,
  buildWhatsAppBirthdayLink,
  getBirthdayOverview,
  runBirthdayNotificationsJob,
};
