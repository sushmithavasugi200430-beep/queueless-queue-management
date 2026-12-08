(function () {
  "use strict";

  const store = window.QueuelessStore;

  function renderConfirmation() {
    const number = document.getElementById("confirmation-number");
    if (!number) {
      return;
    }

    const requestedId = new URLSearchParams(window.location.search).get("id");
    const tokens = store.getTokens();
    const token = tokens.find(function (item) {
      return item.id === requestedId;
    }) || tokens[tokens.length - 1];

    if (!token) {
      document.getElementById("token-confirmation").innerHTML =
        '<p class="eyebrow">TOKEN NOT FOUND</p><h1>No token details available</h1><p class="muted">Register a visitor to generate a queue token.</p><a class="button" href="register.html">Register visitor</a>';
      return;
    }

    number.textContent = token.id;
    const details = document.getElementById("token-details");
    [
      ["Visitor", token.visitorName],
      ["Service", token.service],
      ["Mobile", token.mobile]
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

    const waiting = store.getWaiting(tokens);
    const queuePosition = document.getElementById("queue-position");
    const estimatedWait = document.getElementById("estimated-wait");
    if (token.status === "serving") {
      queuePosition.textContent = "Now serving";
      estimatedWait.textContent = "Now";
    } else if (token.status === "waiting") {
      const position = waiting.findIndex(function (item) {
        return item.id === token.id;
      }) + 1;
      queuePosition.textContent = String(position);
      estimatedWait.textContent = (position * store.averageServiceMinutes) + " min";
    } else {
      queuePosition.textContent = store.statusLabel(token.status);
      estimatedWait.textContent = "—";
    }
  }

  function renderPublicDisplay() {
    const currentNumber = document.getElementById("public-current");
    if (!currentNumber) {
      return;
    }
    const tokens = store.getTokens();
    const current = store.getCurrent(tokens);
    const waiting = store.getWaiting(tokens);

    currentNumber.textContent = current ? current.id : "—";
    document.getElementById("public-current-service").textContent = current
      ? current.service + " · " + current.visitorName
      : "No token being served";
    document.getElementById("public-waiting").textContent = String(waiting.length);
    document.getElementById("public-average").textContent = String(store.averageServiceMinutes);

    const rows = document.getElementById("public-queue-rows");
    const empty = document.getElementById("public-empty");
    rows.replaceChildren();
    waiting.forEach(function (token) {
      const row = document.createElement("tr");
      [token.id, token.service, token.visitorName].forEach(function (value) {
        const cell = document.createElement("td");
        cell.textContent = value;
        row.append(cell);
      });
      const statusCell = document.createElement("td");
      statusCell.append(store.statusBadge(token.status));
      row.append(statusCell);
      rows.append(row);
    });
    empty.hidden = waiting.length !== 0;
  }

  renderConfirmation();
  renderPublicDisplay();
  window.addEventListener("queueless:tokens-updated", renderPublicDisplay);
  window.addEventListener("storage", renderPublicDisplay);
  if (document.getElementById("public-current")) {
    window.setInterval(renderPublicDisplay, 3000);
  }
})();
