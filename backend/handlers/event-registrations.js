"use strict";

const {
  HttpError,
  json,
  csvResponse,
  optionsResponse,
  parseJsonBody,
  cleanRequiredString,
  cleanString,
  handleError,
} = require("../http");
const { restRequest } = require("../supabase");
const { requireAdmin } = require("../auth");
const { getTodayYmd } = require("../birthdays");
const { getConfig } = require("../config");

const ALLOWED_STATUSES = new Set(["new", "contacted", "attended", "archived"]);

function csvEscape(val) {
  const str = val === null || val === undefined ? "" : String(val);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function registrationsToCsv(rows) {
  const headers = [
    "Event Name",
    "Full Name",
    "Date of Birth",
    "Phone",
    "Email",
    "City / Area",
    "Referral Source",
    "Notes",
    "Status",
    "Created At",
  ];
  const lines = [headers.join(",")];
  for (const r of rows) {
    lines.push(
      [
        r.event_name,
        r.full_name,
        r.date_of_birth || "",
        r.phone,
        r.email || "",
        r.city_area || "",
        r.referral_source || "",
        r.notes || "",
        r.status,
        r.created_at,
      ]
        .map(csvEscape)
        .join(",")
    );
  }
  return lines.join("\r\n");
}

async function handleEventRegistrations(req) {
  if (req.method === "OPTIONS") return optionsResponse();

  const { token } = await requireAdmin(req);
  const config = getConfig();
  const todayYmd = getTodayYmd(config.churchTimezone);

  if (req.method === "GET") {
    const statusFilter = (req.query.status || "").trim().toLowerCase();
    const eventFilter = (req.query.event || "").trim();
    const search = (req.query.search || "").trim().toLowerCase();

    const params = ["select=*", "order=created_at.desc"];
    if (statusFilter && statusFilter !== "all" && ALLOWED_STATUSES.has(statusFilter)) {
      params.push(`status=eq.${encodeURIComponent(statusFilter)}`);
    }
    if (eventFilter && eventFilter !== "all") {
      params.push(`event_name=eq.${encodeURIComponent(eventFilter)}`);
    }

    const registrations = await restRequest(`event_registrations?${params.join("&")}`, {
      method: "GET",
      userToken: token,
    });

    let filtered = Array.isArray(registrations) ? registrations : [];
    if (search) {
      filtered = filtered.filter((r) =>
        [r.event_name, r.full_name, r.phone, r.email, r.city_area, r.referral_source, r.notes]
          .filter(Boolean)
          .some((val) => String(val).toLowerCase().includes(search))
      );
    }

    if (req.query.format === "csv") {
      return csvResponse(
        `church4all-event-registrations-${todayYmd}.csv`,
        registrationsToCsv(filtered)
      );
    }

    return json(200, {
      count: filtered.length,
      registrations: filtered,
    });
  }

  if (req.method === "PATCH") {
    const body = parseJsonBody(req);
    const id = cleanRequiredString(req.query.id || body.id, "Registration ID", 10, 64);
    const status = cleanString(body.status, 30);

    if (!status || !ALLOWED_STATUSES.has(status)) {
      throw new HttpError(400, "Invalid registration status.");
    }

    const updated = await restRequest(`event_registrations?id=eq.${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: { status },
      userToken: token,
      prefer: "return=representation",
    });

    if (!Array.isArray(updated) || updated.length === 0) {
      throw new HttpError(404, "Event registration record not found.");
    }

    return json(200, { ok: true, registration: updated[0] });
  }

  if (req.method === "DELETE") {
    const body = req.rawBody ? parseJsonBody(req) : {};
    const id = cleanRequiredString(req.query.id || body.id, "Registration ID", 10, 64);

    await restRequest(`event_registrations?id=eq.${encodeURIComponent(id)}`, {
      method: "DELETE",
      userToken: token,
    });

    return json(200, { ok: true, deletedId: id });
  }

  throw new HttpError(405, "Method not allowed.");
}

module.exports = async function eventRegistrationsHandler(req) {
  try {
    return await handleEventRegistrations(req);
  } catch (error) {
    return handleError(error);
  }
};
