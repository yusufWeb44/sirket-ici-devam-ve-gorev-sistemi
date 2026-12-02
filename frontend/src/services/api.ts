// Mohamad BIRAHJAKLI - 230404939 (Merkezi API Istemcisi ve IK Kurali Hata Ayristiricisi)
import { AlertState } from "@/types/domain";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api";
const TOKEN_KEY = "sirket_devam_jwt_token";
const GET_CACHE_TTL_MS = 20_000;
const GET_SWR_REVALIDATE_MS = 10_000;

interface CacheEntry {
  data: unknown;
  timestamp: number;
}

const getResponseCache = new Map<string, CacheEntry>();
const inFlightGetRequests = new Map<string, Promise<unknown>>();
let cacheEpoch = 0;

export function clearApiCache(): void {
  cacheEpoch += 1;
  getResponseCache.clear();
  inFlightGetRequests.clear();
}

export class ApiRuleError extends Error {
  public readonly rule: string;
  public readonly status: number;

  constructor(message: string, rule = "HATA", status = 400) {
    super(message);
    this.name = "ApiRuleError";
    this.rule = rule;
    this.status = status;
  }
}

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (typeof window === "undefined") return;
  const previousToken = localStorage.getItem(TOKEN_KEY);
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
  if (!token || previousToken !== token) {
    clearApiCache();
  }
}

async function executeFetch<T>(path: string, options: RequestInit, token: string | null): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...((options.headers as Record<string, string>) || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
      cache: "no-store",
    });
  } catch {
    throw new ApiRuleError(
      "Sunucuya baglanilamadi. Backend API (port 5000) calisiyor mu kontrol edin.",
      "BAGLANTI",
      0
    );
  }

  const data = await response.json().catch(() => ({}));

  if (!response.ok || data.success === false) {
    throw new ApiRuleError(
      data.message || "Islem sirasinda sunucu hatasi olustu.",
      data.rule || "SISTEM",
      response.status
    );
  }

  return data as T;
}

function startDeduplicatedGet<T>(
  cacheKey: string,
  path: string,
  options: RequestInit,
  token: string | null,
  cacheableResponse: boolean
): Promise<T> {
  const existingInFlight = !options.signal ? inFlightGetRequests.get(cacheKey) : undefined;
  if (existingInFlight) {
    return existingInFlight as Promise<T>;
  }

  const requestEpoch = cacheEpoch;
  const fetchPromise = executeFetch<T>(path, options, token)
    .then((data) => {
      if (cacheableResponse && requestEpoch === cacheEpoch && getStoredToken() === token) {
        getResponseCache.set(cacheKey, {
          data,
          timestamp: Date.now(),
        });
      }
      return data;
    })
    .finally(() => {
      if (inFlightGetRequests.get(cacheKey) === fetchPromise) {
        inFlightGetRequests.delete(cacheKey);
      }
    });

  if (!options.signal) {
    inFlightGetRequests.set(cacheKey, fetchPromise);
  }

  return fetchPromise;
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const method = (options.method || "GET").toUpperCase();
  const isGet = method === "GET";
  const isMutating = method === "POST" || method === "PUT" || method === "PATCH" || method === "DELETE";

  if (isGet) {
    const cacheableResponse = path !== "/auth/me";
    const cacheKey = `${token ?? "anon"}:${path}`;
    const cached = cacheableResponse ? getResponseCache.get(cacheKey) : undefined;

    if (cached) {
      const age = Date.now() - cached.timestamp;
      if (age < GET_CACHE_TTL_MS) {
        if (age >= GET_SWR_REVALIDATE_MS && !inFlightGetRequests.has(cacheKey)) {
          void startDeduplicatedGet<T>(cacheKey, path, options, token, true).catch(() => {});
        }
        return cached.data as T;
      }
      getResponseCache.delete(cacheKey);
    }

    return startDeduplicatedGet<T>(cacheKey, path, options, token, cacheableResponse);
  }

  try {
    return await executeFetch<T>(path, options, token);
  } finally {
    if (isMutating) {
      clearApiCache();
    }
  }
}

export function toAlertError(err: unknown): AlertState {
  if (err instanceof ApiRuleError) {
    return {
      type: "error",
      rule: err.rule,
      message: err.message,
    };
  }
  if (err instanceof Error) {
    return {
      type: "error",
      rule: "SISTEM",
      message: err.message,
    };
  }
  return {
    type: "error",
    rule: "SISTEM",
    message: "Beklenmeyen bir hata olustu.",
  };
}

export async function resetUserPassword(
  userId: number,
  yeniSifre: string
): Promise<{ success: boolean; message: string }> {
  return apiRequest<{ success: boolean; message: string }>(
    `/admin-finance/users/${userId}/password`,
    {
      method: "PUT",
      body: JSON.stringify({ yeniSifre }),
    }
  );
}

export async function requestPasswordReset(
  kullaniciAdi: string,
  iletisimBilgisi?: string
): Promise<{ success: boolean; message: string }> {
  const trimmedContact = iletisimBilgisi?.trim();
  return apiRequest<{ success: boolean; message: string }>(
    "/auth/forgot-password-request",
    {
      method: "POST",
      body: JSON.stringify({
        kullaniciAdi,
        ...(trimmedContact ? { iletisimBilgisi: trimmedContact } : {}),
      }),
    }
  );
}
