"use strict";
const { createNetlifyHandler } = require("../../backend/adapters/netlify");
const handler = require("../../backend/handlers/rsvps");
exports.handler = createNetlifyHandler(handler);
