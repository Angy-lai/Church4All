"use strict";
const { createNetlifyHandler } = require("../../backend/adapters/netlify");
const handler = require("../../backend/handlers/rsvp");
exports.handler = createNetlifyHandler(handler);
