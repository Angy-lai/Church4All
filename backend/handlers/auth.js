"use strict";

const {
  HttpError,
  json,
  optionsResponse,
  parseJsonBody,
  cleanEmail,
  cleanString,
  handleError,
} = require("../http");
const { signInWithPassword, refreshSession, signOutUser } = require("../supabase");
const { requireAdmin, verifyAdminByToken, extractBearerToken } = require("../auth");

async function handleAuth(req) {
  if (req.method === "OPTIONS") return optionsResponse();

  if (req.method === "GET") {
    const { admin } = await requireAdmin(req);
    return json(200, {
      authenticated: true,
      admin: {
        id: admin.id,
        email: admin.email,
        fullName: admin.full_name || "Church Admin",
        role: admin.role,
      },
    });
  }

  if (req.method === "DELETE") {
    const token = extractBearerToken(req.headers);
    if (token) {
      await signOutUser(token).catch(() => {});
    }
    return json(200, { ok: true, signedOut: true });
  }

  if (req.method === "POST") {
    const body = parseJsonBody(req);

    if (body.action === "logout") {
      const token = extractBearerToken(req.headers);
      if (token) {
        await signOutUser(token).catch(() => {});
      }
      return json(200, { ok: true, signedOut: true });
    }

    if (body.action === "refresh") {
      const token = cleanString(body.refreshToken, 1000);
      if (!token) throw new HttpError(400, "Refresh token is required.");
      const session = await refreshSession(token);
      const verified = await verifyAdminByToken(session.access_token);
      return json(200, {
        accessToken: session.access_token,
        refreshToken: session.refresh_token,
        expiresIn: session.expires_in,
        admin: {
          id: verified.admin.id,
          email: verified.admin.email,
          fullName: verified.admin.full_name || "Church Admin",
          role: verified.admin.role,
        },
      });
    }

    const email = cleanEmail(body.email);
    const password = typeof body.password === "string" ? body.password : "";
    if (!email || !password) {
      throw new HttpError(400, "Email and password are required.");
    }

    const session = await signInWithPassword(email, password);
    const verified = await verifyAdminByToken(session.access_token);

    return json(200, {
      accessToken: session.access_token,
      refreshToken: session.refresh_token,
      expiresIn: session.expires_in,
      admin: {
        id: verified.admin.id,
        email: verified.admin.email,
        fullName: verified.admin.full_name || "Church Admin",
        role: verified.admin.role,
      },
    });
  }

  throw new HttpError(405, "Method not allowed.");
}

module.exports = async function authHandler(req) {
  try {
    return await handleAuth(req);
  } catch (error) {
    return handleError(error);
  }
};
