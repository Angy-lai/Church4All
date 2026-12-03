"use strict";

const {
  HttpError,
  json,
  optionsResponse,
  parseJsonBody,
  cleanRequiredString,
  cleanString,
  handleError,
} = require("../http");
const { restRequest } = require("../supabase");
const { requireAdmin } = require("../auth");

const ALLOWED_RSVP_STATUSES = new Set(["new", "contacted", "attended", "archived"]);

async function handleRsvps(req) {
  if (req.method === "OPTIONS") return optionsResponse();

  const { token } = await requireAdmin(req);

  if (req.method === "GET") {
    const statusFilter = (req.query.status || "").trim().toLowerCase();
    let query = "rsvps?select=*&order=created_at.desc";
    if (statusFilter && statusFilter !== "all" && ALLOWED_RSVP_STATUSES.has(statusFilter)) {
      query = `rsvps?status=eq.${encodeURIComponent(statusFilter)}&select=*&order=created_at.desc`;
    }

    const rsvps = await restRequest(query, {
      method: "GET",
      userToken: token,
    });

    return json(200, {
      count: Array.isArray(rsvps) ? rsvps.length : 0,
      rsvps: Array.isArray(rsvps) ? rsvps : [],
    });
  }

  if (req.method === "PATCH") {
    const body = parseJsonBody(req);
    const id = cleanRequiredString(req.query.id || body.id, "RSVP ID", 10, 64);
    const status = cleanString(body.status, 30);

    if (!status || !ALLOWED_RSVP_STATUSES.has(status)) {
      throw new HttpError(400, "Invalid RSVP status.");
    }

    const updated = await restRequest(`rsvps?id=eq.${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: { status },
      userToken: token,
      prefer: "return=representation",
    });

    if (!Array.isArray(updated) || updated.length === 0) {
      throw new HttpError(404, "RSVP record not found.");
    }

    return json(200, { ok: true, rsvp: updated[0] });
  }

  if (req.method === "DELETE") {
    const body = req.rawBody ? parseJsonBody(req) : {};
    const id = cleanRequiredString(req.query.id || body.id, "RSVP ID", 10, 64);

    await restRequest(`rsvps?id=eq.${encodeURIComponent(id)}`, {
      method: "DELETE",
      userToken: token,
    });

    return json(200, { ok: true, deletedId: id });
  }

  throw new HttpError(405, "Method not allowed.");
}

module.exports = async function rsvpsHandler(req) {
  try {
    return await handleRsvps(req);
  } catch (error) {
    return handleError(error);
  }
};
