"use strict";
const { createNetlifyHandler } = require("../../backend/adapters/netlify");
const handler = require("../../backend/handlers/birthdays");
exports.handler = createNetlifyHandler(handler);
