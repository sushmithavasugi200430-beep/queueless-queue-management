import { useEffect, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { useQueue } from "../context/QueueContext";
import type { QueueToken } from "../types/queue";
import { formatTokenNumber } from "../utils/formatTokenNumber";

type AdminTab = "dashboard" | "tokens" | "control" | "reports" | "settings" | "closed-edit";
type QueueControlAction = "call_next" | "serve" | "close" | "skip";
const INITIAL_WAITING_DISPLAY_LIMIT = 5;

const navigationItems: { id: Exclude<AdminTab, "closed-edit">; label: string }[] = [
  { id: "dashboard", label: "Dashboard" },
  { id: "tokens", label: "Token Management" },
  { id: "control", label: "Queue Control" },
  { id: "reports", label: "Reports" },
  { id: "settings", label: "Settings" },
];

interface ActivityRow {
  id: string;
  tokenNumber: string;
  visitorName: string;
  activity: string;
  status: string;
  occurredAt: string;
}

export function meta() {
  return [{ title: "Admin Dashboard | Queueless" }];
}

export default function AdminDashboard() {
  const {
    tokens,
    queueTokens,
    services,
    isAdminLoggedIn,
    isLoading,
    isApiOnline,
    apiError,
    publicApiStatus,
    publicQueueSnapshot,
    dashboardStats,
    loadAdminData,
    refreshPublicQueue,
    logoutAdmin,
    callNextToken,
    serveToken,
    closeCurrentToken,
    skipWaitingToken,
    updateTokenStatus,
    updateTokenDetails,
  } = useQueue();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<AdminTab>("dashboard");
  const [editingToken, setEditingToken] = useState<QueueToken | null>(null);
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editService, setEditService] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [processingQueueAction, setProcessingQueueAction] = useState<string | null>(null);
  const [timerNow, setTimerNow] = useState(() => Date.now());
  const [isShowingAllWaiting, setIsShowingAllWaiting] = useState(false);
  const autoCalledTokenId = useRef<string | null>(null);

  useEffect(() => {
    if (isLoading) return;
    if (!isAdminLoggedIn) return;
    void loadAdminData();
    const refreshInterval = window.setInterval(() => void loadAdminData(), 15_000);
    return () => window.clearInterval(refreshInterval);
  }, [isLoading, isAdminLoggedIn, loadAdminData]);

  useEffect(() => {
    if (isLoading) return;
    const refreshInterval = window.setInterval(() => void refreshPublicQueue(), 15_000);
    return () => window.clearInterval(refreshInterval);
  }, [isLoading, refreshPublicQueue]);

  const visibleDashboardStats = isAdminLoggedIn ? dashboardStats : null;
  const visibleTokens = isAdminLoggedIn ? tokens : [];
  const visibleQueueTokens = isAdminLoggedIn ? queueTokens : [];
  const visibleServices = isAdminLoggedIn ? services : [];
  const waitingTokens = visibleQueueTokens
    .filter((token) => token.status === "waiting")
    .sort((left, right) =>
      left.createdAt.localeCompare(right.createdAt) || Number(left.id) - Number(right.id),
    );
  const nextWaitingToken = waitingTokens[0];
  const visibleWaitingTokens = isShowingAllWaiting
    ? waitingTokens
    : waitingTokens.slice(0, INITIAL_WAITING_DISPLAY_LIMIT);
  const servingTokens = visibleQueueTokens.filter((token) => token.status === "serving");
  const activeToken = servingTokens[0] ?? null;
  const closedTokens = visibleTokens.filter((token) => token.status === "closed");

  useEffect(() => {
    if (!activeToken?.calledAt) return;
    setTimerNow(Date.now());
    const timer = window.setInterval(() => setTimerNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [activeToken?.id, activeToken?.calledAt]);

  useEffect(() => {
    if (activeTab !== "control" || !isAdminLoggedIn || activeToken || !nextWaitingToken) {
      if (activeToken || !isAdminLoggedIn) autoCalledTokenId.current = null;
      return;
    }
    if (autoCalledTokenId.current === nextWaitingToken.id) return;

    autoCalledTokenId.current = nextWaitingToken.id;
    setProcessingQueueAction(nextWaitingToken.id);
    void callNextToken()
      .then((called) => {
        if (!called) void loadAdminData();
      })
      .finally(() => setProcessingQueueAction(null));
  }, [
    activeTab,
    isAdminLoggedIn,
    activeToken?.id,
    nextWaitingToken?.id,
    callNextToken,
    loadAdminData,
  ]);

  const openEditForm = (token: QueueToken) => {
    setEditingToken(token);
    setEditName(token.visitorName);
    setEditPhone(token.phone);
    setEditService(token.purpose);
  };

  const handleSaveClosedEdit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editingToken) return;
    setIsSaving(true);
    const saved = await updateTokenDetails(editingToken.id, {
      visitorName: editName,
      phone: editPhone,
      purpose: editService,
    });
    if (saved) setEditingToken(null);
    setIsSaving(false);
  };

  const handleQueueAction = async (action: QueueControlAction, token: QueueToken) => {
    setProcessingQueueAction(token.id);
    try {
      if (action === "call_next") await callNextToken();
      else if (action === "serve") await serveToken(token.id);
      else if (action === "close" && activeToken) await closeCurrentToken(activeToken.id);
      else if (action === "skip") await skipWaitingToken(token.id);
    } finally {
      setProcessingQueueAction(null);
    }
  };

  const handleCallNext = async () => {
    if (!nextWaitingToken || processingQueueAction !== null) return;

    setProcessingQueueAction(nextWaitingToken.id);
    try {
      if (activeToken) await closeCurrentToken(activeToken.id);
      else await callNextToken();
    } finally {
      setProcessingQueueAction(null);
    }
  };

  const stats = {
    totalTokens: visibleDashboardStats?.totalTokens ?? "—",
    waiting: publicQueueSnapshot?.waitingCount
      ?? visibleDashboardStats?.waitingVisitors
      ?? "—",
    completed: publicQueueSnapshot?.servedToday
      ?? visibleDashboardStats?.completedTokens
      ?? "—",
    averageWait: publicQueueSnapshot?.estimatedWaitMinutes
      ?? visibleDashboardStats?.averageWaitMinutes
      ?? null,
  };
  const currentlyServing = publicApiStatus === "connected"
    ? publicQueueSnapshot?.currentlyServing ?? null
    : visibleDashboardStats?.currentlyServing ?? null;
  const activeStartedAt = activeToken?.calledAt
    ? new Date(activeToken.calledAt.replace(" ", "T")).getTime()
    : null;
  const elapsedServingTime = activeStartedAt !== null && Number.isFinite(activeStartedAt)
    ? formatElapsedTime(timerNow - activeStartedAt)
    : "—";
  const tokensPerHour = visibleDashboardStats?.tokensPerHour ?? Array<number>(24).fill(0);
  const currentTab = activeTab;
  const selectedNavigation = currentTab === "closed-edit" ? "tokens" : currentTab;
  const pageTitle = currentTab === "closed-edit"
    ? "Token Management"
    : navigationItems.find((item) => item.id === currentTab)?.label ?? "Dashboard";

  return (
    <div className="min-h-screen bg-[#F3F5F8] text-[#1E2631] lg:flex">
      <aside className="border-b border-[#2E3846] bg-[#1E2631] lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:w-64 lg:flex-col lg:border-b-0 lg:border-r">
        <div className="flex items-center gap-3 px-5 py-5">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#1E2631] text-lg font-bold text-white ring-1 ring-white/40">
            Q
          </span>
          <span className="text-lg font-bold text-white">Queueless</span>
        </div>
        <nav
          aria-label="Admin navigation"
          className="flex gap-2 overflow-x-auto px-3 pb-3 lg:flex-1 lg:flex-col lg:overflow-visible lg:px-4 lg:py-4"
        >
          {navigationItems.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-current={selectedNavigation === id ? "page" : undefined}
              onClick={() => setActiveTab(id)}
              className={`shrink-0 rounded-xl px-4 py-3 text-left text-sm font-semibold transition ${
                selectedNavigation === id
                  ? "bg-[#2E3846] text-white"
                  : "text-slate-200 hover:bg-[#2E3846] hover:text-white"
              }`}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            disabled={!isAdminLoggedIn}
            onClick={() => {
              void logoutAdmin().then((loggedOut) => {
                if (loggedOut) navigate("/admin/login");
              });
            }}
            className="shrink-0 rounded-xl px-4 py-3 text-left text-sm font-semibold text-slate-200 transition hover:bg-[#2E3846] hover:text-white disabled:cursor-not-allowed disabled:opacity-50 lg:mt-auto"
          >
            Logout
          </button>
        </nav>
        <p className="hidden px-5 pb-5 text-xs text-slate-300 lg:block">
          Authorized staff only · Queueless v2.0
        </p>
      </aside>

      <main className="min-w-0 flex-1 px-4 py-6 sm:px-7 sm:py-8 lg:ml-64 lg:px-10">
        <div className="mx-auto max-w-6xl">
          <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-extrabold text-[#1E2631]">{pageTitle}</h1>
              <p className={`mt-1 text-xs ${
                publicApiStatus === "connected"
                  ? "text-emerald-700"
                  : publicApiStatus === "failed"
                    ? "text-rose-700"
                    : "text-slate-600"
              }`}>
                {publicApiStatus === "connected"
                  ? "Backend Connected"
                  : publicApiStatus === "failed"
                    ? "Backend Connection Failed"
                    : "Checking Backend Connection..."}
              </p>
            </div>
            {!isAdminLoggedIn && (
              <button
                type="button"
                onClick={() => navigate("/admin/login")}
                className="rounded-xl bg-[#1E2631] px-4 py-2 text-sm font-bold text-white transition hover:bg-[#2E3846]"
              >
                Admin Sign In
              </button>
            )}
          </header>

          {apiError && (isAdminLoggedIn || !isApiOnline) && (
            <div role="alert" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
              <span>{apiError}</span>
              <button
                type="button"
                className="font-semibold underline"
                onClick={() => {
                  if (isAdminLoggedIn) void loadAdminData();
                  else navigate("/admin/login");
                }}
              >
                {isAdminLoggedIn ? "Retry" : "Sign in"}
              </button>
            </div>
          )}

        {currentTab === "dashboard" && (
          <section>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <StatCard label="Total Tokens Today" value={stats.totalTokens} />
              <StatCard label="Waiting" value={stats.waiting} />
              <StatCard label="Completed" value={stats.completed} />
              <StatCard
                label="Avg. Waiting Time"
                value={stats.averageWait === null ? "—" : `${stats.averageWait} min`}
              />
            </div>
            <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
              <section className="rounded-2xl border border-[#2E3846] bg-[#1E2631] p-5">
                <h2 className="text-xs font-bold tracking-wider text-slate-300">
                  CURRENT SERVING TOKEN
                </h2>
                {currentlyServing ? (
                  <div className="mt-3">
                    <p className="text-4xl font-extrabold text-white">
                      {currentlyServing.tokenNumber}
                    </p>
                    <p className="mt-1 text-sm font-semibold text-white">
                      {currentlyServing.visitorName}
                    </p>
                  </div>
                ) : (
                  <p className="mt-3 text-sm text-slate-300">
                    {publicApiStatus === "connected"
                      ? "No token serving"
                      : isAdminLoggedIn
                        ? "Live queue data is unavailable."
                        : "Admin access is required to view the active token."}
                  </p>
                )}
              </section>

              <HourlyChart values={tokensPerHour} className="lg:col-span-2" />
            </div>

            <RecentActivityTable activities={visibleDashboardStats?.recentActivity ?? []} />
          </section>
        )}

        {currentTab === "tokens" && (
          <section className="space-y-4">
            <header className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-slate-900">Token Management</h2>
              <button
                type="button"
                disabled={!isAdminLoggedIn}
                onClick={() => setActiveTab("closed-edit")}
                className="rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-bold text-[#1E2631] hover:bg-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-50"
              >
                Skipped Token Edit
              </button>
            </header>
            <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0] bg-white">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F8FAFC] text-[#1E2631]">
                <tr>
                  <th className="py-3 px-4">Token</th>
                  <th className="py-3 px-4">Visitor</th>
                  <th className="py-3 px-4">Mobile</th>
                  <th className="py-3 px-4">Service</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Action</th>
                </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                {visibleTokens.length === 0 ? (
                  <tr>
                    <td className="py-6 px-4 text-center text-slate-500" colSpan={6}>
                      {isAdminLoggedIn ? "No tokens found." : "Admin access is required to view token records."}
                    </td>
                  </tr>
                ) : visibleTokens.map((token) => (
                  <tr key={token.id}>
                    <td className="py-3 px-4 font-extrabold text-[#1E2631]">
                      {formatTokenNumber(token.tokenNumber)}
                    </td>
                    <td className="py-3 px-4">{token.visitorName}</td>
                    <td className="py-3 px-4">{token.phone || "—"}</td>
                    <td className="py-3 px-4">{token.purpose}</td>
                    <td className="py-3 px-4">
                      <span className={`token-status-pill status-${token.status === "closed" ? "skipped" : token.status}`}>
                        {token.status === "closed" ? "skipped" : token.status}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      {token.status === "serving" ? (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => void updateTokenStatus(token.id, "completed")}
                            className="rounded-lg bg-[#1E2631] px-2.5 py-1.5 text-xs font-bold text-white hover:bg-[#2E3846]"
                          >
                            Complete
                          </button>
                          <button
                            type="button"
                            onClick={() => void updateTokenStatus(token.id, "closed")}
                            className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-1.5 text-xs font-bold text-[#1E2631]"
                          >
                            Skip
                          </button>
                        </div>
                      ) : token.status === "waiting" ? (
                        <span className="text-xs text-slate-500">Use Queue Control to call</span>
                      ) : "—"}
                    </td>
                  </tr>
                ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {currentTab === "control" && (
          <section className="space-y-5">
            <div className="grid gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.5fr)]">
              <section className="rounded-2xl border border-[#2E3846] bg-[#1E2631] p-5 sm:p-6">
                <h2 className="text-sm font-bold tracking-wide text-slate-300">NOW SERVING</h2>
                {activeToken ? (
                  <>
                    <p className="mt-3 text-5xl font-extrabold tracking-tight text-white">
                      {formatTokenNumber(activeToken.tokenNumber)}
                    </p>
                    <p className="mt-2 font-bold text-white">{activeToken.visitorName}</p>
                    <p className="mt-1 text-sm text-slate-300">
                      Serving for {elapsedServingTime}
                    </p>
                    <dl className="mt-5 grid grid-cols-1 gap-y-3 border-t border-slate-600 pt-4 text-sm">
                      <TokenDetail label="Visitor" value={activeToken.visitorName} />
                      <TokenDetail label="Mobile" value={activeToken.phone || "—"} />
                      <TokenDetail label="Registered" value={formatTimestamp(activeToken.createdAt)} />
                      <TokenDetail label="Service Started" value={formatTimestamp(activeToken.calledAt)} />
                    </dl>
                  </>
                ) : (
                  <p className="mt-4 rounded-xl bg-[#2E3846] px-4 py-8 text-center text-sm text-slate-200">
                    {isAdminLoggedIn ? "No token is currently serving." : "Admin access is required to view the live queue."}
                  </p>
                )}
              </section>

              <section className="min-w-0 overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white">
                <header className="flex flex-wrap items-center justify-between gap-2 px-5 py-4">
                  <h2 className="text-lg font-bold text-slate-900">Waiting Queue</h2>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-1 text-sm font-bold text-[#1E2631]">
                      {waitingTokens.length} waiting
                    </span>
                    <button
                      type="button"
                      disabled={!nextWaitingToken || processingQueueAction !== null}
                      onClick={() => void handleCallNext()}
                      className="rounded-lg bg-[#1E2631] px-3 py-2 text-xs font-bold text-white transition hover:bg-[#2E3846] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {nextWaitingToken
                        ? `Call Next Token · ${formatTokenNumber(nextWaitingToken.tokenNumber)}`
                        : "No Next Token"}
                    </button>
                  </div>
                </header>
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-3 text-sm text-slate-500">
                  <span>
                    Showing {visibleWaitingTokens.length} of {waitingTokens.length} waiting
                  </span>
                  {waitingTokens.length > INITIAL_WAITING_DISPLAY_LIMIT && (
                    <button
                      type="button"
                      aria-expanded={isShowingAllWaiting}
                      onClick={() => setIsShowingAllWaiting((showingAll) => !showingAll)}
                      className="font-bold text-[#1E2631] hover:text-[#2E3846]"
                    >
                      {isShowingAllWaiting ? "Show less" : "View all"}
                    </button>
                  )}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] text-left text-sm">
                    <thead className="bg-[#F8FAFC] text-[#1E2631]">
                      <tr>
                        <th className="px-4 py-3">#</th>
                        <th className="px-4 py-3">Token</th>
                        <th className="px-4 py-3">Visitor</th>
                        <th className="px-4 py-3">Registered</th>
                        <th className="px-4 py-3">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {waitingTokens.length === 0 ? (
                        <tr>
                          <td className="px-4 py-8 text-center text-slate-500" colSpan={5}>
                            {isAdminLoggedIn ? "No visitors are waiting." : "Admin access is required to view waiting visitors."}
                          </td>
                        </tr>
                      ) : visibleWaitingTokens.map((token, index) => (
                        <tr key={token.id}>
                          <td className="px-4 py-3 text-slate-500">{index + 1}</td>
                          <td className="px-4 py-3 font-extrabold text-[#1E2631]">
                            {formatTokenNumber(token.tokenNumber)}
                          </td>
                          <td className="px-4 py-3 font-medium text-slate-800">{token.visitorName}</td>
                          <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                            {formatTimestamp(token.createdAt)}
                          </td>
                          <td className="px-4 py-3">
                            <select
                              aria-label={`Actions for token ${formatTokenNumber(token.tokenNumber)}`}
                              defaultValue=""
                              disabled={processingQueueAction !== null}
                              onChange={(event) => {
                                const action = event.currentTarget.value;
                                event.currentTarget.value = "";
                                if (
                                  action === "call_next"
                                  || action === "serve"
                                  || action === "close"
                                  || action === "skip"
                                ) {
                                  void handleQueueAction(action, token);
                                }
                              }}
                              className="min-h-9 rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-700 disabled:cursor-wait disabled:opacity-60"
                            >
                              <option value="" disabled>Choose action</option>
                              <option value="call_next" disabled={Boolean(activeToken) || index !== 0}>
                                Schedule Next / Call Next
                              </option>
                              <option value="serve" disabled={Boolean(activeToken)}>
                                Serving
                              </option>
                              <option value="close" disabled={!activeToken}>
                                Close Current &amp; Advance
                              </option>
                              <option value="skip">Skip This Token</option>
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          </section>
        )}

        {currentTab === "reports" && (
          <section className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard label="Total Tokens Today" value={stats.totalTokens} />
              <StatCard label="Waiting" value={stats.waiting} />
              <StatCard label="Completed" value={stats.completed} />
              <StatCard label="Avg. Waiting Time" value={`${stats.averageWait} min`} />
            </div>
            <HourlyChart values={tokensPerHour} />
            <RecentActivityTable activities={visibleDashboardStats?.recentActivity ?? []} />
          </section>
        )}

        {currentTab === "settings" && (
          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 sm:p-6">
            <h2 className="text-lg font-bold text-slate-900">Configured Services</h2>
            <p className="mt-1 text-sm text-slate-500">
              Services currently provided by the queue API.
            </p>
            {visibleServices.length === 0 ? (
              <p className="mt-5 text-sm text-slate-500">
                {isAdminLoggedIn ? "No services available." : "Admin access is required to view configured services."}
              </p>
            ) : (
              <ul className="mt-5 divide-y divide-slate-100">
                {visibleServices.map((service) => (
                  <li key={service.id} className="py-3 text-sm font-semibold text-[#1E2631]">
                    {service.name}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {currentTab === "closed-edit" && (
          <section className="space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-6">
              <h2 className="text-lg font-bold text-slate-900 mb-4">Skipped Tokens</h2>
              {closedTokens.length === 0 ? (
                <p className="text-sm text-slate-500">No skipped tokens available.</p>
              ) : (
                <div className="space-y-3">
                  {closedTokens.map((token) => (
                    <div
                      key={token.id}
                      className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200"
                    >
                      <div>
                        <div className="font-bold text-slate-900">
                          {formatTokenNumber(token.tokenNumber)} — {token.visitorName}
                        </div>
                        <div className="text-xs text-slate-500">
                          Service: {token.purpose} | Mobile: {token.phone || "—"}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => openEditForm(token)}
                        className="px-3 py-1.5 rounded-lg bg-[#1E2631] text-white text-xs font-bold cursor-pointer hover:bg-[#2E3846]"
                      >
                        Edit Details
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {editingToken && (
              <form
                onSubmit={handleSaveClosedEdit}
                className="bg-white rounded-2xl border border-[#CBD5E1] p-6 max-w-xl space-y-4"
              >
                <h3 className="font-bold text-slate-900">
                  Edit Skipped Token: {formatTokenNumber(editingToken.tokenNumber)}
                </h3>
                <label className="block text-sm font-medium text-slate-700">
                  Visitor name
                  <input
                    required
                    minLength={2}
                    value={editName}
                    onChange={(event) => setEditName(event.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2"
                  />
                </label>
                <label className="block text-sm font-medium text-slate-700">
                  Mobile
                  <input
                    required
                    type="tel"
                    value={editPhone}
                    onChange={(event) => setEditPhone(event.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2"
                  />
                </label>
                <label className="block text-sm font-medium text-slate-700">
                  Service
                  <select
                    value={editService}
                    onChange={(event) => setEditService(event.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2"
                  >
                    {editingToken?.purpose
                      && !visibleServices.some((service) => service.name === editingToken.purpose)
                      && <option value={editingToken.purpose}>{editingToken.purpose}</option>}
                    {visibleServices.map((service) => (
                      <option key={service.id} value={service.name}>
                        {service.name}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="px-4 py-2 rounded-xl bg-[#1E2631] text-white text-sm font-bold hover:bg-[#2E3846] disabled:opacity-60"
                  >
                    {isSaving ? "Saving..." : "Save Changes"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingToken(null)}
                    className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-medium"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </section>
        )}
        </div>
      </main>
    </div>
  );
}

function StatCard({ label, value }: {
  label: string;
  value: number | string;
}) {
  return (
    <div className="rounded-2xl border border-[#CBD5E1] border-t-2 border-t-[#1E2631] bg-white p-5">
      <p className="text-xs font-semibold text-slate-600">{label}</p>
      <p className="mt-1 text-3xl font-extrabold text-[#1E2631]">{value}</p>
    </div>
  );
}

function HourlyChart({ values, className = "" }: { values: number[]; className?: string }) {
  const maxTokens = Math.max(...values, 1);
  const hasTokens = values.some((count) => count > 0);

  return (
    <section
      className={`rounded-2xl border border-[#CBD5E1] bg-white p-5 ${className}`}
      aria-label="Tokens per hour chart"
    >
      <h2 className="text-sm font-bold text-[#1E2631]">Tokens per Hour (Today)</h2>
      {!hasTokens && (
        <p className="mt-2 text-sm text-slate-500">No tokens generated today.</p>
      )}
      <div className="mt-4 flex h-32 items-end gap-1 border-b border-slate-200 px-1">
        {values.map((count, hour) => (
          <div
            key={hour}
            className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"
            title={`${String(hour).padStart(2, "0")}:00 — ${count} tokens`}
          >
            <span className="text-[10px] text-slate-600">{count > 0 ? count : ""}</span>
            <div
              className={`w-full rounded-t-sm ${count > 0 ? "bg-[#1E2631]" : "bg-slate-100"}`}
              style={{
                height: count > 0
                  ? `${Math.max((count / maxTokens) * 100, 6)}%`
                  : "2px",
              }}
              aria-hidden="true"
            />
            <span className="h-4 text-[9px] text-slate-500">
              {hour % 4 === 0 ? String(hour).padStart(2, "0") : ""}
            </span>
          </div>
        ))}
      </div>
    </section>
  );
}

function RecentActivityTable({ activities }: { activities: ActivityRow[] }) {
  return (
    <section className="overflow-x-auto rounded-2xl border border-[#CBD5E1] bg-white">
      <h2 className="px-5 pt-5 text-sm font-bold text-[#1E2631]">
        Recent Queue Activity
      </h2>
      <table className="mt-3 w-full min-w-[640px] text-left text-sm">
        <thead className="bg-[#F8FAFC] text-[#1E2631]">
          <tr>
            <th className="px-4 py-3">Activity</th>
            <th className="px-4 py-3">Token</th>
            <th className="px-4 py-3">Visitor</th>
            <th className="px-4 py-3">Status</th>
            <th className="px-4 py-3">Time</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200">
          {activities.length === 0 ? (
            <tr>
              <td className="px-4 py-6 text-center text-slate-500" colSpan={5}>
                No recent activity
              </td>
            </tr>
          ) : activities.map((activity) => (
            <tr key={activity.id}>
              <td className="px-4 py-3">{activity.activity}</td>
              <td className="px-4 py-3 font-extrabold text-[#1E2631]">
                {activity.tokenNumber}
              </td>
              <td className="px-4 py-3">{activity.visitorName}</td>
              <td className="px-4 py-3">
                <span className={`token-status-pill status-${activity.status}`}>
                  {activity.status}
                </span>
              </td>
              <td className="px-4 py-3 whitespace-nowrap">
                {formatActivityTime(activity.occurredAt)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function formatActivityTime(value: string) {
  const timestamp = new Date(value.replace(" ", "T"));
  return Number.isNaN(timestamp.getTime())
    ? value
    : timestamp.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function formatTimestamp(value?: string) {
  if (!value) return "—";
  const timestamp = new Date(value.replace(" ", "T"));
  return Number.isNaN(timestamp.getTime())
    ? value
    : timestamp.toLocaleString([], {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
}

function formatElapsedTime(milliseconds: number) {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds].map((part) => String(part).padStart(2, "0")).join(":");
}

function TokenDetail({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid min-w-0 grid-cols-[1fr_auto] items-center gap-3">
      <dt className="text-xs font-semibold text-slate-300">{label}</dt>
      <dd className="mt-0 truncate text-right font-bold text-white">{value}</dd>
    </div>
  );
}
