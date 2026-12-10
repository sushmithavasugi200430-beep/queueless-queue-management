import { useEffect } from "react";
import { Navbar } from "../components/Navbar";
import { useQueue } from "../context/QueueContext";
import { formatTokenNumber } from "../utils/formatTokenNumber";

export function meta() {
  return [{ title: "Public Queue Display | QueueFlow" }];
}

export default function PublicQueueDisplay() {
  const { tokens, isLoading, isApiOnline, apiError, refreshPublicQueue } = useQueue();

  useEffect(() => {
    void refreshPublicQueue();
    const intervalId = window.setInterval(() => {
      void refreshPublicQueue();
    }, 15000);
    return () => window.clearInterval(intervalId);
  }, [refreshPublicQueue]);

  const servingTokens = tokens.filter((token) => token.status === "serving");
  const waitingTokens = tokens.filter((token) => token.status === "waiting");

  return (
    <div className="min-h-screen bg-slate-900 text-white">
      <Navbar />
      <main className="max-w-6xl mx-auto px-4 py-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold">Public Queue Display</h1>
          <p className="text-slate-400 text-sm mt-1">Live queue status screen</p>
          <p className={`text-xs mt-2 ${isApiOnline ? "text-emerald-300" : "text-amber-300"}`}>
            {isLoading
              ? "Connecting to live queue..."
              : apiError
                ? apiError
                : isApiOnline
                  ? "Live updates every 15 seconds"
                  : "Database queue data is unavailable until the backend connects."}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <section className="lg:col-span-2 bg-slate-800 border border-slate-700 rounded-2xl p-6">
            <h2 className="text-lg font-semibold text-emerald-400 uppercase tracking-wide mb-4">
              Now Serving
            </h2>

            {servingTokens.length === 0 ? (
              <div className="text-slate-400 py-12 text-center">
                No token currently being served
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {servingTokens.map((item) => (
                  <div
                    key={item.id}
                    className="bg-slate-900/80 border border-emerald-500/40 rounded-2xl p-6"
                  >
                    <span className="text-xs font-semibold uppercase text-emerald-400">
                      Service: {item.purpose}
                    </span>
                    <div className="text-5xl font-black text-white my-2">
                      {formatTokenNumber(item.tokenNumber)}
                    </div>
                    <p className="text-slate-300 font-medium">{item.visitorName}</p>
                    <p className="text-xs text-slate-400 mt-1">{item.purpose}</p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="bg-slate-800 border border-slate-700 rounded-2xl p-6">
            <h2 className="text-lg font-semibold text-amber-400 uppercase tracking-wide mb-4">
              Waiting Queue ({waitingTokens.length})
            </h2>

            <div className="space-y-3">
              {waitingTokens.length === 0 ? (
                <p className="py-8 text-center text-slate-400">No tokens are waiting.</p>
              ) : (
                waitingTokens.map((token) => (
                  <div
                    key={token.id}
                    className="flex items-center justify-between bg-slate-900/70 px-4 py-3 rounded-xl border border-slate-700/70"
                  >
                    <div>
                      <div className="font-bold text-lg text-white">
                        {formatTokenNumber(token.tokenNumber)}
                      </div>
                      <div className="text-xs text-slate-400">{token.visitorName}</div>
                    </div>
                    <span className="text-xs bg-slate-700 text-slate-200 px-2.5 py-1 rounded-lg">
                      {token.purpose || "—"}
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
