import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { INITIAL_TOKENS } from "../data/mockQueue";
import type { QueueToken, TokenStatus } from "../types/queue";

interface RegisterVisitorInput {
  visitorName: string;
  phone: string;
  purpose: string;
}

interface DashboardStats {
  totalTokens: number;
  waitingVisitors: number;
  completedTokens: number;
  averageWaitMinutes: number;
}

interface ConnectionCheckResult {
  connected: boolean;
  message: string;
}

interface QueueStatusSummary {
  waitingCount: number;
  estimatedWaitMinutes: number;
}

interface QueueContextValue {
  tokens: QueueToken[];
  isAdminLoggedIn: boolean;
  isLoading: boolean;
  isApiOnline: boolean;
  apiError: string | null;
  dashboardStats: DashboardStats | null;
  queueStatus: QueueStatusSummary;
  checkBackendConnection: () => Promise<ConnectionCheckResult>;
  checkTokenStatus: (identifier: string) => Promise<QueueToken>;
  cancelWaitingToken: (id: string, mobile: string) => Promise<QueueToken>;
  clearApiError: () => void;
  refreshPublicQueue: () => Promise<void>;
  loadAdminData: () => Promise<void>;
  registerVisitor: (input: RegisterVisitorInput) => Promise<QueueToken>;
  callNextToken: () => Promise<boolean>;
  updateTokenStatus: (id: string, status: TokenStatus) => Promise<boolean>;
  updateTokenDetails: (id: string, updates: Partial<QueueToken>) => Promise<boolean>;
  loginAdmin: (username: string, password: string) => Promise<boolean>;
  logoutAdmin: () => Promise<void>;
}

interface ApiEnvelope<T> {
  success: boolean;
  message?: string;
  data: T;
  [key: string]: unknown;
}

interface ApiToken {
  id: number | string;
  token_number: string;
  visitor_name: string;
  mobile?: string;
  service?: string;
  service_id?: number;
  status: string;
  created_at?: string | null;
  queue_position?: number | null;
  estimated_wait_minutes?: number | null;
}

interface PublicDisplayData {
  currently_serving: ApiToken | null;
  upcoming_tokens?: ApiToken[];
  waiting_tokens?: ApiToken[];
  waiting_visitors?: number;
  average_wait_minutes?: number;
}

class QueueApiError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
  ) {
    super(message);
    this.name = "QueueApiError";
  }
}

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  (import.meta.env.DEV ? "/backend/api" : "http://127.0.0.1:8000/backend/api")
).replace(/\/+$/, "");

const QueueContext = createContext<QueueContextValue | null>(null);

async function requestApi<T>(
  endpoint: string,
  method = "GET",
  body?: Record<string, unknown>,
): Promise<ApiEnvelope<T>> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/${endpoint}`, {
      method,
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw new QueueApiError(
      `Could not connect to the PHP API at ${API_BASE_URL}. Check that Apache/PHP is running and VITE_API_BASE_URL is correct.`,
      null,
    );
  }

  let payload: ApiEnvelope<T>;
  try {
    payload = (await response.json()) as ApiEnvelope<T>;
  } catch {
    const isProxyUnreachable = response.status === 502 || response.status === 503 || response.status === 504;
    throw new QueueApiError(
      isProxyUnreachable
        ? `Could not connect to the PHP API via ${API_BASE_URL}. Check that the PHP server is running on port 8000.`
        : `The PHP API returned an invalid response (${response.status}).`,
      isProxyUnreachable ? null : response.status,
    );
  }

  if (!response.ok || payload.success === false) {
    throw new QueueApiError(
      payload.message || `The PHP API request failed (${response.status}).`,
      response.status,
    );
  }
  return payload;
}

function isConnectionError(error: unknown): error is QueueApiError {
  return error instanceof QueueApiError && error.status === null;
}

function statusFromApi(status: string): TokenStatus {
  if (status === "skipped") return "closed";
  if (
    status === "waiting"
    || status === "serving"
    || status === "completed"
    || status === "cancelled"
  ) {
    return status;
  }
  return "closed";
}

function tokenFromApi(token: ApiToken): QueueToken {
  return {
    id: String(token.id),
    tokenNumber: token.token_number,
    visitorName: token.visitor_name,
    phone: token.mobile ?? "",
    purpose: token.service ?? "",
    counterName: "",
    status: statusFromApi(token.status),
    createdAt: token.created_at ?? "",
    ...(token.service_id === undefined ? {} : { serviceId: token.service_id }),
    ...(token.queue_position == null ? {} : { queuePosition: token.queue_position }),
    ...(token.estimated_wait_minutes == null
      ? {}
      : { estimatedWaitMinutes: token.estimated_wait_minutes }),
  };
}

function localTokenFromInput(
  input: RegisterVisitorInput,
  tokens: QueueToken[],
): QueueToken {
  const nextNumber =
    tokens.reduce((highest, token) => {
      const numeric = Number(token.tokenNumber.replace(/\D/g, ""));
      return Number.isFinite(numeric) ? Math.max(highest, numeric) : highest;
    }, 100) + 1;
  return {
    id: `offline-${Date.now()}`,
    tokenNumber: `T-${nextNumber}`,
    visitorName: input.visitorName,
    phone: input.phone,
    purpose: input.purpose,
    counterName: "",
    status: "waiting",
    createdAt: new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    }),
  };
}

export function QueueProvider({ children }: { children: ReactNode }) {
  const [tokens, setTokens] = useState<QueueToken[]>(INITIAL_TOKENS);
  const [isAdminLoggedIn, setIsAdminLoggedIn] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isApiOnline, setIsApiOnline] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [dashboardStats, setDashboardStats] = useState<DashboardStats | null>(null);
  const [queueStatus, setQueueStatus] = useState<QueueStatusSummary>({
    waitingCount: INITIAL_TOKENS.filter((token) => token.status === "waiting").length,
    estimatedWaitMinutes: 5,
  });

  const connected = () => {
    setIsApiOnline(true);
    setApiError(null);
  };

  const reportError = (error: unknown, fallbackMessage: string) => {
    const message = error instanceof Error ? error.message : fallbackMessage;
    setApiError(message);
    if (isConnectionError(error)) setIsApiOnline(false);
    return message;
  };

  const checkBackendConnection = async (): Promise<ConnectionCheckResult> => {
    let endpointUrl: URL;
    try {
      endpointUrl = new URL(`${API_BASE_URL}/public_display.php`, window.location.origin);
      if (endpointUrl.protocol !== "http:" && endpointUrl.protocol !== "https:") {
        throw new Error("URL must use HTTP or HTTPS.");
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : "Invalid URL.";
      const message = `Invalid backend URL "${API_BASE_URL}": ${reason}`;
      setIsApiOnline(false);
      setApiError(message);
      console.error("[QueueFlow API check] " + message, error);
      return { connected: false, message };
    }

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 8000);
    let response: Response;
    try {
      response = await fetch(endpointUrl.toString(), {
        method: "GET",
        credentials: "include",
        headers: { Accept: "application/json" },
        signal: controller.signal,
      });
    } catch (error) {
      const detail = error instanceof Error ? error.message : "Fetch request failed.";
      const message = controller.signal.aborted
        ? `Connection check timed out after 8 seconds: ${endpointUrl.toString()}. Check that the PHP server is running.`
        : `Network/CORS error for ${endpointUrl.toString()}: ${detail}. The browser cannot distinguish a CORS block from an unreachable server; check DevTools Console and ensure the backend allows this frontend origin.`;
      setIsApiOnline(false);
      setApiError(message);
      console.error("[QueueFlow API check] " + message, error);
      return { connected: false, message };
    } finally {
      window.clearTimeout(timeoutId);
    }

    if (response.status === 404) {
      const message = `Endpoint not found (HTTP 404): ${endpointUrl.toString()}. Check that VITE_API_BASE_URL points to the backend/api folder and public_display.php exists.`;
      setIsApiOnline(false);
      setApiError(message);
      console.error("[QueueFlow API check] " + message);
      return { connected: false, message };
    }

    let payload: { success?: boolean; message?: string; data?: unknown };
    try {
      payload = (await response.json()) as typeof payload;
    } catch (error) {
      const message = `Non-JSON response (HTTP ${response.status}) from ${endpointUrl.toString()}. Expected the PHP API to return JSON; check the URL and PHP/server error output.`;
      setIsApiOnline(false);
      setApiError(message);
      console.error("[QueueFlow API check] " + message, error);
      return { connected: false, message };
    }

    if (!response.ok) {
      const message = `Backend returned HTTP ${response.status} ${response.statusText} at ${endpointUrl.toString()}: ${payload.message || "request failed"}`;
      setIsApiOnline(false);
      setApiError(message);
      console.error("[QueueFlow API check] " + message);
      return { connected: false, message };
    }
    if (payload.success !== true || typeof payload.data !== "object" || payload.data === null) {
      const message = `Backend responded at ${endpointUrl.toString()}, but its JSON was not a successful public_display.php response${payload.message ? `: ${payload.message}` : "."}`;
      setIsApiOnline(false);
      setApiError(message);
      console.error("[QueueFlow API check] " + message, payload);
      return { connected: false, message };
    }

    const message = `Connected — ${endpointUrl.toString()} responded with HTTP ${response.status} and valid JSON.`;
    setIsApiOnline(true);
    setApiError(null);
    console.info("[QueueFlow API check] " + message);
    return { connected: true, message };
  };

  const refreshPublicQueue = useCallback(async () => {
    try {
      const response = await requestApi<PublicDisplayData>("public_display.php");
      const data = response.data;
      const activeTokens = [
        ...(data.currently_serving ? [data.currently_serving] : []),
        ...(data.upcoming_tokens ?? data.waiting_tokens ?? []),
      ].map(tokenFromApi);
      setTokens(activeTokens);
      setQueueStatus({
        waitingCount: data.waiting_visitors ?? activeTokens.filter((token) => token.status === "waiting").length,
        estimatedWaitMinutes: data.average_wait_minutes ?? 5,
      });
      connected();
    } catch (error) {
      reportError(error, "Unable to load public queue data.");
    }
  }, []);

  const loadAdminData = useCallback(async () => {
    try {
      const [tokenResponse, statsResponse] = await Promise.all([
        requestApi<ApiToken[]>("manage_tokens.php?status=all&per_page=100"),
        requestApi<{
          total_tokens: number;
          waiting_visitors: number;
          completed_tokens: number;
          average_wait_minutes: number;
        }>("dashboard_stats.php"),
      ]);
      setTokens(tokenResponse.data.map(tokenFromApi));
      setDashboardStats({
        totalTokens: statsResponse.data.total_tokens,
        waitingVisitors: statsResponse.data.waiting_visitors,
        completedTokens: statsResponse.data.completed_tokens,
        averageWaitMinutes: statsResponse.data.average_wait_minutes,
      });
      setQueueStatus({
        waitingCount: statsResponse.data.waiting_visitors,
        estimatedWaitMinutes: statsResponse.data.average_wait_minutes,
      });
      connected();
    } catch (error) {
      reportError(error, "Unable to load administrator queue data.");
      if (error instanceof QueueApiError && error.status === 401) {
        setIsAdminLoggedIn(false);
      }
    }
  }, []);

  useEffect(() => {
    let active = true;
    const initialize = async () => {
      await Promise.all([refreshPublicQueue(), (async () => {
        try {
          const response = await requestApi<{ authenticated: boolean }>("admin_auth.php");
          if (active) {
            setIsAdminLoggedIn(response.authenticated === true);
            connected();
          }
        } catch (error) {
          if (active) reportError(error, "Unable to check administrator session.");
        }
      })()]);
      if (active) setIsLoading(false);
    };
    void initialize();
    return () => {
      active = false;
    };
  }, [refreshPublicQueue]);

  const registerVisitor = async (input: RegisterVisitorInput) => {
    try {
      const response = await requestApi<ApiToken>("register_visitor.php", "POST", {
        visitor_name: input.visitorName,
        mobile: input.phone,
        service: input.purpose,
      });
      const token = tokenFromApi(response.data);
      setTokens((current) => [...current.filter((item) => item.id !== token.id), token]);
      setQueueStatus((current) => ({
        ...current,
        waitingCount: current.waitingCount + 1,
      }));
      connected();

      try {
        const statusResponse = await requestApi<ApiToken & {
          queue_position?: number | null;
          estimated_wait_minutes?: number | null;
        }>(`get_token_status.php?token_id=${encodeURIComponent(token.id)}`);
        const updatedToken = {
          ...tokenFromApi(statusResponse.data),
          phone: token.phone,
        };
        setQueueStatus((current) => ({
          waitingCount: Math.max(current.waitingCount, updatedToken.queuePosition ?? 0),
          estimatedWaitMinutes:
            updatedToken.estimatedWaitMinutes ?? current.estimatedWaitMinutes,
        }));
        setTokens((current) =>
          current.map((item) => (item.id === updatedToken.id ? updatedToken : item)),
        );
        await refreshPublicQueue();
        return updatedToken;
      } catch (error) {
        reportError(error, "Token registered, but the latest status could not be loaded.");
        return token;
      }
    } catch (error) {
      if (!isConnectionError(error)) {
        reportError(error, "Unable to register visitor.");
        throw error;
      }
      const token = localTokenFromInput(input, tokens);
      setTokens((current) => [...current, token]);
      setQueueStatus((current) => ({
        ...current,
        waitingCount: current.waitingCount + 1,
      }));
      reportError(error, "PHP API is offline; created a local demo token instead.");
      return token;
    }
  };

  const checkTokenStatus = async (identifier: string) => {
    const trimmedIdentifier = identifier.trim();
    if (!trimmedIdentifier) {
      throw new Error("Enter a token number or token ID.");
    }

    const parameter = /^\d+$/.test(trimmedIdentifier) ? "token_id" : "token_number";
    try {
      const response = await requestApi<ApiToken>(
        `get_token_status.php?${parameter}=${encodeURIComponent(trimmedIdentifier)}`,
      );
      const token = tokenFromApi(response.data);
      setTokens((current) => [
        ...current.filter((item) => item.id !== token.id),
        token,
      ]);
      connected();
      return token;
    } catch (error) {
      reportError(error, "Unable to retrieve token status.");
      throw error;
    }
  };

  const cancelWaitingToken = async (id: string, mobile: string) => {
    const token = tokens.find((item) => item.id === id);
    if (id.startsWith("offline-")) {
      if (!token || token.status !== "waiting") {
        throw new Error("Only a waiting token can be cancelled.");
      }
      const cancelledToken = { ...token, status: "cancelled" as const };
      setTokens((current) =>
        current.map((item) => (item.id === id ? cancelledToken : item)),
      );
      setQueueStatus((current) => ({
        ...current,
        waitingCount: Math.max(0, current.waitingCount - 1),
      }));
      return cancelledToken;
    }

    try {
      const response = await requestApi<ApiToken>("cancel_token.php", "POST", {
        token_id: id,
        mobile,
      });
      const cancelledToken = {
        ...tokenFromApi(response.data),
        phone: token?.phone || mobile,
      };
      setTokens((current) => [
        ...current.filter((item) => item.id !== id),
        cancelledToken,
      ]);
      setQueueStatus((current) => ({
        ...current,
        waitingCount: Math.max(0, current.waitingCount - 1),
      }));
      connected();
      await refreshPublicQueue();
      return cancelledToken;
    } catch (error) {
      reportError(error, "Unable to cancel token.");
      throw error;
    }
  };

  const callNextToken = async () => {
    if (!isApiOnline) {
      const next = tokens.find((token) => token.status === "waiting");
      if (!next) return false;
      setTokens((current) =>
        current.map((token) => (token.id === next.id ? { ...token, status: "serving" } : token)),
      );
      setApiError("PHP API is offline; queue control is using local demo data.");
      return true;
    }
    try {
      await requestApi<ApiToken>("queue_control.php", "POST", { action: "call_next" });
      await loadAdminData();
      return true;
    } catch (error) {
      reportError(error, "Unable to call the next token.");
      return false;
    }
  };

  const updateTokenStatus = async (id: string, status: TokenStatus) => {
    const token = tokens.find((item) => item.id === id);
    if (status !== "completed" && status !== "closed") {
      setApiError("The PHP API only supports completing or skipping a token that is currently serving.");
      return false;
    }
    if (!token || token.status !== "serving") {
      setApiError("Only a currently serving token can be completed or skipped.");
      return false;
    }
    const action = status === "completed" ? "complete" : "skip";

    if (!isApiOnline) {
      setTokens((current) =>
        current.map((item) => (item.id === id ? { ...item, status } : item)),
      );
      setApiError("PHP API is offline; token status was changed in local demo data only.");
      return true;
    }
    try {
      await requestApi<ApiToken>("queue_control.php", "PATCH", {
        action,
        token_id: id,
      });
      await loadAdminData();
      return true;
    } catch (error) {
      reportError(error, "Unable to update token status.");
      return false;
    }
  };

  const updateTokenDetails = async (id: string, updates: Partial<QueueToken>) => {
    const token = tokens.find((item) => item.id === id);
    if (!token) return false;

    if (!isApiOnline) {
      setTokens((current) =>
        current.map((item) =>
          item.id === id
            ? {
                ...item,
                ...updates,
                id: item.id,
                status: item.status,
              }
            : item,
        ),
      );
      setApiError("PHP API is offline; edits are only in local demo data.");
      return true;
    }
    try {
      const response = await requestApi<ApiToken>("edit_closed_token.php", "PATCH", {
        token_id: id,
        visitor_name: updates.visitorName ?? token.visitorName,
        mobile: updates.phone ?? token.phone,
        service: updates.purpose ?? token.purpose,
      });
      const updatedToken = tokenFromApi(response.data);
      setTokens((current) =>
        current.map((item) => (item.id === id ? updatedToken : item)),
      );
      connected();
      return true;
    } catch (error) {
      reportError(error, "Unable to edit closed token.");
      return false;
    }
  };

  const loginAdmin = async (username: string, password: string) => {
    try {
      await requestApi<{ admin: { username: string } }>("admin_auth.php", "POST", {
        action: "login",
        username,
        password,
      });
      setIsAdminLoggedIn(true);
      connected();
      return true;
    } catch (error) {
      reportError(error, "Unable to sign in.");
      if (isConnectionError(error) && username.trim() === "admin" && password === "1234") {
        setIsAdminLoggedIn(true);
        setApiError("PHP API is offline; demo admin session is local only.");
        return true;
      }
      setIsAdminLoggedIn(false);
      return false;
    }
  };

  const logoutAdmin = async () => {
    setIsAdminLoggedIn(false);
    if (!isApiOnline) return;
    try {
      await requestApi<unknown>("admin_auth.php", "POST", { action: "logout" });
      connected();
    } catch (error) {
      reportError(error, "Local sign-out succeeded, but the server session could not be cleared.");
    }
  };

  const clearApiError = () => setApiError(null);

  return (
    <QueueContext.Provider
      value={{
        tokens,
        isAdminLoggedIn,
        isLoading,
        isApiOnline,
        apiError,
        dashboardStats,
        queueStatus,
        checkBackendConnection,
        checkTokenStatus,
        cancelWaitingToken,
        clearApiError,
        refreshPublicQueue,
        loadAdminData,
        registerVisitor,
        callNextToken,
        updateTokenStatus,
        updateTokenDetails,
        loginAdmin,
        logoutAdmin,
      }}
    >
      {children}
    </QueueContext.Provider>
  );
}

export function useQueue() {
  const context = useContext(QueueContext);
  if (!context) throw new Error("useQueue must be used within QueueProvider");
  return context;
}
