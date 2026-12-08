(function () {
  "use strict";

  const store = window.QueuelessStore;
  const currentNumber = document.getElementById("control-current-number");
  if (!currentNumber) {
    return;
  }

  const completeButton = document.getElementById("complete-token");
  const skipButton = document.getElementById("skip-token");
  const callNextButton = document.getElementById("call-next");
  const message = document.getElementById("queue-message");

  function showMessage(text) {
    message.textContent = text;
    message.hidden = !text;
  }

  function renderQueue() {
    const tokens = store.getTokens();
    const current = store.getCurrent(tokens);
    const waiting = store.getWaiting(tokens);
    const details = document.getElementById("control-current-details");

    currentNumber.textContent = current ? current.id : "—";
    details.replaceChildren();
    if (current) {
      const name = document.createElement("p");
      name.className = "current-name";
      name.textContent = current.visitorName;
      const service = document.createElement("p");
      service.className = "muted";
      service.textContent = current.service + " · " + current.mobile;
      details.append(name, service);
    } else {
      const empty = document.createElement("p");
      empty.className = "muted";
      empty.textContent = "No token is currently being served.";
      details.append(empty);
    }

    completeButton.disabled = !current;
    skipButton.disabled = !current;
    callNextButton.disabled = waiting.length === 0;
    document.getElementById("control-waiting-count").textContent = String(waiting.length);

    const list = document.getElementById("waiting-token-list");
    list.replaceChildren();
    waiting.forEach(function (token, index) {
      const row = document.createElement("div");
      row.className = "waiting-row";
      const number = document.createElement("strong");
      number.className = "waiting-number";
      number.textContent = token.id;
      const visitor = document.createElement("span");
      visitor.className = "waiting-visitor";
      visitor.textContent = token.visitorName;
      const service = document.createElement("span");
      service.className = "waiting-service";
      service.textContent = token.service;
      const position = document.createElement("span");
      position.className = "waiting-position";
      position.textContent = "Next " + (index + 1);
      row.append(number, visitor, service, position);
      list.append(row);
    });
    document.getElementById("waiting-empty").hidden = waiting.length !== 0;
  }

  completeButton.addEventListener("click", function () {
    const current = store.getCurrent(store.getTokens());
    if (current && store.setStatus(current.id, "completed")) {
      showMessage(current.id + " marked as completed.");
    }
  });

  skipButton.addEventListener("click", function () {
    const current = store.getCurrent(store.getTokens());
    if (current && store.setStatus(current.id, "skipped")) {
      showMessage(current.id + " skipped. Call the next token when ready.");
    }
  });

  callNextButton.addEventListener("click", function () {
    const tokens = store.getTokens();
    if (store.getCurrent(tokens)) {
      showMessage("Complete or skip the current token before calling the next visitor.");
      return;
    }
    const next = store.getWaiting(tokens)[0];
    if (!next) {
      showMessage("There are no waiting tokens.");
      return;
    }
    store.setStatus(next.id, "serving");
    showMessage(next.id + " is now being served.");
  });

  window.addEventListener("queueless:tokens-updated", renderQueue);
  window.addEventListener("storage", renderQueue);
  renderQueue();
})();
