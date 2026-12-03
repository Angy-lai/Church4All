"use strict";

function isNetlifyScheduledInvocation(event) {
  if ((event.httpMethod || "").toUpperCase() !== "POST") return false;
  if (!event.body) return false;
  const headers = event.headers || {};
  const hasForwardedFor = Boolean(headers["x-forwarded-for"] || headers["X-Forwarded-For"]);
  if (hasForwardedFor) return false;
  try {
    const parsed = JSON.parse(event.body);
    return typeof parsed.next_run === "string";
  } catch {
    return false;
  }
}

function createNetlifyHandler(handler) {
  return async function netlifyEndpoint(event) {
    const normalizedReq = {
      method: (event.httpMethod || "GET").toUpperCase(),
      query: event.queryStringParameters || {},
      headers: event.headers || {},
      rawBody: event.body || "",
      isScheduledFunction: isNetlifyScheduledInvocation(event),
    };

    const result = await handler(normalizedReq);
    return {
      statusCode: result.status || 200,
      headers: result.headers || {},
      body: result.body || "",
    };
  };
}

module.exports = { createNetlifyHandler };
