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

const ALLOWED_SERVICES = new Set(["service", "rsvp", "volunteer", "other"]);

async function handleRsvp(req) {
  if (req.method === "OPTIONS") return optionsResponse();
  if (req.method !== "POST") {
    throw new HttpError(405, "Method not allowed. Use POST.");
  }

  const body = parseJsonBody(req);

  const eventName = cleanString(body.eventName, 180);
  const fullName = cleanRequiredString(body.name || body.fullName, "Full Name", 2, 150);
  const phone = cleanPhone(body.phone);
  const dateOfBirth = cleanDate(body.dateOfBirth || body["date-of-birth"], "Date of Birth");
  const cityArea = cleanString(body.cityArea || body["city-area"], 120);
  const email = cleanEmail(body.email);
  const referralSource = cleanString(body.referralSource || body["referral-source"], 150);
  const serviceChoice = cleanString(body.service || body.serviceChoice, 30) || (eventName ? "rsvp" : null);
  const rawNotes = cleanString(body.notes, 1800);
  const notes = eventName
    ? rawNotes
      ? `Event Registration: ${eventName} | ${rawNotes}`
      : `Event Registration: ${eventName}`
    : rawNotes;

  if (eventName && !email) {
    throw new HttpError(400, "Email address is required for event registration.");
  }

  if (!serviceChoice || !ALLOWED_SERVICES.has(serviceChoice)) {
    throw new HttpError(400, "Please select a valid service or event option.");
  }

  // Upsert / match existing member by normalized phone so birthdays are tracked centrally
  let memberId = null;
  const existingMembers = await restRequest(
    `members?phone=eq.${encodeURIComponent(phone)}&select=id,date_of_birth,email,city_area&limit=1`,
    {
      method: "GET",
      useServiceRole: true,
    }
  );

  if (Array.isArray(existingMembers) && existingMembers.length > 0) {
    const existing = existingMembers[0];
    memberId = existing.id;
    const patch = {};
    if (!existing.date_of_birth && dateOfBirth) patch.date_of_birth = dateOfBirth;
    if (!existing.email && email) patch.email = email;
    if (!existing.city_area && cityArea) patch.city_area = cityArea;

    if (Object.keys(patch).length > 0) {
      await restRequest(`members?id=eq.${encodeURIComponent(memberId)}`, {
        method: "PATCH",
        body: patch,
        useServiceRole: true,
      });
    }
  } else {
    const insertedMembers = await restRequest("members", {
      method: "POST",
      body: {
        full_name: fullName,
        date_of_birth: dateOfBirth,
        phone,
        email,
        city_area: cityArea,
        department: serviceChoice === "volunteer" ? "Volunteers" : "General",
        membership_status: serviceChoice === "volunteer" ? "volunteer" : "visitor",
        referral_source: referralSource,
        notes,
        source: "website_rsvp",
      },
      useServiceRole: true,
      prefer: "return=representation",
    });
    if (Array.isArray(insertedMembers) && insertedMembers[0]) {
      memberId = insertedMembers[0].id;
    }
  }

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
      notes,
      status: "new",
    },
    useServiceRole: true,
    prefer: "return=representation",
  });

  const saved = Array.isArray(insertedRsvps) ? insertedRsvps[0] : null;
  return json(201, {
    ok: true,
    message: eventName
      ? `Your registration for ${eventName} has been saved.`
      : "Your RSVP has been saved.",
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
