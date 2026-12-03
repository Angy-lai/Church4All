"use strict";

const { HttpError, json, optionsResponse, handleError } = require("../http");
const { getConfig } = require("../config");
const { runBirthdayNotificationsJob } = require("../birthdays");

function isAuthorizedCron(req) {
  if (req.isScheduledFunction) {
    return true;
  }
  const { cronSecret } = getConfig();
  if (!cronSecret) {
    throw new HttpError(
      500,
      "CRON_SECRET is not configured on the server. Set CRON_SECRET to authorize scheduled birthday checks."
    );
  }
  const authHeader = req.headers.authorization || req.headers.Authorization || "";
  const cronHeader = req.headers["x-cron-secret"] || req.headers["X-Cron-Secret"] || "";
  const bearerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

  return bearerToken === cronSecret || cronHeader === cronSecret;
}

async function handleCronBirthdays(req) {
  if (req.method === "OPTIONS") return optionsResponse();
  if (req.method !== "GET" && req.method !== "POST") {
    throw new HttpError(405, "Method not allowed.");
  }

  if (!isAuthorizedCron(req)) {
    throw new HttpError(401, "Unauthorized cron invocation.");
  }

  const result = await runBirthdayNotificationsJob({
    sendEmail: true,
    forceEmail: false,
  });

  return json(200, {
    ok: true,
    ...result,
  });
}

module.exports = async function cronBirthdaysHandler(req) {
  try {
    return await handleCronBirthdays(req);
  } catch (error) {
    return handleError(error);
  }
};
