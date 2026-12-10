import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { Navbar } from "../components/Navbar";
import { useQueue } from "../context/QueueContext";

export function meta() {
  return [{ title: "Admin Login | QueueLess" }];
}

export default function AdminLogin() {
  const { loginAdmin, isAdminLoggedIn, isLoading, apiError, isApiOnline, clearApiError } = useQueue();
  const navigate = useNavigate();
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("1234");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isLoading && isAdminLoggedIn) {
      navigate("/admin/dashboard", { replace: true });
    }
  }, [isLoading, isAdminLoggedIn, navigate]);

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSubmitting(true);
    setError("");
    clearApiError();
    try {
      const success = await loginAdmin(username, password);
      if (success) navigate("/admin/dashboard");
      else setError("Invalid username or password.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />
      <main className="max-w-md mx-auto px-4 py-14">
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-8">
          <h1 className="text-2xl font-bold text-slate-900">Admin Login</h1>
          <p className="text-sm text-slate-500 mt-1 mb-6">
            Sign in to access the queue management console
          </p>
          <p className={`mb-4 text-xs ${isApiOnline ? "text-emerald-700" : "text-amber-800"}`}>
            {isApiOnline
              ? "Signing in through the PHP API."
              : apiError || "PHP API unavailable. Demo login is available offline (admin / 1234)."}
          </p>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label htmlFor="admin-username" className="block text-sm font-medium text-slate-700 mb-1">
                Username
              </label>
              <input
                id="admin-username"
                type="text"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                className="w-full rounded-xl border border-slate-300 px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label htmlFor="admin-password" className="block text-sm font-medium text-slate-700 mb-1">
                Password
              </label>
              <input
                id="admin-password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="w-full rounded-xl border border-slate-300 px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {(error || apiError) && (
              <p role="alert" className="text-sm text-rose-600 font-medium">
                {error || apiError}
              </p>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-semibold py-3 rounded-xl transition cursor-pointer"
            >
              {isSubmitting ? "Signing in..." : "Sign In"}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
