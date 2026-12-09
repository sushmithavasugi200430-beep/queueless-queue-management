(function () {
  "use strict";

  const form = document.getElementById("registration-form");
  if (!form) {
    return;
  }

  const error = document.getElementById("registration-error");

  function showError(message) {
    error.textContent = message;
    error.hidden = false;
  }

  form.addEventListener("submit", async function (event) {
    event.preventDefault();
    error.hidden = true;

    const formData = new FormData(form);
    const service = String(formData.get("service") || "").trim();
    const visitorName = String(formData.get("visitorName") || "").trim();
    const mobile = String(formData.get("mobile") || "").trim();
    const mobileDigits = mobile.replace(/\D/g, "");

    if (!service || !visitorName || !mobile) {
      showError("Please complete all fields before generating a token.");
      return;
    }
    if (visitorName.length < 2) {
      showError("Please enter a valid visitor name.");
      return;
    }
    if (!/^\+?[\d\s().-]+$/.test(mobile) || mobileDigits.length < 7 || mobileDigits.length > 15) {
      showError("Please enter a valid mobile number (7–15 digits).");
      return;
    }

    const submitButton = form.querySelector('button[type="submit"]');
    submitButton.disabled = true;
    try {
      const response = await window.QueuelessApi.request("register_visitor.php", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          service: service,
          visitor_name: visitorName,
          mobile: mobile
        })
      });
      window.location.href = "token-confirmation.html?id=" + encodeURIComponent(response.data.id);
    } catch (requestError) {
      showError(requestError.message);
      submitButton.disabled = false;
    }
  });
})();
