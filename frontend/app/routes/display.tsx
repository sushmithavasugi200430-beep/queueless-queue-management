import { useEffect } from "react";
import { useQueue } from "../context/QueueContext";

export function meta() {
  return [{ title: "Public Queue Display | Queueless" }];
}

function displayTokenNumber(tokenNumber: string): string {
  const sequenceNumber = tokenNumber.slice(tokenNumber.lastIndexOf("-") + 1);
  return sequenceNumber || tokenNumber;
}

export default function PublicQueueDisplay() {
  const {
    tokens,
    queueStatus,
    isApiOnline,
    apiError,
    refreshPublicQueue,
  } = useQueue();

  useEffect(() => {
    void refreshPublicQueue();
    const intervalId = window.setInterval(() => {
      void refreshPublicQueue();
    }, 15000);
    return () => window.clearInterval(intervalId);
  }, [refreshPublicQueue]);

  const hasLiveData = isApiOnline && !apiError;
  const liveTokens = hasLiveData ? tokens : [];
  const servingToken = liveTokens.find((token) => token.status === "serving");
  const waitingTokens = liveTokens
    .filter((token) => token.status === "waiting")
    .slice(0, 5);
  const waitingCount = hasLiveData ? queueStatus.waitingCount : null;
  const averageWaitMinutes = hasLiveData ? queueStatus.estimatedWaitMinutes : null;
  const servedToday = hasLiveData ? queueStatus.servedToday : null;

  const metrics = [
    { label: "WAITING", value: waitingCount === null ? "" : String(waitingCount) },
    {
      label: "AVG. WAITING TIME",
      value: averageWaitMinutes === null ? "" : `${averageWaitMinutes} min`,
    },
    { label: "SERVED TODAY", value: servedToday === null ? "" : String(servedToday) },
  ];

  return (
    <main className="public-display">
      <header className="display-header">
        <strong>Queueless</strong>
        <h1>Public Queue Display</h1>
      </header>

      <div className="display-main">
        <section
          className="serving-card"
          aria-label={servingToken ? "Now serving" : "No token serving"}
        >
          <h2>{servingToken ? "NOW SERVING" : "NO SERVING"}</h2>
          {servingToken ? (
            <>
              <strong className="serving-number">
                {displayTokenNumber(servingToken.tokenNumber)}
              </strong>
              <div className="serving-divider" />
              <p className="serving-detail">Please proceed to Counter 1</p>
            </>
          ) : (
            <p className="display-empty-state">No token is currently viewing</p>
          )}
        </section>

        <section className="next-card" aria-labelledby="next-queue-title">
          <h2 id="next-queue-title">NEXT IN QUEUE</h2>
          {waitingTokens.length > 0 ? (
            <ol className="next-queue-list">
              {waitingTokens.map((token, index) => (
                <li key={token.id}>
                  <span>{index + 1}</span>
                  <div className="next-queue-person">
                    <strong>{displayTokenNumber(token.tokenNumber)}</strong>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className="display-empty-state">No upcoming tokens</p>
          )}
        </section>
      </div>

      <section className="display-metrics" aria-label="Queue metrics">
        {metrics.map(({ label, value }) => (
          <div className="metric-card" key={label}>
            <span>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </section>
    </main>
  );
}
