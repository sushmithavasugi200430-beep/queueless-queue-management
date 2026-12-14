import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { useQueue } from "../context/QueueContext";
import type { QueueToken } from "../types/queue";
import { formatTokenNumber } from "../utils/formatTokenNumber";

type AdminTab = "dashboard" | "tokens" | "control" | "reports" | "settings" | "closed-edit";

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
    services,
    isAdminLoggedIn,
    isLoading,
    isApiOnline,
    apiError,
    dashboardStats,
    loadAdminData,
    logoutAdmin,
    callNextToken,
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

  useEffect(() => {
    if (isLoading) return;
    if (!isAdminLoggedIn) {
      navigate("/admin/login", { replace: true });
      return;
    }
    void loadAdminData();
    const refreshInterval = window.setInterval(() => void loadAdminData(), 15_000);
    return () => window.clearInterval(refreshInterval);
  }, [isLoading, isAdminLoggedIn, loadAdminData, navigate]);

  const waitingTokens = tokens.filter((token) => token.status === "waiting");
  const servingTokens = tokens.filter((token) => token.status === "serving");
  const closedTokens = tokens.filter((token) => token.status === "closed");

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

  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#F5F8FC] px-4 py-8 text-sm text-slate-600">
        <main className="mx-auto max-w-6xl rounded-2xl border border-[#DCE5F0] bg-white p-6">
          Checking administrator session...
        </main>
      </div>
    );
  }

  if (!isAdminLoggedIn) return null;

  const stats = {
    totalTokens: dashboardStats?.totalTokens ?? 0,
    waiting: dashboardStats?.waitingVisitors ?? 0,
    completed: dashboardStats?.completedTokens ?? 0,
    averageWait: dashboardStats?.averageWaitMinutes ?? 0,
  };
  const tokensPerHour = dashboardStats?.tokensPerHour ?? Array<number>(24).fill(0);
  const selectedNavigation = activeTab === "closed-edit" ? "tokens" : activeTab;
  const pageTitle = activeTab === "closed-edit"
    ? "Token Management"
    : navigationItems.find((item) => item.id === activeTab)?.label ?? "Dashboard";

  return (
    <div className="min-h-screen bg-[#F5F8FC] text-slate-800 lg:flex">
      <aside className="border-b border-[#DCE5F0] bg-white lg:fixed lg:inset-y-0 lg:left-0 lg:flex lg:w-64 lg:flex-col lg:border-b-0 lg:border-r">
        <div className="flex items-center gap-3 px-5 py-5">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#5B88C5] text-lg font-bold text-white">
            Q
          </span>
          <span className="text-lg font-bold text-slate-900">Queueless</span>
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
                  ? "bg-[#EAF1FA] text-[#426FA8]"
                  : "text-slate-600 hover:bg-[#F3F7FC] hover:text-[#426FA8]"
              }`}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              void logoutAdmin().then((loggedOut) => {
                if (loggedOut) navigate("/admin/login");
              });
            }}
            className="shrink-0 rounded-xl px-4 py-3 text-left text-sm font-semibold text-slate-600 transition hover:bg-[#F3F7FC] hover:text-[#426FA8] lg:mt-auto"
          >
            Logout
          </button>
        </nav>
        <p className="hidden px-5 pb-5 text-xs text-slate-400 lg:block">
          Authorized staff only · Queueless v2.0
        </p>
      </aside>

      <main className="min-w-0 flex-1 px-4 py-6 sm:px-7 sm:py-8 lg:ml-64 lg:px-10">
        <div className="mx-auto max-w-6xl">
          <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">{pageTitle}</h1>
              <p className={`mt-1 text-xs ${isApiOnline ? "text-emerald-700" : "text-amber-800"}`}>
                {isApiOnline
                  ? "Connected to the PHP queue API."
                  : "Database data is unavailable until the backend connects."}
              </p>
            </div>
          </header>

          {apiError && (
            <div role="alert" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
              <span>{apiError}</span>
              <button type="button" className="font-semibold underline" onClick={() => void loadAdminData()}>
                Retry
              </button>
            </div>
          )}

        {activeTab === "dashboard" && (
          <section>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <StatCard label="Total Tokens Today" value={stats.totalTokens} />
              <StatCard label="Waiting" value={stats.waiting} />
              <StatCard label="Completed" value={stats.completed} />
              <StatCard label="Avg. Waiting Time" value={`${stats.averageWait} min`} />
            </div>
            <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
              <section className="rounded-2xl border border-slate-200 bg-white p-5">
                <h2 className="text-xs font-bold tracking-wider text-slate-500">
                  CURRENT SERVING TOKEN
                </h2>
                {dashboardStats?.currentlyServing ? (
                  <div className="mt-3">
                    <p className="text-3xl font-bold text-[#5B88C5]">
                      {dashboardStats.currentlyServing.tokenNumber}
                    </p>
                    <p className="mt-1 text-sm text-slate-600">
                      {dashboardStats.currentlyServing.visitorName}
                    </p>
                  </div>
                ) : (
                  <p className="mt-3 text-sm text-slate-500">No token serving</p>
                )}
              </section>

              <HourlyChart values={tokensPerHour} className="lg:col-span-2" />
            </div>

            <RecentActivityTable activities={dashboardStats?.recentActivity ?? []} />
          </section>
        )}

        {activeTab === "tokens" && (
          <section className="space-y-4">
            <header className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-slate-900">Token Management</h2>
              <button
                type="button"
                onClick={() => setActiveTab("closed-edit")}
                className="rounded-xl border border-[#DCE5F0] bg-white px-4 py-2 text-sm font-semibold text-[#426FA8] hover:bg-[#F3F7FC]"
              >
                Skipped Token Edit
              </button>
            </header>
            <div className="overflow-x-auto rounded-2xl border border-[#DCE5F0] bg-white">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F1F5FA] text-slate-700">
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
                {tokens.length === 0 ? (
                  <tr>
                    <td className="py-6 px-4 text-center text-slate-500" colSpan={6}>
                      No tokens found.
                    </td>
                  </tr>
                ) : tokens.map((token) => (
                  <tr key={token.id}>
                    <td className="py-3 px-4 font-bold text-[#426FA8]">
                      {formatTokenNumber(token.tokenNumber)}
                    </td>
                    <td className="py-3 px-4">{token.visitorName}</td>
                    <td className="py-3 px-4">{token.phone || "—"}</td>
                    <td className="py-3 px-4">{token.purpose}</td>
                    <td className="py-3 px-4 capitalize font-medium">
                      {token.status === "closed" ? "skipped" : token.status}
                    </td>
                    <td className="py-3 px-4">
                      {token.status === "serving" ? (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => void updateTokenStatus(token.id, "completed")}
                            className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white"
                          >
                            Complete
                          </button>
                          <button
                            type="button"
                            onClick={() => void updateTokenStatus(token.id, "closed")}
                            className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white"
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

        {activeTab === "control" && (
          <section className="bg-white rounded-2xl border border-slate-200 p-6 max-w-xl">
            <h2 className="text-lg font-bold text-slate-900 mb-2">Queue Control</h2>
            <p className="text-sm text-slate-500 mb-5">
              The PHP API calls the next waiting token globally. Complete or skip the active token before calling another.
            </p>
            {servingTokens.length > 0 && (
              <div className="mb-5 rounded-xl bg-emerald-50 p-4">
                <p className="font-semibold text-emerald-900">
                  Now serving: {formatTokenNumber(servingTokens[0].tokenNumber)} —{" "}
                  {servingTokens[0].visitorName}
                </p>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => void updateTokenStatus(servingTokens[0].id, "completed")}
                    className="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white"
                  >
                    Complete
                  </button>
                  <button
                    type="button"
                    onClick={() => void updateTokenStatus(servingTokens[0].id, "closed")}
                    className="rounded-lg bg-rose-600 px-3 py-2 text-sm font-semibold text-white"
                  >
                    Skip
                  </button>
                </div>
              </div>
            )}
            {servingTokens.length === 0 && (
              <p className="mb-5 rounded-xl bg-[#F3F7FC] p-4 text-sm text-slate-600">
                No token serving
              </p>
            )}
            <p className="mb-4 text-sm text-slate-600">{waitingTokens.length} token(s) waiting</p>
            <button
              type="button"
              disabled={waitingTokens.length === 0 || servingTokens.length > 0}
              onClick={() => void callNextToken()}
              className="w-full rounded-xl bg-[#5B88C5] py-3 font-semibold text-white transition hover:bg-[#4E7DBA] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Call Next Token
            </button>
          </section>
        )}

        {activeTab === "reports" && (
          <section className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard label="Total Tokens Today" value={stats.totalTokens} />
              <StatCard label="Waiting" value={stats.waiting} />
              <StatCard label="Completed" value={stats.completed} />
              <StatCard label="Avg. Waiting Time" value={`${stats.averageWait} min`} />
            </div>
            <HourlyChart values={tokensPerHour} />
            <RecentActivityTable activities={dashboardStats?.recentActivity ?? []} />
          </section>
        )}

        {activeTab === "settings" && (
          <section className="rounded-2xl border border-[#DCE5F0] bg-white p-5 sm:p-6">
            <h2 className="text-lg font-bold text-slate-900">Configured Services</h2>
            <p className="mt-1 text-sm text-slate-500">
              Services currently provided by the queue API.
            </p>
            {services.length === 0 ? (
              <p className="mt-5 text-sm text-slate-500">No services available.</p>
            ) : (
              <ul className="mt-5 divide-y divide-slate-100">
                {services.map((service) => (
                  <li key={service.id} className="py-3 text-sm font-medium text-slate-700">
                    {service.name}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {activeTab === "closed-edit" && (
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
                        className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold cursor-pointer"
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
                className="bg-white rounded-2xl border border-[#BFD0E6] p-6 max-w-xl space-y-4"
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
                      && !services.some((service) => service.name === editingToken.purpose)
                      && <option value={editingToken.purpose}>{editingToken.purpose}</option>}
                    {services.map((service) => (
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
                    className="px-4 py-2 rounded-xl bg-[#5B88C5] text-white text-sm font-semibold hover:bg-[#4E7DBA] disabled:opacity-60"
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
    <div className="rounded-2xl border border-[#DCE5F0] border-t-2 border-t-[#648EC7] bg-white p-5">
      <p className="text-xs font-medium text-slate-600">{label}</p>
      <p className="mt-1 text-3xl font-bold text-[#5B88C5]">{value}</p>
    </div>
  );
}

function HourlyChart({ values, className = "" }: { values: number[]; className?: string }) {
  const maxTokens = Math.max(...values, 1);
  const hasTokens = values.some((count) => count > 0);

  return (
    <section
      className={`rounded-2xl border border-[#DCE5F0] bg-white p-5 ${className}`}
      aria-label="Tokens per hour chart"
    >
      <h2 className="text-sm font-semibold text-slate-700">Tokens per Hour (Today)</h2>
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
              className={`w-full rounded-t-sm ${count > 0 ? "bg-[#5B88C5]" : "bg-slate-100"}`}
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
    <section className="overflow-x-auto rounded-2xl border border-[#DCE5F0] bg-white">
      <h2 className="px-5 pt-5 text-sm font-semibold text-slate-700">
        Recent Queue Activity
      </h2>
      <table className="mt-3 w-full min-w-[640px] text-left text-sm">
        <thead className="bg-[#F1F5FA] text-slate-700">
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
              <td className="px-4 py-3 font-semibold text-[#426FA8]">
                {activity.tokenNumber}
              </td>
              <td className="px-4 py-3">{activity.visitorName}</td>
              <td className="px-4 py-3 capitalize">{activity.status}</td>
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
