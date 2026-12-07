"use strict";

function getEnv(name, fallback = "") {
  const value = process.env[name];
  if (typeof value !== "string") return fallback;
  let cleaned = value.trim();
  if (
    cleaned.length >= 2 &&
    ((cleaned.startsWith('"') && cleaned.endsWith('"')) ||
      (cleaned.startsWith("'") && cleaned.endsWith("'")))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  return cleaned;
}

function cleanApiKey(value) {
  return value.replace(/^Bearer\s+/i, "").trim();
}

function getConfig() {
  const supabaseUrl = getEnv("SUPABASE_URL").replace(/\/+$/, "");
  const supabaseAnonKey = cleanApiKey(getEnv("SUPABASE_ANON_KEY"));
  const supabaseServiceRoleKey = cleanApiKey(getEnv("SUPABASE_SERVICE_ROLE_KEY"));

  return {
    supabaseUrl,
    supabaseAnonKey,
    supabaseServiceRoleKey,
    cronSecret: getEnv("CRON_SECRET"),
    resendApiKey: getEnv("RESEND_API_KEY"),
    emailFrom: getEnv("EMAIL_FROM", "Church4All Zimbabwe <onboarding@resend.dev>"),
    adminNotificationEmail: getEnv("ADMIN_NOTIFICATION_EMAIL"),
    churchTimezone: getEnv("CHURCH_TIMEZONE", "Africa/Harare"),
    allowedOrigin: getEnv("ALLOWED_ORIGIN", "*"),
  };
}

function assertSupabaseConfig(config = getConfig()) {
  const missing = [];
  if (!config.supabaseUrl) missing.push("SUPABASE_URL");
  if (!config.supabaseAnonKey) missing.push("SUPABASE_ANON_KEY");
  if (!config.supabaseServiceRoleKey) missing.push("SUPABASE_SERVICE_ROLE_KEY");
  if (missing.length > 0) {
    const error = new Error(
      `Server configuration incomplete. Missing environment variables: ${missing.join(", ")}`
    );
    error.status = 500;
    throw error;
  }
  if (config.supabaseServiceRoleKey.startsWith("sb_publishable_")) {
    const error = new Error(
      "SUPABASE_SERVICE_ROLE_KEY is set to a publishable key (sb_publishable_...). Replace it with your Supabase secret (sb_secret_...) or legacy service_role key."
    );
    error.status = 500;
    throw error;
  }
  return config;
}

module.exports = {
  getConfig,
  assertSupabaseConfig,
};
