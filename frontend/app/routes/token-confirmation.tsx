import { useCallback, useEffect, useRef, useState } from "react";
import { Navbar } from "../components/Navbar";
import { useQueue } from "../context/QueueContext";
import type { QueueToken } from "../types/queue";

const SAMPLE_TOKEN: QueueToken = {
  id: "sample-A-042",
  tokenNumber: "A-042",
  visitorName: "Rahul Sharma",
  phone: "+91 98765 43210",
  purpose: "Student Services",
  counterName: "",
  status: "waiting",
  createdAt: "07 Dec 2026, 10:42 AM",
  estimatedWaitMinutes: 15,
};

function statusLabel(status: QueueToken["status"]): string {
  if (status === "closed") return "Skipped";
  return status.charAt(0).toUpperCase() + status.slice(1);
}

export function meta() {
  return [
    { title: "Token Confirmation | Queueless" },
    { name: "description", content: "View your queue token confirmation" },
  ];
}

export default function TokenConfirmation() {
  const { checkTokenStatus, cancelWaitingToken, refreshPublicQueue, tokens, queueStatus } =
    useQueue();
  const [token, setToken] = useState(SAMPLE_TOKEN);
  const [hasRefreshed, setHasRefreshed] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [error, setError] = useState("");
  const refreshLock = useRef(false);

  const refreshStatus = useCallback(async () => {
    if (refreshLock.current) return;
    refreshLock.current = true;
    setIsRefreshing(true);
    setError("");
    try {
      const currentToken = await checkTokenStatus(token.tokenNumber);
      setToken((current) => ({ ...current, status: currentToken.status }));
      await refreshPublicQueue();
      setHasRefreshed(true);
    } catch (refreshError) {
      setError(
        refreshError instanceof Error
          ? refreshError.message
          : "Unable to refresh token status.",
      );
    } finally {
      refreshLock.current = false;
      setIsRefreshing(false);
    }
  }, [checkTokenStatus, refreshPublicQueue, token.tokenNumber]);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      void refreshStatus();
    }, 30_000);
    return () => window.clearInterval(intervalId);
  }, [refreshStatus]);

  const handleCancel = async () => {
    if (token.status !== "waiting" || isCancelling) return;
    if (!window.confirm(`Cancel token ${token.tokenNumber}?`)) return;

    setIsCancelling(true);
    setError("");
    try {
      const currentToken = await checkTokenStatus(token.tokenNumber);
      if (currentToken.status !== "waiting") {
        throw new Error("Only a waiting token can be cancelled.");
      }
      if (!currentToken.phone) {
        throw new Error("A mobile number is required to cancel this token.");
      }
      const cancelledToken = await cancelWaitingToken(
        currentToken.id,
        currentToken.phone,
      );
      setToken((current) => ({ ...current, status: cancelledToken.status }));
    } catch (cancelError) {
      setError(
        cancelError instanceof Error
          ? cancelError.message
          : "Unable to cancel token.",
      );
    } finally {
      setIsCancelling(false);
    }
  };

  const nowServing = hasRefreshed
    ? tokens.find((queueToken) => queueToken.status === "serving")?.tokenNumber ?? "—"
    : "A-038";
  const waitingCount = hasRefreshed ? queueStatus.waitingCount : 12;
  const estimatedWait = hasRefreshed ? queueStatus.estimatedWaitMinutes : 15;

  return (
    <div className="visitor-page">
      <Navbar />
      <main className="visitor-layout">
        <section className="visitor-card token-confirmation" aria-live="polite">
          <h1>Your token is ready</h1>

          <div className="confirmation-token-card">
            <span className="confirmation-token-caption">YOUR TOKEN NUMBER</span>
            <strong className="confirmation-token-number">{token.tokenNumber}</strong>
            <span className={`confirmation-status-pill status-${token.status}`}>
              {statusLabel(token.status).toUpperCase()}
            </span>
            <p>Keep this number. You will be called when it is displayed.</p>
          </div>

          <dl className="confirmation-info">
            <div><dt>Visitor Name</dt><dd>{token.visitorName}</dd></div>
            <div><dt>Mobile</dt><dd>{token.phone}</dd></div>
            <div><dt>Location</dt><dd>Chennai Main Branch</dd></div>
            <div><dt>Registered At</dt><dd>{token.createdAt}</dd></div>
            <div><dt>Token Status</dt><dd>{statusLabel(token.status)}</dd></div>
          </dl>

          <div className="confirmation-stats">
            <div className="confirmation-stat">
              <span>Now Serving</span>
              <strong>{nowServing}</strong>
            </div>
            <div className="confirmation-stat">
              <span>Waiting</span>
              <strong>{waitingCount}</strong>
            </div>
            <div className="confirmation-stat">
              <span>Est. Wait</span>
              <strong>{estimatedWait} min</strong>
            </div>
          </div>

          {error && <p className="visitor-error" role="alert">{error}</p>}

          <button
            type="button"
            className="confirmation-refresh-button"
            disabled={isRefreshing}
            onClick={() => void refreshStatus()}
          >
            {isRefreshing ? "Refreshing..." : "Refresh Status"}
          </button>
          <button
            type="button"
            className="confirmation-cancel-button"
            disabled={token.status !== "waiting" || isCancelling}
            onClick={() => void handleCancel()}
          >
            {isCancelling ? "Cancelling..." : "Cancel Token"}
          </button>
          <p className="confirmation-auto-refresh">Auto-refreshes every 30 seconds</p>
        </section>
      </main>
    </div>
  );
}
