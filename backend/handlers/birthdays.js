"use strict";

const {
  HttpError,
  json,
  optionsResponse,
  parseJsonBody,
  cleanString,
  handleError,
} = require("../http");
const { restRequest } = require("../supabase");
const { requireAdmin } = require("../auth");
const {
  getBirthdayOverview,
  runBirthdayNotificationsJob,
  buildWhatsAppBirthdayLink,
} = require("../birthdays");

async function handleBirthdays(req) {
  if (req.method === "OPTIONS") return optionsResponse();

  const { token } = await requireAdmin(req);

  if (req.method === "GET") {
    const days = Math.min(Math.max(Number(req.query.days || 30), 1), 365);
    const [overview, notifications] = await Promise.all([
      getBirthdayOverview({ userToken: token, upcomingDays: days }),
      restRequest(
        "birthday_notifications?select=id,member_id,birthday_year,birthday_date,reminder_type,channel,email_sent,email_error,is_read,notified_at,members(id,full_name,phone,email,department,date_of_birth)&order=notified_at.desc&limit=50",
        {
          method: "GET",
          userToken: token,
        }
      ),
    ]);

    const notifList = (Array.isArray(notifications) ? notifications : []).map((n) => ({
      ...n,
      whatsappUrl: n.members ? buildWhatsAppBirthdayLink(n.members) : null,
    }));
    const unreadCount = notifList.filter((n) => !n.is_read).length;

    return json(200, {
      ...overview,
      unreadCount,
      notifications: notifList,
    });
  }

  if (req.method === "POST") {
    const body = parseJsonBody(req);
    const result = await runBirthdayNotificationsJob({
      sendEmail: body.sendEmail !== false,
      forceEmail: Boolean(body.forceEmail),
    });
    return json(200, {
      ok: true,
      ...result,
    });
  }

  if (req.method === "PATCH") {
    const body = parseJsonBody(req);
    if (body.markAll) {
      await restRequest("birthday_notifications?is_read=eq.false", {
        method: "PATCH",
        body: { is_read: true },
        userToken: token,
      });
      return json(200, { ok: true, markedAll: true });
    }

    const id = cleanString(req.query.id || body.id, 64);
    if (!id) {
      throw new HttpError(400, "Notification ID or markAll=true is required.");
    }

    await restRequest(`birthday_notifications?id=eq.${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: { is_read: body.isRead !== false },
      userToken: token,
    });
    return json(200, { ok: true, id });
  }

  throw new HttpError(405, "Method not allowed.");
}

module.exports = async function birthdaysHandler(req) {
  try {
    return await handleBirthdays(req);
  } catch (error) {
    return handleError(error);
  }
};
