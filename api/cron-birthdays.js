"use strict";
const { createVercelHandler } = require("../backend/adapters/vercel");
const handler = require("../backend/handlers/cron-birthdays");
module.exports = createVercelHandler(handler);
