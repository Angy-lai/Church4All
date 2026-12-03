"use strict";

function getEnv(name, fallback = "") {
  const value = process.env[name];
  return typeof value === "string" ? value.trim() : fallback;
}

function getConfig() {
  const supabaseUrl = getEnv("SUPABASE_URL").replace(/\/+$/, "");
  const supabaseAnonKey = getEnv("SUPABASE_ANON_KEY");
  const supabaseServiceRoleKey = getEnv("SUPABASE_SERVICE_ROLE_KEY");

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
  return config;
}

module.exports = {
  getConfig,
  assertSupabaseConfig,
};
