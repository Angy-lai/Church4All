"use strict";
const { createVercelHandler } = require("../backend/adapters/vercel");
const handler = require("../backend/handlers/rsvp");
module.exports = createVercelHandler(handler);
