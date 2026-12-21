// Mobile Navigation Toggle
const menuToggle = document.querySelector(".menu-toggle");
const primaryNav = document.querySelector(".primary-nav");

if (menuToggle && primaryNav) {
  menuToggle.addEventListener("click", () => {
    const isExpanded = menuToggle.getAttribute("aria-expanded") === "true";
    menuToggle.setAttribute("aria-expanded", String(!isExpanded));
    menuToggle.setAttribute("aria-label", isExpanded ? "Open navigation" : "Close navigation");
    primaryNav.classList.toggle("is-open", !isExpanded);
  });

  primaryNav.addEventListener("click", (event) => {
    if (event.target.closest("a") && window.matchMedia("(max-width: 768px)").matches) {
      menuToggle.setAttribute("aria-expanded", "false");
      menuToggle.setAttribute("aria-label", "Open navigation");
      primaryNav.classList.remove("is-open");
    }
  });
}

// Dynamic Copyright Year
document.querySelectorAll("[data-year]").forEach((year) => {
  year.textContent = new Date().getFullYear();
});

// Interactive RSVP Form Handler
const connectForm = document.querySelector("[data-connect-form]");
if (connectForm) {
  connectForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const nameInput = document.getElementById("full-name");
    const dateOfBirthInput = document.getElementById("date-of-birth");
    const cityAreaInput = document.getElementById("city-area");
    const phoneInput = document.getElementById("phone-number");
    const emailInput = document.getElementById("email-address");
    const serviceSelect = document.getElementById("service-choice");
    const referralSourceInput = document.getElementById("referral-source");
    const notesInput = document.getElementById("notes");
    const submitButton = connectForm.querySelector('button[type="submit"]');
    const note = document.querySelector("[data-form-note]");

    const attendeeName = nameInput ? nameInput.value.trim() : "Friend";
    const dateOfBirth = dateOfBirthInput ? dateOfBirthInput.value : "";
    const cityArea = cityAreaInput ? cityAreaInput.value.trim() : "";
    const emailText = emailInput ? emailInput.value.trim() : "";
    const serviceValue = serviceSelect ? serviceSelect.value : "";
    const serviceText =
      serviceSelect && serviceSelect.options[serviceSelect.selectedIndex]
        ? serviceSelect.options[serviceSelect.selectedIndex].text
        : "Upcoming Service";
    const phoneText = phoneInput ? phoneInput.value.trim() : "";
    const referralSource = referralSourceInput ? referralSourceInput.value.trim() : "";
    const notesText = notesInput ? notesInput.value.trim() : "";

    // Build WhatsApp pre-filled message
    let waMessage = `Hello Church4All Zimbabwe! My name is ${attendeeName}. I would like to RSVP for ${serviceText}.`;
    if (phoneText) waMessage += ` My phone is ${phoneText}.`;
    if (dateOfBirth) waMessage += ` My date of birth is ${dateOfBirth}.`;
    if (cityArea) waMessage += ` I am from ${cityArea}.`;
    if (referralSource) waMessage += ` I heard about Church4All through ${referralSource}.`;
    if (notesText) waMessage += ` Notes: ${notesText}`;
    const waUrl = `https://wa.me/263771339020?text=${encodeURIComponent(waMessage)}`;

    if (submitButton) {
      submitButton.disabled = true;
      submitButton.textContent = "Saving...";
    }

    let savedToDatabase = false;
    let errorMessage = "";

    try {
      const response = await fetch("/api/rsvp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: attendeeName,
          dateOfBirth: dateOfBirth || null,
          cityArea: cityArea || null,
          phone: phoneText,
          email: emailText || null,
          referralSource: referralSource || null,
          service: serviceValue,
          notes: notesText || null,
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result.error || "Could not save your RSVP right now.");
      }
      savedToDatabase = true;
    } catch (err) {
      errorMessage = err && err.message ? err.message : "Could not connect to server.";
    } finally {
      if (submitButton) {
        submitButton.disabled = false;
        submitButton.textContent = "Confirm";
      }
    }

    if (note) {
      note.textContent = "";

      const statusHeading = document.createElement("span");
      statusHeading.style.cssText =
        "color: #fed976; font-weight: 700; display: block; font-size: 13px; margin-bottom: 6px;";

      if (savedToDatabase) {
        statusHeading.textContent = `✓ Thank you, ${attendeeName}! Your RSVP has been saved for the Pastor.`;
      } else {
        statusHeading.textContent =
          `Your RSVP could not be saved, ${attendeeName}. Please try again later or send your confirmation using WhatsApp below.`;
        console.error("RSVP submission failed:", errorMessage);
      }

      const subText = document.createTextNode(
        "We look forward to welcoming you at Barclays House! "
      );

      const waLink = document.createElement("a");
      waLink.href = waUrl;
      waLink.target = "_blank";
      waLink.rel = "noreferrer";
      waLink.style.cssText =
        "display: inline-block; margin-top: 10px; color: #25d366; font-weight: 700; border-bottom: 1px solid #25d366;";
      waLink.textContent = "Tap here to also send your confirmation directly to WhatsApp ↗";

      note.appendChild(statusHeading);
      note.appendChild(subText);
      note.appendChild(document.createElement("br"));
      note.appendChild(waLink);
    }

    if (savedToDatabase) {
      connectForm.reset();
    }
  });
}

// Event Registration Form Handler
const eventRegistrationForm = document.querySelector("[data-event-registration-form]");
if (eventRegistrationForm) {
  const urlEventName = new URLSearchParams(window.location.search).get("event");
  if (urlEventName && urlEventName.trim()) {
    const cleanEvent = urlEventName.trim();
    eventRegistrationForm.dataset.eventName = cleanEvent;
    const eventTitleEl = document.querySelector("[data-event-title]");
    if (eventTitleEl) {
      eventTitleEl.textContent = cleanEvent;
    }
    document.title = `${cleanEvent} | Event Registration | Church4All Zimbabwe`;
  }

  eventRegistrationForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const nameInput = document.getElementById("event-full-name");
    const dateOfBirthInput = document.getElementById("event-date-of-birth");
    const cityAreaInput = document.getElementById("event-city-area");
    const phoneInput = document.getElementById("event-phone");
    const emailInput = document.getElementById("event-email");
    const referralSourceInput = document.getElementById("event-referral-source");
    const notesInput = document.getElementById("event-notes");
    const submitButton = eventRegistrationForm.querySelector('button[type="submit"]');
    const note = document.querySelector("[data-event-form-note]");

    const eventName =
      eventRegistrationForm.dataset.eventName || "The Mystery of Marriage - Church4Women";
    const fullName = nameInput ? nameInput.value.trim() : "";
    const dateOfBirth = dateOfBirthInput ? dateOfBirthInput.value : "";
    const cityArea = cityAreaInput ? cityAreaInput.value.trim() : "";
    const phone = phoneInput ? phoneInput.value.trim() : "";
    const email = emailInput ? emailInput.value.trim() : "";
    const referralSource = referralSourceInput ? referralSourceInput.value.trim() : "";
    const notesText = notesInput ? notesInput.value.trim() : "";

    // Build WhatsApp pre-filled confirmation message
    let waMessage = `Hello Church4All Zimbabwe! My name is ${fullName}. I would like to register for ${eventName}.`;
    if (phone) waMessage += ` My phone is ${phone}.`;
    if (email) waMessage += ` My email is ${email}.`;
    if (dateOfBirth) waMessage += ` My date of birth is ${dateOfBirth}.`;
    if (cityArea) waMessage += ` I am from ${cityArea}.`;
    if (referralSource) waMessage += ` I heard about this event through ${referralSource}.`;
    if (notesText) waMessage += ` Notes: ${notesText}`;
    const waUrl = `https://wa.me/263771339020?text=${encodeURIComponent(waMessage)}`;

    if (submitButton) {
      submitButton.disabled = true;
      submitButton.textContent = "Registering...";
    }

    let savedToDatabase = false;
    let errorMessage = "";

    try {
      const response = await fetch("/api/event-register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventName,
          name: fullName,
          dateOfBirth: dateOfBirth || null,
          cityArea: cityArea || null,
          phone,
          email,
          referralSource: referralSource || null,
          notes: notesText || null,
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(result.error || "Could not complete your registration right now.");
      }
      savedToDatabase = true;
    } catch (err) {
      errorMessage = err && err.message ? err.message : "Could not connect to server.";
    } finally {
      if (submitButton) {
        submitButton.disabled = false;
        submitButton.textContent = "Register Now";
      }
    }

    if (note) {
      note.textContent = "";

      const statusHeading = document.createElement("span");
      statusHeading.style.cssText = savedToDatabase
        ? "color: #fed976; font-weight: 700; display: block; font-size: 13px; margin-bottom: 6px;"
        : "color: #fca5a5; font-weight: 700; display: block; font-size: 13px; margin-bottom: 6px;";

      if (savedToDatabase) {
        statusHeading.textContent = `✓ Thank you, ${fullName}! Your registration for ${eventName} has been saved.`;
      } else {
        statusHeading.textContent =
          errorMessage && errorMessage !== "Could not connect to server."
            ? `${errorMessage} You can also send your registration via WhatsApp below.`
            : `Your registration could not be saved right now, ${fullName}. Please try again or send your details via WhatsApp below.`;
        console.error("Event registration failed:", errorMessage);
      }

      const subText = document.createTextNode(
        "We look forward to seeing you at Church4All Zimbabwe! "
      );

      const waLink = document.createElement("a");
      waLink.href = waUrl;
      waLink.target = "_blank";
      waLink.rel = "noreferrer";
      waLink.style.cssText =
        "display: inline-block; margin-top: 10px; color: #25d366; font-weight: 700; border-bottom: 1px solid #25d366;";
      waLink.textContent = "Tap here to also send your confirmation directly to WhatsApp ↗";

      note.appendChild(statusHeading);
      note.appendChild(subText);
      note.appendChild(document.createElement("br"));
      note.appendChild(waLink);
    }

    if (savedToDatabase) {
      eventRegistrationForm.reset();
    }
  });
}

// Gallery photo viewer
const galleryCards = Array.from(document.querySelectorAll(".gallery-card"));
const galleryViewer = document.querySelector(".gallery-viewer");
if (galleryCards.length && galleryViewer instanceof HTMLDialogElement) {
  const viewerImage = galleryViewer.querySelector(".gallery-viewer-image");
  const viewerCount = galleryViewer.querySelector(".gallery-viewer-count");
  const closeButton = galleryViewer.querySelector(".gallery-viewer-close");
  const previousButton = galleryViewer.querySelector(".gallery-viewer-previous");
  const nextButton = galleryViewer.querySelector(".gallery-viewer-next");
  let currentPhoto = 0;

  const showPhoto = (index) => {
    currentPhoto = (index + galleryCards.length) % galleryCards.length;
    const photo = galleryCards[currentPhoto].querySelector("img");
    viewerImage.src = photo.src;
    viewerImage.alt = photo.alt;
    viewerCount.textContent = `${currentPhoto + 1} of ${galleryCards.length}`;
  };

  galleryCards.forEach((card, index) => {
    card.addEventListener("click", () => {
      showPhoto(index);
      galleryViewer.showModal();
      closeButton.focus();
    });
  });

  closeButton.addEventListener("click", () => galleryViewer.close());
  previousButton.addEventListener("click", () => showPhoto(currentPhoto - 1));
  nextButton.addEventListener("click", () => showPhoto(currentPhoto + 1));
  galleryViewer.addEventListener("click", (event) => {
    if (event.target === galleryViewer) {
      galleryViewer.close();
    }
  });
  galleryViewer.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      showPhoto(currentPhoto - 1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      showPhoto(currentPhoto + 1);
    }
  });
}
