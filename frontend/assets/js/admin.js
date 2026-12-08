(function () {
  "use strict";

  const store = window.QueuelessStore;

  function renderDashboard() {
    const total = document.getElementById("dashboard-total");
    if (!total) {
      return;
    }

    const tokens = store.getTokens();
    total.textContent = String(tokens.length);
    document.getElementById("dashboard-waiting").textContent = String(tokens.filter(function (token) {
      return token.status === "waiting";
    }).length);
    document.getElementById("dashboard-completed").textContent = String(tokens.filter(function (token) {
      return token.status === "completed";
    }).length);
    document.getElementById("dashboard-average").textContent = String(store.averageServiceMinutes);

    const recent = document.getElementById("dashboard-recent");
    recent.replaceChildren();
    tokens.slice().sort(function (left, right) {
      return new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime();
    }).slice(0, 5).forEach(function (token) {
      const row = document.createElement("tr");
      [token.id, token.visitorName, token.service, store.formatTime(token.createdAt)].forEach(function (value) {
        const cell = document.createElement("td");
        cell.textContent = value;
        row.append(cell);
      });
      const status = document.createElement("td");
      status.append(store.statusBadge(token.status));
      row.append(status);
      recent.append(row);
    });
  }

  function renderTokenTable() {
    const table = document.getElementById("token-management-rows");
    if (!table) {
      return;
    }

    const query = document.getElementById("token-search").value.trim().toLowerCase();
    const filter = document.getElementById("token-status-filter").value;
    const tokens = store.getTokens().slice().sort(function (left, right) {
      return new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime();
    }).filter(function (token) {
      const matchesQuery = [token.id, token.visitorName, token.mobile, token.service]
        .some(function (value) { return value.toLowerCase().includes(query); });
      return matchesQuery && (filter === "all" || token.status === filter);
    });

    table.replaceChildren();
    tokens.forEach(function (token) {
      const row = document.createElement("tr");
      [token.id, token.visitorName, token.mobile, token.service, store.formatTime(token.createdAt)].forEach(function (value) {
        const cell = document.createElement("td");
        cell.textContent = value;
        row.append(cell);
      });
      const statusCell = document.createElement("td");
      statusCell.append(store.statusBadge(token.status));
      row.append(statusCell);
      const actionCell = document.createElement("td");
      const viewButton = document.createElement("button");
      viewButton.type = "button";
      viewButton.className = "table-action";
      viewButton.dataset.tokenId = token.id;
      viewButton.textContent = "View";
      actionCell.append(viewButton);
      if (token.status === "completed" || token.status === "skipped") {
        const editLink = document.createElement("a");
        editLink.className = "table-action";
        editLink.href = "closed-token-edit.html?id=" + encodeURIComponent(token.id);
        editLink.textContent = "Edit";
        actionCell.append(editLink);
      }
      row.append(actionCell);
      table.append(row);
    });

    document.getElementById("token-management-empty").hidden = tokens.length !== 0;
    document.getElementById("token-table-count").textContent =
      "Showing " + tokens.length + (tokens.length === 1 ? " token" : " tokens");
  }

  function renderTokenDetails(token) {
    const content = document.getElementById("token-dialog-content");
    content.replaceChildren();
    const fields = [
      ["Token", token.id],
      ["Visitor", token.visitorName],
      ["Mobile", token.mobile],
      ["Service", token.service],
      ["Created", store.formatTime(token.createdAt)],
      ["Status", store.statusLabel(token.status)]
    ];
    fields.forEach(function (field) {
      const row = document.createElement("div");
      row.className = "detail-row";
      const label = document.createElement("span");
      label.className = "detail-label";
      label.textContent = field[0];
      const value = document.createElement("strong");
      value.textContent = field[1];
      row.append(label, value);
      content.append(row);
    });
    if (token.status === "completed" || token.status === "skipped") {
      const link = document.createElement("a");
      link.className = "button button-full dialog-edit-link";
      link.href = "closed-token-edit.html?id=" + encodeURIComponent(token.id);
      link.textContent = "Edit closed token";
      content.append(link);
    }
  }

  function initializeLogin() {
    const form = document.getElementById("admin-login-form");
    if (!form) {
      return;
    }
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      const username = document.getElementById("username").value.trim();
      const password = document.getElementById("password").value;
      const error = document.getElementById("login-error");
      if (!username || !password) {
        error.textContent = "Enter both a username and password to continue.";
        error.hidden = false;
        return;
      }
      window.location.href = "admin-dashboard.html";
    });
  }

  function initializeTokenManagement() {
    const search = document.getElementById("token-search");
    if (!search) {
      return;
    }
    const filter = document.getElementById("token-status-filter");
    const table = document.getElementById("token-management-rows");
    const dialog = document.getElementById("token-detail-dialog");
    search.addEventListener("input", renderTokenTable);
    filter.addEventListener("change", renderTokenTable);
    table.addEventListener("click", function (event) {
      const button = event.target.closest("[data-token-id]");
      if (!button) {
        return;
      }
      const token = store.getTokens().find(function (item) {
        return item.id === button.dataset.tokenId;
      });
      if (token) {
        renderTokenDetails(token);
        dialog.showModal();
      }
    });
    dialog.querySelector("[data-close-dialog]").addEventListener("click", function () {
      dialog.close();
    });
    dialog.addEventListener("click", function (event) {
      if (event.target === dialog) {
        dialog.close();
      }
    });
    renderTokenTable();
  }

  function initializeClosedTokenEditor() {
    const form = document.getElementById("closed-token-form");
    if (!form) {
      return;
    }
    const id = new URLSearchParams(window.location.search).get("id");
    const token = store.getTokens().find(function (item) {
      return item.id === id && (item.status === "completed" || item.status === "skipped");
    });
    const error = document.getElementById("closed-token-error");
    const summary = document.getElementById("closed-token-summary");
    if (!token) {
      summary.textContent = "Closed token not found. Choose a completed or skipped token from Token Management.";
      error.textContent = "No editable closed token was selected.";
      error.hidden = false;
      form.querySelectorAll("input, select, button").forEach(function (element) {
        element.disabled = true;
      });
      return;
    }

    [
      ["Token", token.id],
      ["Status", store.statusLabel(token.status)],
      ["Visitor", token.visitorName],
      ["Mobile", token.mobile],
      ["Service", token.service]
    ].forEach(function (field) {
      const item = document.createElement("div");
      item.className = "closed-summary-item";
      const label = document.createElement("span");
      label.className = "detail-label";
      label.textContent = field[0];
      const value = document.createElement("strong");
      value.textContent = field[1];
      item.append(label, value);
      summary.append(item);
    });
    document.getElementById("edit-name").value = token.visitorName;
    document.getElementById("edit-mobile").value = token.mobile;
    document.getElementById("edit-service").value = token.service;

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      error.hidden = true;
      document.getElementById("closed-token-success").hidden = true;
      const visitorName = document.getElementById("edit-name").value.trim();
      const mobile = document.getElementById("edit-mobile").value.trim();
      const service = document.getElementById("edit-service").value;
      const mobileDigits = mobile.replace(/\D/g, "");
      if (visitorName.length < 2) {
        error.textContent = "Please enter a valid visitor name.";
        error.hidden = false;
        return;
      }
      if (!/^\+?[\d\s().-]+$/.test(mobile) || mobileDigits.length < 7 || mobileDigits.length > 15) {
        error.textContent = "Please enter a valid mobile number (7–15 digits).";
        error.hidden = false;
        return;
      }
      if (!store.updateToken(token.id, {
        visitorName: visitorName,
        mobile: mobile,
        service: service
      })) {
        error.textContent = "The token could not be updated. Please return to Token Management and try again.";
        error.hidden = false;
        return;
      }
      document.getElementById("closed-token-success").hidden = false;
    });
  }

  initializeLogin();
  initializeTokenManagement();
  initializeClosedTokenEditor();
  renderDashboard();
  window.addEventListener("queueless:tokens-updated", function () {
    renderDashboard();
    renderTokenTable();
  });
  window.addEventListener("storage", function () {
    renderDashboard();
    renderTokenTable();
  });
})();
