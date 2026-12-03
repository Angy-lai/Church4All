"use strict";
const { createVercelHandler } = require("../backend/adapters/vercel");
const handler = require("../backend/handlers/members");
module.exports = createVercelHandler(handler);
