"use strict";
const { createNetlifyHandler } = require("../../backend/adapters/netlify");
const handler = require("../../backend/handlers/members");
exports.handler = createNetlifyHandler(handler);
