"use strict";
const { createNetlifyHandler } = require("../../backend/adapters/netlify");
const handler = require("../../backend/handlers/event-registrations");
exports.handler = createNetlifyHandler(handler);
