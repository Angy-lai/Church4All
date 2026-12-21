"use strict";
const { createVercelHandler } = require("../backend/adapters/vercel");
const handler = require("../backend/handlers/event-registrations");
module.exports = createVercelHandler(handler);
