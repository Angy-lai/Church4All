"use strict";
const { createNetlifyHandler } = require("../../backend/adapters/netlify");
const handler = require("../../backend/handlers/auth");
exports.handler = createNetlifyHandler(handler);
