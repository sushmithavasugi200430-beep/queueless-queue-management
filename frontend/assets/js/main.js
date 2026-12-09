(function () {
  "use strict";

  const STORAGE_KEY = "queueless.tokens.v1";
  const AVERAGE_SERVICE_MINUTES = 5;
  const API_BASE_URL = new URL("../backend/api/", window.location.href).toString();

  function minutesAgo(minutes) {
    return new Date(Date.now() - minutes * 60 * 1000).toISOString();
  }

  const SAMPLE_TOKENS = [
    { id: "Q001", visitorName: "Aarav Sharma", mobile: "98765 43210", service: "Student Services", status: "serving", createdAt: minutesAgo(28), calledAt: minutesAgo(12) },
    { id: "Q002", visitorName: "Diya Patel", mobile: "91234 56780", service: "Accounts", status: "waiting", createdAt: minutesAgo(19) },
    { id: "Q003", visitorName: "Rohan Mehta", mobile: "99887 76655", service: "Admissions", status: "waiting", createdAt: minutesAgo(11) },
    { id: "Q004", visitorName: "Mira Nair", mobile: "90011 22334", service: "General Enquiry", status: "completed", createdAt: minutesAgo(48), completedAt: minutesAgo(31) },
    { id: "Q005", visitorName: "Kabir Rao", mobile: "95566 77889", service: "Student Services", status: "skipped", createdAt: minutesAgo(40), skippedAt: minutesAgo(24) }
  ];

  function getTokens() {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === null) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(SAMPLE_TOKENS));
      return SAMPLE_TOKENS.slice();
    }

    const tokens = JSON.parse(stored);
    if (!Array.isArray(tokens)) {
      throw new Error("Saved queue data is invalid.");
    }
    return tokens;
  }

  function saveTokens(tokens) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tokens));
    window.dispatchEvent(new CustomEvent("queueless:tokens-updated"));
  }

  function sortByCreatedAt(tokens) {
    return tokens.slice().sort(function (left, right) {
      return new Date(left.createdAt).getTime() - new Date(right.createdAt).getTime();
    });
  }

  function getWaiting(tokens) {
    return sortByCreatedAt(tokens.filter(function (token) {
      return token.status === "waiting";
    }));
  }

  function getCurrent(tokens) {
    return tokens.find(function (token) {
      return token.status === "serving";
    }) || null;
  }

  function nextTokenId(tokens) {
    const highest = tokens.reduce(function (currentHighest, token) {
      const match = /^Q(\d+)$/.exec(token.id);
      return match ? Math.max(currentHighest, Number(match[1])) : currentHighest;
    }, 0);
    return "Q" + String(highest + 1).padStart(3, "0");
  }

  function addToken(details) {
    const tokens = getTokens();
    const token = {
      id: nextTokenId(tokens),
      visitorName: details.visitorName,
      mobile: details.mobile,
      service: details.service,
      status: "waiting",
      createdAt: new Date().toISOString()
    };
    tokens.push(token);
    saveTokens(tokens);
    return token;
  }

  function updateToken(id, changes) {
    const tokens = getTokens();
    const index = tokens.findIndex(function (token) {
      return token.id === id;
    });
    if (index < 0) {
      return false;
    }
    tokens[index] = Object.assign({}, tokens[index], changes);
    saveTokens(tokens);
    return true;
  }

  function setStatus(id, status) {
    const timestamps = {
      serving: "calledAt",
      completed: "completedAt",
      skipped: "skippedAt"
    };
    const changes = { status: status };
    if (timestamps[status]) {
      changes[timestamps[status]] = new Date().toISOString();
    }
    return updateToken(id, changes);
  }

  function statusLabel(status) {
    const labels = {
      waiting: "Waiting",
      serving: "Serving",
      completed: "Completed",
      skipped: "Skipped"
    };
    return labels[status] || "Unknown";
  }

  function statusBadge(status) {
    const badge = document.createElement("span");
    badge.className = "status-badge status-" + status;
    badge.textContent = statusLabel(status);
    return badge;
  }

  function formatTime(value) {
    if (!value) {
      return "—";
    }
    return new Intl.DateTimeFormat(undefined, {
      hour: "numeric",
      minute: "2-digit"
    }).format(new Date(value));
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (character) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      }[character];
    });
  }

  async function requestApi(endpoint, options) {
    const response = await fetch(new URL(endpoint, API_BASE_URL), options);
    let payload;
    try {
      payload = await response.json();
    } catch (error) {
      throw new Error("The server returned an invalid response.");
    }
    if (!payload || typeof payload !== "object") {
      throw new Error("The server returned an invalid response.");
    }
    if (!response.ok || payload.success !== true) {
      throw new Error(payload.message || "The request could not be completed.");
    }
    return payload;
  }

  async function renderLandingPreview() {
    const currentElement = document.getElementById("landing-current");
    if (!currentElement) {
      return;
    }
    const nextElement = document.getElementById("landing-next");
    try {
      const response = await requestApi("public_display.php");
      const queue = response.data;
      const current = queue.currently_serving;
      currentElement.textContent = current ? current.token_number : "—";
      nextElement.replaceChildren();
      if (queue.upcoming_tokens.length === 0) {
        nextElement.textContent = "No visitors waiting";
        return;
      }
      queue.upcoming_tokens.slice(0, 3).forEach(function (token) {
        const row = document.createElement("div");
        row.className = "preview-row";
        const number = document.createElement("strong");
        number.textContent = token.token_number;
        const service = document.createElement("span");
        service.textContent = token.service;
        row.append(number, service);
        nextElement.append(row);
      });
    } catch (error) {
      currentElement.textContent = "—";
      nextElement.textContent = error.message;
    }
  }

  document.querySelectorAll("[data-current-year]").forEach(function (element) {
    element.textContent = new Date().getFullYear();
  });
  renderLandingPreview();

  window.QueuelessStore = {
    averageServiceMinutes: AVERAGE_SERVICE_MINUTES,
    addToken: addToken,
    escapeHtml: escapeHtml,
    formatTime: formatTime,
    getCurrent: getCurrent,
    getTokens: getTokens,
    getWaiting: getWaiting,
    saveTokens: saveTokens,
    setStatus: setStatus,
    statusBadge: statusBadge,
    statusLabel: statusLabel,
    updateToken: updateToken
  };
  window.QueuelessApi = {
    request: requestApi
  };
})();
