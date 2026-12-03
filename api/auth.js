"use strict";
const { createVercelHandler } = require("../backend/adapters/vercel");
const handler = require("../backend/handlers/auth");
module.exports = createVercelHandler(handler);
