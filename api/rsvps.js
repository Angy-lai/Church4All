"use strict";
const { createVercelHandler } = require("../backend/adapters/vercel");
const handler = require("../backend/handlers/rsvps");
module.exports = createVercelHandler(handler);
