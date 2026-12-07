"use strict";

const { assertSupabaseConfig } = require("./config");
const { HttpError } = require("./http");

async function parseFetchResponse(res) {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

async function authRequest(path, { method = "GET", body = null, bearerToken = null } = {}) {
  const config = assertSupabaseConfig();
  const headers = {
    apikey: config.supabaseAnonKey,
    "Content-Type": "application/json",
  };
  if (bearerToken) {
    headers.Authorization = `Bearer ${bearerToken}`;
  }

  const res = await fetch(`${config.supabaseUrl}/auth/v1${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = await parseFetchResponse(res);
  if (!res.ok) {
    const message =
      (data && (data.msg || data.error_description || data.error || data.message)) ||
      "Authentication request failed.";
    throw new HttpError(res.status === 400 ? 401 : res.status, message);
  }
  return data;
}

async function signInWithPassword(email, password) {
  return authRequest("/token?grant_type=password", {
    method: "POST",
    body: { email, password },
  });
}

async function refreshSession(refreshToken) {
  return authRequest("/token?grant_type=refresh_token", {
    method: "POST",
    body: { refresh_token: refreshToken },
  });
}

async function getUser(accessToken) {
  return authRequest("/user", {
    method: "GET",
    bearerToken: accessToken,
  });
}

async function signOutUser(accessToken) {
  return authRequest("/logout", {
    method: "POST",
    bearerToken: accessToken,
  });
}

async function restRequest(
  tableAndQuery,
  {
    method = "GET",
    body = null,
    useServiceRole = false,
    userToken = null,
    prefer = null,
  } = {}
) {
  const config = assertSupabaseConfig();
  const apiKey = useServiceRole ? config.supabaseServiceRoleKey : config.supabaseAnonKey;
  const authBearer = useServiceRole
    ? config.supabaseServiceRoleKey.startsWith("sb_")
      ? null
      : config.supabaseServiceRoleKey
    : userToken;

  if (!useServiceRole && !authBearer) {
    throw new HttpError(401, "Missing authentication token for database query.");
  }

  const headers = {
    apikey: apiKey,
    "Content-Type": "application/json",
  };
  if (authBearer) {
    headers.Authorization = `Bearer ${authBearer}`;
  }
  if (prefer) {
    headers.Prefer = prefer;
  }

  const cleanPath = tableAndQuery.replace(/^\/+/, "");
  const res = await fetch(`${config.supabaseUrl}/rest/v1/${cleanPath}`, {
    method,
    headers,
    body: body !== null && body !== undefined ? JSON.stringify(body) : undefined,
  });

  const data = await parseFetchResponse(res);
  if (!res.ok) {
    const message =
      (data && (data.message || data.hint || data.details || data.error)) ||
      "Database request failed.";
    throw new HttpError(res.status >= 400 && res.status < 500 ? res.status : 500, message);
  }
  return data;
}

module.exports = {
  signInWithPassword,
  refreshSession,
  getUser,
  signOutUser,
  restRequest,
};
