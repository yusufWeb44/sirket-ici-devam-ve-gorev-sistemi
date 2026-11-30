// Mohamad BIRAHJAKLI - 230404939 (Merkezi API Istemcisi ve IK Kurali Hata Ayristiricisi)
import { AlertState } from "@/types/domain";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api";
const TOKEN_KEY = "sirket_devam_jwt_token";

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
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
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
