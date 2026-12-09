(function () {
  "use strict";

  const store = window.QueuelessStore;

  async function renderConfirmation() {
    const number = document.getElementById("confirmation-number");
    if (!number) {
      return;
    }

    const requestedId = new URLSearchParams(window.location.search).get("id");
    if (!requestedId) {
      showConfirmationError("No token was selected. Register a visitor to generate a queue token.");
      return;
    }

    let token;
    try {
      const response = await window.QueuelessApi.request(
        "get_token_status.php?token_id=" + encodeURIComponent(requestedId)
      );
      token = response.data;
    } catch (error) {
      showConfirmationError(error.message);
      return;
    }

    number.textContent = token.token_number;
    const details = document.getElementById("token-details");
    [
      ["Visitor", token.visitor_name],
      ["Service", token.service],
    ].forEach(function (item) {
      const row = document.createElement("div");
      row.className = "detail-row";
      const label = document.createElement("span");
      label.className = "detail-label";
      label.textContent = item[0];
      const value = document.createElement("strong");
      value.textContent = item[1];
      row.append(label, value);
      details.append(row);
    });

    const queuePosition = document.getElementById("queue-position");
    const estimatedWait = document.getElementById("estimated-wait");
    if (token.status === "serving") {
      queuePosition.textContent = "Now serving";
      estimatedWait.textContent = "Now";
    } else if (token.status === "waiting") {
      queuePosition.textContent = String(token.queue_position);
      estimatedWait.textContent = token.estimated_wait_minutes + " min";
    } else {
      queuePosition.textContent = store.statusLabel(token.status);
      estimatedWait.textContent = "—";
    }
  }

  function showConfirmationError(message) {
    const error = document.getElementById("confirmation-error");
    error.textContent = message;
    error.hidden = false;
    const missingTokenId = message.indexOf("No token was selected.") === 0;
    document.querySelector("#token-confirmation .success-icon").remove();
    document.querySelector("#token-confirmation .eyebrow").textContent = "TOKEN DETAILS UNAVAILABLE";
    document.querySelector("#token-confirmation h1").textContent = "Could not load token";
    document.querySelector("#token-confirmation > .muted").textContent =
      missingTokenId
        ? "Register a visitor to generate a token and open its confirmation page."
        : "Check the message above and try again with a valid token.";
    document.querySelector("#token-confirmation a[href='register.html']").textContent = "Register visitor";
    document.getElementById("confirmation-number").textContent = "—";
  }

  let queueRequestInProgress = false;

  async function renderPublicDisplay() {
    const currentNumber = document.getElementById("public-current");
    if (!currentNumber || queueRequestInProgress) {
      return;
    }
    queueRequestInProgress = true;
    const rows = document.getElementById("public-queue-rows");
    const empty = document.getElementById("public-empty");
    try {
      const response = await window.QueuelessApi.request("public_display.php");
      const queue = response.data;
      const current = queue.currently_serving;
      currentNumber.textContent = current ? current.token_number : "—";
      document.getElementById("public-current-service").textContent = current
        ? current.service + " · " + current.visitor_name
        : "No token being served";
      document.getElementById("public-waiting").textContent = String(queue.waiting_visitors);
      document.getElementById("public-average").textContent = String(queue.average_wait_minutes);

      rows.replaceChildren();
      queue.upcoming_tokens.forEach(function (token) {
        const row = document.createElement("tr");
        [token.token_number, token.service, token.visitor_name].forEach(function (value) {
          const cell = document.createElement("td");
          cell.textContent = value;
          row.append(cell);
        });
        const statusCell = document.createElement("td");
        statusCell.append(store.statusBadge(token.status));
        row.append(statusCell);
        rows.append(row);
      });
      empty.hidden = queue.upcoming_tokens.length !== 0;
      empty.textContent = "No visitors are currently waiting.";
    } catch (error) {
      rows.replaceChildren();
      currentNumber.textContent = "—";
      document.getElementById("public-current-service").textContent = "Queue data unavailable";
      document.getElementById("public-waiting").textContent = "—";
      document.getElementById("public-average").textContent = "—";
      empty.textContent = error.message;
      empty.hidden = false;
    } finally {
      queueRequestInProgress = false;
    }
  }

  renderConfirmation();
  renderPublicDisplay();
  if (document.getElementById("public-current")) {
    window.setInterval(renderPublicDisplay, 3000);
  }
})();
