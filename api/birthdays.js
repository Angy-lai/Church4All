"use strict";
const { createVercelHandler } = require("../backend/adapters/vercel");
const handler = require("../backend/handlers/birthdays");
module.exports = createVercelHandler(handler);
