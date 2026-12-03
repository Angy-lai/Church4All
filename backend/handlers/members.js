"use strict";

const {
  HttpError,
  json,
  csvResponse,
  optionsResponse,
  parseJsonBody,
  cleanString,
  cleanRequiredString,
  cleanDate,
  cleanEmail,
  cleanPhone,
  handleError,
} = require("../http");
const { restRequest } = require("../supabase");
const { requireAdmin } = require("../auth");
const { getTodayYmd, computeBirthdayInfo, buildWhatsAppBirthdayLink } = require("../birthdays");
const { getConfig } = require("../config");

const ALLOWED_STATUSES = new Set(["visitor", "member", "volunteer", "leader"]);

function csvEscape(val) {
  const str = val === null || val === undefined ? "" : String(val);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function membersToCsv(rows) {
  const headers = [
    "Full Name",
    "Date of Birth",
    "Phone",
    "Email",
    "City / Area",
    "Department",
    "Membership Status",
    "Referral Source",
    "Source",
    "Notes",
    "Created At",
  ];
  const lines = [headers.join(",")];
  for (const r of rows) {
    lines.push(
      [
        r.full_name,
        r.date_of_birth || "",
        r.phone,
        r.email || "",
        r.city_area || "",
        r.department || "",
        r.membership_status,
        r.referral_source || "",
        r.source,
        r.notes || "",
        r.created_at,
      ]
        .map(csvEscape)
        .join(",")
    );
  }
  return lines.join("\r\n");
}

function validateMemberPayload(body, isUpdate = false) {
  const payload = {};

  if (!isUpdate || body.fullName !== undefined || body.full_name !== undefined) {
    payload.full_name = cleanRequiredString(
      body.fullName !== undefined ? body.fullName : body.full_name,
      "Full Name",
      2,
      150
    );
  }

  if (!isUpdate || body.phone !== undefined) {
    payload.phone = cleanPhone(body.phone);
  }

  if (!isUpdate || body.dateOfBirth !== undefined || body.date_of_birth !== undefined) {
    const rawDob = body.dateOfBirth !== undefined ? body.dateOfBirth : body.date_of_birth;
    payload.date_of_birth = cleanDate(rawDob, "Date of Birth");
  }

  if (!isUpdate || body.email !== undefined) {
    payload.email = cleanEmail(body.email);
  }

  if (!isUpdate || body.cityArea !== undefined || body.city_area !== undefined) {
    payload.city_area = cleanString(
      body.cityArea !== undefined ? body.cityArea : body.city_area,
      120
    );
  }

  if (!isUpdate || body.department !== undefined) {
    payload.department = cleanString(body.department, 80) || "General";
  }

  if (!isUpdate || body.membershipStatus !== undefined || body.membership_status !== undefined) {
    const status =
      cleanString(
        body.membershipStatus !== undefined ? body.membershipStatus : body.membership_status,
        30
      ) || "member";
    if (!ALLOWED_STATUSES.has(status)) {
      throw new HttpError(400, "Invalid membership status.");
    }
    payload.membership_status = status;
  }

  if (!isUpdate || body.referralSource !== undefined || body.referral_source !== undefined) {
    payload.referral_source = cleanString(
      body.referralSource !== undefined ? body.referralSource : body.referral_source,
      150
    );
  }

  if (!isUpdate || body.notes !== undefined) {
    payload.notes = cleanString(body.notes, 2000);
  }

  return payload;
}

async function handleMembers(req) {
  if (req.method === "OPTIONS") return optionsResponse();

  const { user, token } = await requireAdmin(req);
  const config = getConfig();
  const todayYmd = getTodayYmd(config.churchTimezone);

  if (req.method === "GET") {
    const members = await restRequest("members?select=*&order=full_name.asc", {
      method: "GET",
      userToken: token,
    });

    const search = (req.query.search || "").trim().toLowerCase();
    const statusFilter = (req.query.status || "").trim().toLowerCase();
    const deptFilter = (req.query.department || "").trim().toLowerCase();
    const birthMonth = Number(req.query.birthMonth || 0);

    let filtered = Array.isArray(members) ? members : [];

    if (search) {
      filtered = filtered.filter((m) =>
        [m.full_name, m.phone, m.email, m.city_area, m.department, m.notes]
          .filter(Boolean)
          .some((val) => String(val).toLowerCase().includes(search))
      );
    }
    if (statusFilter && statusFilter !== "all") {
      filtered = filtered.filter((m) => String(m.membership_status).toLowerCase() === statusFilter);
    }
    if (deptFilter && deptFilter !== "all") {
      filtered = filtered.filter((m) => String(m.department || "").toLowerCase() === deptFilter);
    }
    if (birthMonth >= 1 && birthMonth <= 12) {
      filtered = filtered.filter((m) => {
        if (!m.date_of_birth) return false;
        return Number(m.date_of_birth.split("-")[1]) === birthMonth;
      });
    }

    if (req.query.format === "csv") {
      return csvResponse(`church4all-members-${todayYmd}.csv`, membersToCsv(filtered));
    }

    const enriched = filtered.map((m) => ({
      ...m,
      birthday: computeBirthdayInfo(m.date_of_birth, todayYmd),
      whatsappUrl: buildWhatsAppBirthdayLink(m),
    }));

    return json(200, {
      todayYmd,
      count: enriched.length,
      members: enriched,
    });
  }

  if (req.method === "POST") {
    const body = parseJsonBody(req);
    const payload = validateMemberPayload(body, false);
    payload.source = "manual";
    payload.created_by = user.id;

    const inserted = await restRequest("members", {
      method: "POST",
      body: payload,
      userToken: token,
      prefer: "return=representation",
    });

    const created = Array.isArray(inserted) ? inserted[0] : inserted;
    return json(201, {
      ok: true,
      member: created,
    });
  }

  if (req.method === "PATCH") {
    const body = parseJsonBody(req);
    const id = cleanRequiredString(req.query.id || body.id, "Member ID", 10, 64);
    const payload = validateMemberPayload(body, true);

    if (Object.keys(payload).length === 0) {
      throw new HttpError(400, "No fields provided to update.");
    }

    const updated = await restRequest(`members?id=eq.${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: payload,
      userToken: token,
      prefer: "return=representation",
    });

    if (!Array.isArray(updated) || updated.length === 0) {
      throw new HttpError(404, "Member record not found.");
    }
    return json(200, {
      ok: true,
      member: updated[0],
    });
  }

  if (req.method === "DELETE") {
    const body = req.rawBody ? parseJsonBody(req) : {};
    const id = cleanRequiredString(req.query.id || body.id, "Member ID", 10, 64);

    await restRequest(`members?id=eq.${encodeURIComponent(id)}`, {
      method: "DELETE",
      userToken: token,
      prefer: "return=representation",
    });

    return json(200, { ok: true, deletedId: id });
  }

  throw new HttpError(405, "Method not allowed.");
}

module.exports = async function membersHandler(req) {
  try {
    return await handleMembers(req);
  } catch (error) {
    return handleError(error);
  }
};
