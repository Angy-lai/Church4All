"use strict";
const { createNetlifyHandler } = require("../../backend/adapters/netlify");
const handler = require("../../backend/handlers/event-register");
exports.handler = createNetlifyHandler(handler);
