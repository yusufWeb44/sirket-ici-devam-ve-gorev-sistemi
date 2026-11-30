"use client";
// Ahmad Alamin - 230404933 (UC-01 Istemci Oturum Yonetimi ve Rol Yardimcilari)
import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiRequest, getStoredToken, setStoredToken } from "@/services/api";
import { Bildirim, Kullanici, Rol } from "@/types/domain";

interface AuthContextValue {
  user: Kullanici | null;
  bildirimler: Bildirim[];
  loading: boolean;
  login: (kullaniciAdi: string, sifre: string) => Promise<void>;
  logout: () => void;
  refreshProfile: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
  markNotificationRead: (bildirimId: number) => Promise<void>;
  hasRole: (...roles: Rol[]) => boolean;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<Kullanici | null>(null);
  const [bildirimler, setBildirimler] = useState<Bildirim[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const refreshProfile = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setBildirimler([]);
      setLoading(false);
      return;
    }

    try {
      const res = await apiRequest<{ success: boolean; user: Kullanici; bildirimler: Bildirim[] }>("/auth/me");
      setUser(res.user);
      setBildirimler(res.bildirimler || []);
    } catch {
      setStoredToken(null);
      setUser(null);
      setBildirimler([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshNotifications = useCallback(async () => {
    const token = getStoredToken();
    if (!token) return;
    try {
      const res = await apiRequest<{ success: boolean; bildirimler: Bildirim[] }>("/auth/me");
      setBildirimler(res.bildirimler || []);
    } catch {
      // Sessiz arka plan yenilemesinde aktif oturum akisi bozulmaz
    }
  }, []);

  useEffect(() => {
    refreshProfile();
  }, [refreshProfile]);

  useEffect(() => {
    if (!user) return;
    const handleFocusOrVisibility = () => {
      if (document.visibilityState !== "hidden") {
        void refreshNotifications();
      }
    };
    window.addEventListener("focus", handleFocusOrVisibility);
    document.addEventListener("visibilitychange", handleFocusOrVisibility);
    const intervalId = window.setInterval(() => {
      void refreshNotifications();
    }, 15000);
    return () => {
      window.removeEventListener("focus", handleFocusOrVisibility);
      document.removeEventListener("visibilitychange", handleFocusOrVisibility);
      window.clearInterval(intervalId);
    };
  }, [user, refreshNotifications]);

  const login = async (kullaniciAdi: string, sifre: string) => {
    const res = await apiRequest<{ success: boolean; token: string; user: Kullanici }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ kullaniciAdi, sifre }),
    });
    setStoredToken(res.token);
    setUser(res.user);
    await refreshProfile();
    router.push("/dashboard");
  };

  const logout = () => {
    setStoredToken(null);
    setUser(null);
    setBildirimler([]);
    router.push("/login");
  };

  const markNotificationRead = async (bildirimId: number) => {
    await apiRequest(`/auth/notifications/${bildirimId}/read`, { method: "PATCH" });
    setBildirimler((prev) => prev.map((b) => (b.bildirimId === bildirimId ? { ...b, okunduMu: true } : b)));
  };

  const hasRole = (...roles: Rol[]) => {
    if (!user) return false;
    return roles.includes(user.rol);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        bildirimler,
        loading,
        login,
        logout,
        refreshProfile,
        refreshNotifications,
        markNotificationRead,
        hasRole,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth sadece AuthProvider icinde kullanilabilir.");
  }
  return ctx;
}
