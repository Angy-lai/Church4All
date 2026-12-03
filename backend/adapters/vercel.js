"use strict";

function readRawBody(req) {
  return new Promise((resolve, reject) => {
    if (req.body !== undefined && req.body !== null) {
      resolve(typeof req.body === "string" ? req.body : JSON.stringify(req.body));
      return;
    }
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function createVercelHandler(handler) {
  return async function vercelEndpoint(req, res) {
    const rawBody = await readRawBody(req);
    const normalizedReq = {
      method: (req.method || "GET").toUpperCase(),
      query: req.query || {},
      headers: req.headers || {},
      body: req.body && typeof req.body === "object" ? req.body : undefined,
      rawBody,
      isScheduledFunction: false,
    };

    const result = await handler(normalizedReq);
    res.statusCode = result.status || 200;
    if (result.headers) {
      for (const [key, value] of Object.entries(result.headers)) {
        if (value !== undefined) {
          res.setHeader(key, value);
        }
      }
    }
    res.end(result.body || "");
  };
}

module.exports = { createVercelHandler };
