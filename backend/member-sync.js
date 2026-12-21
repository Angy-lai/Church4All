"use strict";

const { restRequest } = require("./supabase");

function normalizePhoneDigits(phone) {
  return String(phone || "").replace(/[^\d]/g, "");
}

/**
 * Find an existing member by exact phone or digit-normalized phone,
 * filling in any missing contact/birthday fields. Otherwise create a new member.
 */
async function syncMemberFromSubmission({
  fullName,
  phone,
  dateOfBirth = null,
  email = null,
  cityArea = null,
  referralSource = null,
  department = "General",
  membershipStatus = "visitor",
  notes = null,
  source = "website_rsvp",
}) {
  let existing = null;

  const exactMatches = await restRequest(
    `members?phone=eq.${encodeURIComponent(phone)}&select=id,phone,date_of_birth,email,city_area,referral_source&limit=1`,
    {
      method: "GET",
      useServiceRole: true,
    }
  );

  if (Array.isArray(exactMatches) && exactMatches.length > 0) {
    existing = exactMatches[0];
  } else {
    const targetDigits = normalizePhoneDigits(phone);
    if (targetDigits.length >= 6) {
      const candidates = await restRequest(
        "members?select=id,phone,date_of_birth,email,city_area,referral_source",
        {
          method: "GET",
          useServiceRole: true,
        }
      );
      if (Array.isArray(candidates)) {
        existing =
          candidates.find((m) => normalizePhoneDigits(m.phone) === targetDigits) || null;
      }
    }
  }

  if (existing) {
    const patch = {};
    if (!existing.date_of_birth && dateOfBirth) patch.date_of_birth = dateOfBirth;
    if (!existing.email && email) patch.email = email;
    if (!existing.city_area && cityArea) patch.city_area = cityArea;
    if (!existing.referral_source && referralSource) patch.referral_source = referralSource;

    if (Object.keys(patch).length > 0) {
      await restRequest(`members?id=eq.${encodeURIComponent(existing.id)}`, {
        method: "PATCH",
        body: patch,
        useServiceRole: true,
      });
    }
    return existing.id;
  }

  const insertedMembers = await restRequest("members", {
    method: "POST",
    body: {
      full_name: fullName,
      date_of_birth: dateOfBirth,
      phone,
      email,
      city_area: cityArea,
      department,
      membership_status: membershipStatus,
      referral_source: referralSource,
      notes,
      source,
    },
    useServiceRole: true,
    prefer: "return=representation",
  });

  return Array.isArray(insertedMembers) && insertedMembers[0]
    ? insertedMembers[0].id
    : null;
}

module.exports = {
  normalizePhoneDigits,
  syncMemberFromSubmission,
};
