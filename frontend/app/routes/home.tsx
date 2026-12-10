import { useEffect, useRef, useState, type FormEvent } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Navbar } from "../components/Navbar";
import { useQueue } from "../context/QueueContext";
import type { QueueToken } from "../types/queue";

const API_SERVICE = "Student Services";

export function meta() {
  return [
    { title: "Visitor Registration | Queueless" },
    { name: "description", content: "Register for a queue token" },
  ];
}

function statusLabel(status: QueueToken["status"]): string {
  if (status === "closed") return "Skipped";
  return status.charAt(0).toUpperCase() + status.slice(1);
}

function formatRegisteredAt(value: string): string {
  if (!value) return "—";
  const date = new Date(value.includes("T") ? value : value.replace(" ", "T"));
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  })
    .format(date)
    .replace(/\b(am|pm)\b/, (period) => period.toUpperCase());
}

export default function Home() {
  const {
    registerVisitor,
    checkBackendConnection,
    checkTokenStatus,
    cancelWaitingToken,
    refreshPublicQueue,
    tokens,
    queueStatus,
    isLoading,
    isApiOnline,
    apiError,
  } = useQueue();
  const [location, setLocation] = useState("Puducherry");
  const [visitorName, setVisitorName] = useState("");
  const [phone, setPhone] = useState("");
  const [confirmedToken, setConfirmedToken] = useState<QueueToken | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [isCheckingConnection, setIsCheckingConnection] = useState(false);
  const [connectionMessage, setConnectionMessage] = useState("");
  const [connectionSuccess, setConnectionSuccess] = useState(false);
  const [isQrOpen, setIsQrOpen] = useState(false);
  const [isStatusFormOpen, setIsStatusFormOpen] = useState(false);
  const [tokenLookup, setTokenLookup] = useState("");
  const [statusToken, setStatusToken] = useState<QueueToken | null>(null);
  const [statusError, setStatusError] = useState("");
  const [isCheckingStatus, setIsCheckingStatus] = useState(false);
  const [isRefreshingToken, setIsRefreshingToken] = useState(false);
  const [isCancellingToken, setIsCancellingToken] = useState(false);
  const [confirmationError, setConfirmationError] = useState("");
  const refreshLock = useRef(false);

  const refreshConfirmedStatus = async (tokenId: string) => {
    if (refreshLock.current) return;
    refreshLock.current = true;
    setIsRefreshingToken(true);
    setConfirmationError("");
    try {
      const refreshedToken = await checkTokenStatus(tokenId);
      setConfirmedToken((current) =>
        current?.id === tokenId
          ? { ...refreshedToken, phone: current.phone || refreshedToken.phone }
          : current,
      );
      await refreshPublicQueue();
    } catch (error) {
      setConfirmationError(
        error instanceof Error ? error.message : "Unable to refresh token status.",
      );
    } finally {
      refreshLock.current = false;
      setIsRefreshingToken(false);
    }
  };

  const handleCancelToken = async () => {
    if (!confirmedToken || confirmedToken.status !== "waiting") return;
    if (!window.confirm(`Cancel token ${confirmedToken.tokenNumber}?`)) return;

    setIsCancellingToken(true);
    setConfirmationError("");
    try {
      const cancelledToken = await cancelWaitingToken(
        confirmedToken.id,
        confirmedToken.phone,
      );
      setConfirmedToken({
        ...cancelledToken,
        phone: confirmedToken.phone || cancelledToken.phone,
      });
    } catch (error) {
      setConfirmationError(
        error instanceof Error ? error.message : "Unable to cancel token.",
      );
    } finally {
      setIsCancellingToken(false);
    }
  };

  useEffect(() => {
    if (!confirmedToken) return;
    const tokenId = confirmedToken.id;
    const intervalId = window.setInterval(() => {
      void refreshConfirmedStatus(tokenId);
    }, 30_000);
    return () => window.clearInterval(intervalId);
  }, [confirmedToken?.id]);

  const nowServingToken = tokens.find((token) => token.status === "serving");

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!visitorName.trim() || !phone.trim()) return;

    setIsSubmitting(true);
    setFormError("");
    try {
      const created = await registerVisitor({
        visitorName: visitorName.trim(),
        phone: `+91 ${phone.trim()}`,
        purpose: API_SERVICE,
      });
      setConfirmedToken(created);
      setVisitorName("");
      setPhone("");
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Unable to register visitor.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConnectionCheck = async () => {
    setIsCheckingConnection(true);
    setConnectionMessage("");
    try {
      const result = await checkBackendConnection();
      setConnectionSuccess(result.connected);
      setConnectionMessage(result.message);
    } finally {
      setIsCheckingConnection(false);
    }
  };

  const handleStatusCheck = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsCheckingStatus(true);
    setStatusError("");
    setStatusToken(null);
    try {
      setStatusToken(await checkTokenStatus(tokenLookup));
    } catch (error) {
      setStatusError(error instanceof Error ? error.message : "Unable to check token status.");
    } finally {
      setIsCheckingStatus(false);
    }
  };

  return (
    <div className="visitor-page">
      <Navbar />
      <main className="visitor-layout">
        <section className="connection-tools" aria-label="Backend connection status">
          <div className={`connection-indicator ${isApiOnline ? "is-connected" : "is-disconnected"}`}>
            <span className="connection-dot" />
            <span>
              {isLoading
                ? "Connecting to queue service..."
                : connectionMessage
                  ? connectionSuccess
                    ? "Connected to the live queue service"
                    : "Backend connection failed. See test details below."
                  : apiError || (isApiOnline ? "Connected to the live queue service" : "PHP API is offline")}
            </span>
          </div>
          <button
            type="button"
            className="connection-test-button"
            disabled={isCheckingConnection}
            onClick={() => void handleConnectionCheck()}
          >
            {isCheckingConnection ? "Testing..." : "Test backend connection"}
          </button>
        </section>
        {connectionMessage && (
          <p
            role="status"
            aria-live="polite"
            className={`connection-result ${connectionSuccess ? "is-connected" : "is-disconnected"}`}
          >
            {connectionMessage}
          </p>
        )}

        <section className="visitor-card">
          <header className="visitor-card-header">
            <div className="visitor-brand">
              <span className="visitor-brand-mark">Q</span>
              <span>Queueless</span>
            </div>
            <button
              type="button"
              className="qr-open-button"
              onClick={() => setIsQrOpen(true)}
              aria-label="Open QueueLess QR code"
              title="Show QR code"
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM19 14h2v2h-2zM19 19h2v2h-2zM14 19h3v2h-3zM7 7H6v1h1zM18 7h-1v1h1zM7 18H6v1h1z" />
              </svg>
            </button>
          </header>

          {!confirmedToken ? (
            <>
              <div className="visitor-heading">
                <h1>Register for a token</h1>
                <p>Enter your details to join the queue.</p>
              </div>

              <form className="visitor-form" onSubmit={handleSubmit}>
                <label className="visitor-field">
                  <span>Service Location</span>
                  <select value={location} onChange={(event) => setLocation(event.target.value)}>
                    <option>Puducherry</option>
                    <option>Chennai</option>
                    <option>Trichy</option>
                    <option>Madurai</option>
                    <option>Bengaluru</option>
                    <option>Karnataka</option>
                  </select>
                </label>

                <label className="visitor-field">
                  <span>Visitor Name <b>*</b></span>
                  <input
                    type="text"
                    required
                    autoComplete="name"
                    value={visitorName}
                    onChange={(event) => setVisitorName(event.target.value)}
                    placeholder="Enter your full name"
                  />
                </label>

                <label className="visitor-field">
                  <span>Mobile Number <b>*</b></span>
                  <span className="mobile-field">
                    <span className="mobile-country-code">+91</span>
                    <input
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel-national"
                      required
                      value={phone}
                      onChange={(event) => setPhone(event.target.value)}
                      placeholder="98765 43210"
                    />
                  </span>
                  <span className="field-helper">
                    We will only use this to notify you about your token.
                  </span>
                </label>

                <div className="queue-summary" aria-live="polite">
                  <strong>Currently waiting: {queueStatus.waitingCount} people</strong>
                  <span>Estimated wait: ~{queueStatus.estimatedWaitMinutes} min</span>
                </div>

                {formError && <p className="visitor-error" role="alert">{formError}</p>}

                <button
                  type="submit"
                  className="generate-token-button"
                  disabled={isSubmitting || isLoading}
                >
                  {isSubmitting ? "Generating token..." : "Generate Token"}
                </button>
              </form>

              <p className="terms-copy">By continuing you agree to the queue terms.</p>
            </>
          ) : (
            <section className="token-confirmation" aria-live="polite">
              <h1>Your token is ready</h1>

              <div className="confirmation-token-card">
                <span className="confirmation-token-caption">Your token number</span>
                <strong className="confirmation-token-number">{confirmedToken.tokenNumber}</strong>
                <span className={`confirmation-status-pill status-${confirmedToken.status}`}>
                  {statusLabel(confirmedToken.status)}
                </span>
                <p>Keep this number. You will be called when it is displayed.</p>
              </div>

              <dl className="confirmation-info">
                <div><dt>Visitor Name</dt><dd>{confirmedToken.visitorName}</dd></div>
                <div><dt>Mobile</dt><dd>{confirmedToken.phone || "—"}</dd></div>
                <div><dt>Location</dt><dd>{location}</dd></div>
                <div><dt>Registered At</dt><dd>{formatRegisteredAt(confirmedToken.createdAt)}</dd></div>
                <div><dt>Token Status</dt><dd>{statusLabel(confirmedToken.status)}</dd></div>
              </dl>

              <div className="confirmation-stats" aria-live="polite">
                <div className="confirmation-stat">
                  <span>Now Serving</span>
                  <strong>{nowServingToken?.tokenNumber ?? "—"}</strong>
                </div>
                <div className="confirmation-stat">
                  <span>Waiting</span>
                  <strong>{queueStatus.waitingCount}</strong>
                </div>
                <div className="confirmation-stat">
                  <span>Est. Wait</span>
                  <strong>{confirmedToken.estimatedWaitMinutes ?? queueStatus.estimatedWaitMinutes} min</strong>
                </div>
              </div>

              {confirmationError && (
                <p className="visitor-error" role="alert">{confirmationError}</p>
              )}

              <button
                type="button"
                className="confirmation-refresh-button"
                disabled={isRefreshingToken}
                onClick={() => void refreshConfirmedStatus(confirmedToken.id)}
              >
                {isRefreshingToken ? "Refreshing..." : "Refresh Status"}
              </button>
              <button
                type="button"
                className="confirmation-cancel-button"
                disabled={confirmedToken.status !== "waiting" || isCancellingToken}
                onClick={() => void handleCancelToken()}
              >
                {isCancellingToken ? "Cancelling..." : "Cancel Token"}
              </button>
              <p className="confirmation-auto-refresh">Auto-refreshes every 30 seconds</p>
              <button
                type="button"
                className="confirmation-register-another"
                onClick={() => setConfirmedToken(null)}
              >
                Register another visitor
              </button>
            </section>
          )}

          <footer className="visitor-card-footer">
            <span>Already have a token?</span>
            <button
              type="button"
              className="check-status-link"
              onClick={() => setIsStatusFormOpen((isOpen) => !isOpen)}
              aria-expanded={isStatusFormOpen}
            >
              Check status
            </button>
          </footer>

          {isStatusFormOpen && (
            <section className="status-lookup">
              <form onSubmit={handleStatusCheck}>
                <label htmlFor="token-lookup">Enter your token number</label>
                <div className="status-lookup-row">
                  <input
                    id="token-lookup"
                    value={tokenLookup}
                    onChange={(event) => setTokenLookup(event.target.value)}
                    placeholder="e.g. Q-20261209-S1-001"
                    required
                  />
                  <button type="submit" disabled={isCheckingStatus}>
                    {isCheckingStatus ? "Checking..." : "Check"}
                  </button>
                </div>
              </form>
              {statusError && <p className="visitor-error" role="alert">{statusError}</p>}
              {statusToken && (
                <div className="status-result" role="status">
                  <strong>{statusToken.tokenNumber}</strong>
                  <span>Status: {statusToken.status}</span>
                  {statusToken.queuePosition !== undefined && (
                    <span>Queue position: {statusToken.queuePosition}</span>
                  )}
                  {statusToken.estimatedWaitMinutes !== undefined && (
                    <span>Estimated wait: ~{statusToken.estimatedWaitMinutes} min</span>
                  )}
                </div>
              )}
            </section>
          )}
        </section>
      </main>

      {isQrOpen && (
        <div className="qr-modal-backdrop" onMouseDown={() => setIsQrOpen(false)}>
          <section
            className="qr-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="qr-modal-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              className="qr-modal-close"
              onClick={() => setIsQrOpen(false)}
              aria-label="Close QR code preview"
            >
              ×
            </button>
            <span className="visitor-brand-mark qr-modal-mark">Q</span>
            <h2 id="qr-modal-title">Scan to open Queueless</h2>
            <p>Open the visitor registration page on your phone.</p>
            <div className="qr-code-frame">
              <QRCodeSVG value={`${window.location.origin}/`} size={196} level="M" />
            </div>
            <span className="qr-modal-url">{window.location.origin}</span>
          </section>
        </div>
      )}
    </div>
  );
}
