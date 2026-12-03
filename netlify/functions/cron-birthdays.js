"use strict";
const { createNetlifyHandler } = require("../../backend/adapters/netlify");
const handler = require("../../backend/handlers/cron-birthdays");
exports.handler = createNetlifyHandler(handler);
