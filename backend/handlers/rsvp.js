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

const ALLOWED_SERVICES = new Set(["service", "rsvp", "volunteer", "other"]);

async function handleRsvp(req) {
  if (req.method === "OPTIONS") return optionsResponse();
  if (req.method !== "POST") {
    throw new HttpError(405, "Method not allowed. Use POST.");
  }

  const body = parseJsonBody(req);

  const eventName = cleanString(body.eventName || body.event_name || body.event, 180);
  const fullName = cleanRequiredString(body.name || body.fullName, "Full Name", 2, 150);
  const phone = cleanPhone(body.phone);
  const dateOfBirth = cleanDate(body.dateOfBirth || body["date-of-birth"], "Date of Birth");
  const cityArea = cleanString(body.cityArea || body["city-area"], 120);
  const email = cleanEmail(body.email);
  const referralSource = cleanString(body.referralSource || body["referral-source"], 150);
  const rawNotes = cleanString(body.notes, 2000);

  // Route legacy event registration requests posted to /api/rsvp into event_registrations
  if (eventName) {
    if (!email) {
      throw new HttpError(400, "Email address is required for event registration.");
    }
    const memberNotes = rawNotes
      ? `Event Registration: ${eventName} | ${rawNotes}`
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

    const insertedRegistrations = await restRequest("event_registrations", {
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
        notes: rawNotes,
        status: "new",
      },
      useServiceRole: true,
      prefer: "return=representation",
    });

    const savedReg = Array.isArray(insertedRegistrations) ? insertedRegistrations[0] : null;
    return json(201, {
      ok: true,
      message: `Your registration for ${eventName} has been saved.`,
      registrationId: savedReg ? savedReg.id : null,
      rsvpId: savedReg ? savedReg.id : null,
      memberId,
      eventName,
    });
  }

  const serviceChoice = cleanString(body.service || body.serviceChoice, 30);

  if (!serviceChoice || !ALLOWED_SERVICES.has(serviceChoice)) {
    throw new HttpError(400, "Please select a valid service or event option.");
  }

  // Upsert / match existing member by normalized phone so birthdays are tracked centrally
  const memberId = await syncMemberFromSubmission({
    fullName,
    phone,
    dateOfBirth,
    email,
    cityArea,
    referralSource,
    department: serviceChoice === "volunteer" ? "Volunteers" : "General",
    membershipStatus: serviceChoice === "volunteer" ? "volunteer" : "visitor",
    notes: rawNotes,
    source: "website_rsvp",
  });

  const insertedRsvps = await restRequest("rsvps", {
    method: "POST",
    body: {
      member_id: memberId,
      full_name: fullName,
      date_of_birth: dateOfBirth,
      city_area: cityArea,
      phone,
      email,
      referral_source: referralSource,
      service_choice: serviceChoice,
      notes: rawNotes,
      status: "new",
    },
    useServiceRole: true,
    prefer: "return=representation",
  });

  const saved = Array.isArray(insertedRsvps) ? insertedRsvps[0] : null;
  return json(201, {
    ok: true,
    message: "Your RSVP has been saved.",
    rsvpId: saved ? saved.id : null,
    memberId,
  });
}

module.exports = async function rsvpHandler(req) {
  try {
    return await handleRsvp(req);
  } catch (error) {
    return handleError(error);
  }
};
