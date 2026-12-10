import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { Navbar } from "../components/Navbar";
import { useQueue } from "../context/QueueContext";
import type { QueueToken } from "../types/queue";
import { formatTokenNumber } from "../utils/formatTokenNumber";

type AdminTab = "dashboard" | "tokens" | "control" | "closed-edit";

export function meta() {
  return [{ title: "Admin Dashboard | QueueFlow" }];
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
  }, [isLoading, isAdminLoggedIn, loadAdminData, navigate]);

  const waitingTokens = tokens.filter((token) => token.status === "waiting");
  const servingTokens = tokens.filter((token) => token.status === "serving");
  const completedTokens = tokens.filter((token) => token.status === "completed");
  const closedTokens = tokens.filter((token) => token.status === "closed");
  const cancelledTokens = tokens.filter((token) => token.status === "cancelled");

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
      <div className="min-h-screen bg-slate-50">
        <Navbar />
        <main className="max-w-6xl mx-auto px-4 py-12 text-sm text-slate-600">
          Checking administrator session...
        </main>
      </div>
    );
  }

  if (!isAdminLoggedIn) return null;

  const stats = {
    totalTokens: dashboardStats?.totalTokens ?? 0,
    waiting: dashboardStats?.waitingVisitors ?? 0,
    serving: dashboardStats ? servingTokens.length : 0,
    closedOrCompleted: dashboardStats
      ? completedTokens.length + closedTokens.length + cancelledTokens.length
      : 0,
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />
      <main className="max-w-6xl mx-auto px-4 py-8">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Admin Console</h1>
            <p className="text-sm text-slate-500">
              Dashboard, Token Management, Queue Control &amp; Closed Edit
            </p>
            <p className={`mt-1 text-xs ${isApiOnline ? "text-emerald-700" : "text-amber-800"}`}>
              {isApiOnline
                ? "Connected to the PHP queue API."
                : "Database data is unavailable until the backend connects."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              void logoutAdmin().then((loggedOut) => {
                if (loggedOut) navigate("/admin/login");
              });
            }}
            className="px-4 py-2 rounded-xl border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            Logout
          </button>
        </div>

        {apiError && (
          <div role="alert" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <span>{apiError}</span>
            <button type="button" className="font-semibold underline" onClick={() => void loadAdminData()}>
              Retry
            </button>
          </div>
        )}

        <div className="flex flex-wrap gap-2 mb-6" role="tablist">
          {(
            [
              ["dashboard", "05. Dashboard"],
              ["tokens", "06. Token Management"],
              ["control", "07. Queue Control"],
              ["closed-edit", "08. Closed Token Edit"],
            ] as [AdminTab, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={activeTab === key}
              onClick={() => setActiveTab(key)}
              className={`px-4 py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
                activeTab === key
                  ? "bg-indigo-600 text-white"
                  : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-100"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {activeTab === "dashboard" && (
          <section>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <StatCard label="Total Tokens" value={stats.totalTokens} />
              <StatCard label="Waiting" value={stats.waiting} tone="amber" />
              <StatCard label="Serving" value={stats.serving} tone="emerald" />
              <StatCard label="Closed / Completed" value={stats.closedOrCompleted} tone="rose" />
            </div>
            {dashboardStats && (
              <p className="mt-4 text-sm text-slate-600">
                Average wait: {dashboardStats.averageWaitMinutes} minutes
              </p>
            )}
          </section>
        )}

        {activeTab === "tokens" && (
          <section className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-100 text-slate-700">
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
                    <td className="py-3 px-4 font-bold text-indigo-700">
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
            <p className="mb-4 text-sm text-slate-600">{waitingTokens.length} token(s) waiting</p>
            <button
              type="button"
              disabled={waitingTokens.length === 0 || servingTokens.length > 0}
              onClick={() => void callNextToken()}
              className="w-full rounded-xl bg-indigo-600 py-3 font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Call Next Token
            </button>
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
                className="bg-white rounded-2xl border border-indigo-200 p-6 max-w-xl space-y-4"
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
                    className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold disabled:opacity-60"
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
      </main>
    </div>
  );
}

function StatCard({
  label,
  value,
  tone = "slate",
}: {
  label: string;
  value: number;
  tone?: "slate" | "amber" | "emerald" | "rose";
}) {
  const colors = {
    slate: "text-slate-900",
    amber: "text-amber-600",
    emerald: "text-emerald-600",
    rose: "text-rose-600",
  };
  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200">
      <p className={`text-xs font-medium ${colors[tone]}`}>{label}</p>
      <p className={`text-3xl font-bold mt-1 ${colors[tone]}`}>{value}</p>
    </div>
  );
}
