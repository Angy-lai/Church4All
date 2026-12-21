"use strict";
const { createVercelHandler } = require("../backend/adapters/vercel");
const handler = require("../backend/handlers/event-register");
module.exports = createVercelHandler(handler);
