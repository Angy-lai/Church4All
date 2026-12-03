"use strict";

const { HttpError } = require("./http");
const { getUser, restRequest } = require("./supabase");

function extractBearerToken(headers = {}) {
  const authHeader = headers.authorization || headers.Authorization || "";
  if (!authHeader || typeof authHeader !== "string") return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

async function verifyAdminByToken(token) {
  if (!token) {
    throw new HttpError(401, "Admin authentication required.");
  }

  const user = await getUser(token);
  if (!user || !user.id || user.is_anonymous) {
    throw new HttpError(401, "Invalid or expired session.");
  }

  const rows = await restRequest(
    `admin_users?id=eq.${encodeURIComponent(user.id)}&role=eq.admin&select=id,email,full_name,role`,
    {
      method: "GET",
      useServiceRole: true,
    }
  );

  if (!Array.isArray(rows) || rows.length === 0) {
    throw new HttpError(403, "Access denied: Admin privileges are required.");
  }

  return {
    user,
    admin: rows[0],
    token,
  };
}

async function requireAdmin(req) {
  const token = extractBearerToken(req.headers);
  return verifyAdminByToken(token);
}

module.exports = {
  extractBearerToken,
  verifyAdminByToken,
  requireAdmin,
};
