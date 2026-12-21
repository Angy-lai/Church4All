"use strict";

const {
  HttpError,
  json,
  optionsResponse,
  parseJsonBody,
  cleanString,
  cleanRequiredString,
  cleanDate,
  cleanEmail,
  cleanPhone,
  handleError,
} = require("../http");
const { restRequest } = require("../supabase");
const { syncMemberFromSubmission } = require("../member-sync");

async function handleEventRegister(req) {
  if (req.method === "OPTIONS") return optionsResponse();
  if (req.method !== "POST") {
    throw new HttpError(405, "Method not allowed. Use POST.");
  }

  const body = parseJsonBody(req);

  const eventName = cleanRequiredString(
    body.eventName || body.event_name || body.event,
    "Event Name",
    2,
    180
  );
  const fullName = cleanRequiredString(body.name || body.fullName || body.full_name, "Full Name", 2, 150);
  const phone = cleanPhone(body.phone);
  const dateOfBirth = cleanDate(body.dateOfBirth || body["date-of-birth"] || body.date_of_birth, "Date of Birth");
  const cityArea = cleanString(body.cityArea || body["city-area"] || body.city_area, 120);
  const email = cleanEmail(body.email);
  const referralSource = cleanString(
    body.referralSource || body["referral-source"] || body.referral_source,
    150
  );
  const notes = cleanString(body.notes, 2000);

  if (!email) {
    throw new HttpError(400, "Email address is required for event registration.");
  }

  const memberNotes = notes
    ? `Event Registration: ${eventName} | ${notes}`
    : `Event Registration: ${eventName}`;

  const memberId = await syncMemberFromSubmission({
    fullName,
    phone,
    dateOfBirth,
    email,
    cityArea,
    referralSource,
    department: "General",
    membershipStatus: "visitor",
    notes: memberNotes,
    source: "website_rsvp",
  });

  const inserted = await restRequest("event_registrations", {
    method: "POST",
    body: {
      member_id: memberId,
      event_name: eventName,
      full_name: fullName,
      date_of_birth: dateOfBirth,
      city_area: cityArea,
      phone,
      email,
      referral_source: referralSource,
      notes,
      status: "new",
    },
    useServiceRole: true,
    prefer: "return=representation",
  });

  const saved = Array.isArray(inserted) ? inserted[0] : null;
  return json(201, {
    ok: true,
    message: `Your registration for ${eventName} has been saved.`,
    registrationId: saved ? saved.id : null,
    memberId,
    eventName,
  });
}

module.exports = async function eventRegisterHandler(req) {
  try {
    return await handleEventRegister(req);
  } catch (error) {
    return handleError(error);
  }
};
