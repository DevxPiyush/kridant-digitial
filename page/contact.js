function setupContact() {
  const form = document.querySelector("#brand-contact-form");
  if (!form) return;

  const status = form.querySelector(".contact-form-status");
  const submitButton = form.querySelector('button[type="submit"]');
  if (!status || !(submitButton instanceof HTMLButtonElement)) {
    console.error("The contact form is missing its status message or submit button.");
    return;
  }

  const fields = form.querySelectorAll("input[required], textarea[required]");
  fields.forEach((field) => {
    field.addEventListener("input", () => field.setCustomValidity(""));
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (submitButton.disabled) return;

    for (const field of fields) {
      if (!field.value.trim()) {
        field.setCustomValidity("Please enter more than just spaces.");
        field.reportValidity();
        return;
      }
    }

    submitButton.disabled = true;
    form.setAttribute("aria-busy", "true");
    status.textContent = "Sending your message...";
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);

    try {
      const response = await fetch(form.action, {
        method: "POST",
        body: new FormData(form),
        headers: { Accept: "application/json" },
        signal: controller.signal,
      });

      if (!response.ok) {
        console.error(`Formspree submission failed with status ${response.status}.`);
        status.textContent = "We couldn’t send your message. Please try again or email us directly.";
        return;
      }

      form.reset();
      status.textContent = "Thanks! Your message has been sent. We’ll be in touch soon.";
    } catch (error) {
      status.textContent = error.name === "AbortError"
        ? "We couldn’t confirm delivery in time. Your message is still here. Please check before resending."
        : "We couldn’t send your message. Check your connection and try again, or email us directly.";
    } finally {
      clearTimeout(timeout);
      submitButton.disabled = false;
      form.removeAttribute("aria-busy");
    }
  });
}
