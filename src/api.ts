const API_BASE_URL = (
  (import.meta as any).env?.VITE_API_BASE_URL || ""
).replace(/\/$/, "");
let authToken: string | null = null;

export function setAuthToken(token: string | null) {
  authToken = token;
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export async function apiRequest<T>(
  path: string,
  options: { method?: string; body?: unknown } = {},
): Promise<T> {
  if (!API_BASE_URL) {
    throw new ApiError(
      0,
      "API URL is missing. Check the VITE_API_BASE_URL setting and restart the app.",
    );
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: options.method ?? "GET",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body:
        options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    throw new ApiError(
      0,
      "Could not reach the backend. Check your connection and the backend deployment.",
    );
  }

  const raw = await response.text();
  let data: any = null;
  try {
    data = raw ? JSON.parse(raw) : null;
  } catch {
    /* non-JSON response */
  }

  if (!response.ok) {
    const message =
      data?.message ||
      data?.error ||
      (response.status === 404
        ? "The backend route was not found. Check the deployed backend routes."
        : response.status === 401
          ? "Please sign in again."
          : `Request failed (${response.status}).`);
    throw new ApiError(response.status, message);
  }

  return data as T;
}

export type User = { _id: string; name: string; email: string };
export type Account = { _id: string; status?: string; [key: string]: unknown };

export const authApi = {
  login: (email: string, password: string) =>
    apiRequest<{ token: string; user: User }>("/api/auth/login", {
      method: "POST",
      body: { email, password },
    }),
  register: (name: string, email: string, password: string) =>
    apiRequest<{ token: string; user: User }>("/api/auth/register", {
      method: "POST",
      body: { name, email, password },
    }),
  logout: () =>
    apiRequest<{ message: string }>("/api/auth/logout", { method: "POST" }),
};
export const accountApi = {
  list: () => apiRequest<{ accounts: Account[] }>("/api/accounts"),
  create: () =>
    apiRequest<{ account: Account }>("/api/accounts", {
      method: "POST",
      body: {},
    }),
  balance: (id: string) =>
    apiRequest<{ accountId: string; balance: number }>(
      `/api/accounts/balance/${encodeURIComponent(id)}`,
    ),
};
export const transactionApi = {
  create: (
    fromAccount: string,
    toAccount: string,
    amount: number,
    idempotencyKey: string,
  ) =>
    apiRequest<{ message: string; transaction: unknown }>("/api/transactions", {
      method: "POST",
      body: { fromAccount, toAccount, amount, idempotencyKey },
    }),
};
