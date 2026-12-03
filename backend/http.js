"use strict";

const { getConfig } = require("./config");

class HttpError extends Error {
  constructor(status, message, details = null) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.details = details;
  }
}

function baseHeaders(extraHeaders = {}) {
  const { allowedOrigin } = getConfig();
  return {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Access-Control-Allow-Origin": allowedOrigin || "*",
    "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Cron-Secret",
    ...extraHeaders,
  };
}

function json(status, data, extraHeaders = {}) {
  return {
    status,
    headers: baseHeaders(extraHeaders),
    body: JSON.stringify(data),
  };
}

function csvResponse(filename, csvText) {
  return {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
    body: csvText,
  };
}

function optionsResponse() {
  return {
    status: 204,
    headers: baseHeaders(),
    body: "",
  };
}

function parseJsonBody(req) {
  if (req.body && typeof req.body === "object") {
    return req.body;
  }
  const raw = typeof req.body === "string" ? req.body : req.rawBody || "";
  if (!raw.trim()) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new HttpError(400, "Invalid JSON request body.");
  }
}

function cleanString(value, maxLength = 500) {
  if (value === null || value === undefined) return null;
  const trimmed = String(value).trim();
  if (!trimmed) return null;
  return trimmed.slice(0, maxLength);
}

function cleanRequiredString(value, fieldLabel, minLength = 2, maxLength = 500) {
  const cleaned = cleanString(value, maxLength);
  if (!cleaned || cleaned.length < minLength) {
    throw new HttpError(400, `${fieldLabel} is required (minimum ${minLength} characters).`);
  }
  return cleaned;
}

function cleanDate(value, fieldLabel = "Date") {
  const cleaned = cleanString(value, 20);
  if (!cleaned) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleaned)) {
    throw new HttpError(400, `${fieldLabel} must be in YYYY-MM-DD format.`);
  }
  const [y, m, d] = cleaned.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    throw new HttpError(400, `${fieldLabel} is not a valid calendar date.`);
  }
  return cleaned;
}

function cleanEmail(value) {
  const cleaned = cleanString(value, 254);
  if (!cleaned) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
    throw new HttpError(400, "Please provide a valid email address.");
  }
  return cleaned.toLowerCase();
}

function cleanPhone(value) {
  const cleaned = cleanRequiredString(value, "Phone or WhatsApp number", 5, 40);
  const digits = cleaned.replace(/[^\d]/g, "");
  if (digits.length < 6) {
    throw new HttpError(400, "Please provide a valid phone or WhatsApp number.");
  }
  return cleaned;
}

function handleError(error) {
  const status = error && Number.isInteger(error.status) ? error.status : 500;
  const message =
    status >= 500 && !error.expose
      ? error.message || "Internal server error."
      : error.message || "Request failed.";
  if (status >= 500) {
    console.error("[Church4All API Error]", error);
  }
  return json(status, {
    error: message,
    ...(error && error.details ? { details: error.details } : {}),
  });
}

module.exports = {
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
};
