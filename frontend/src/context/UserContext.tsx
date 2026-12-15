"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { fetchUsers, fetchMeApi, loginApi, SupervisorSimple, AuthUser, subscribeUnauthorized } from "@/lib/api";

interface UserContextType {
  currentUser: AuthUser | null;
  allUsers: SupervisorSimple[];
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  logout: () => void;
  setCurrentUser: (user: AuthUser | null) => void;
  refreshCurrentUser: () => Promise<AuthUser | null>;
  refreshUsers: () => Promise<void>;
}

const UserContext = createContext<UserContextType | undefined>(undefined);

export function UserProvider({ children }: { children: React.ReactNode }) {
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [allUsers, setAllUsers] = useState<SupervisorSimple[]>([]);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // 全ユーザーリスト読み込み
  const loadUsers = useCallback(async () => {
    try {
      const users = await fetchUsers();
      setAllUsers(users);
      return users;
    } catch (e) {
      console.error("Failed to load users:", e);
      return [];
    }
  }, []);

  // 現在の認証ユーザーを再取得（オンボーディング完了/スキップ後など）
  const refreshCurrentUser = useCallback(async (): Promise<AuthUser | null> => {
    const storedToken = typeof window !== "undefined" ? localStorage.getItem("currere_token") : null;
    if (!storedToken) return null;
    try {
      const me = await fetchMeApi();
      setCurrentUser(me);
      return me;
    } catch (e) {
      console.error("Failed to refresh current user:", e);
      return null;
    }
  }, []);

  // セッション復元処理（未ログイン時はユーザー一覧取得などの保護APIを呼び出さない）
  useEffect(() => {
    let active = true;

    async function restoreSession() {
      const storedToken =
        typeof window !== "undefined" ? localStorage.getItem("currere_token") : null;

      if (!storedToken) {
        if (active) {
          setIsLoading(false);
        }
        return;
      }

      if (active) {
        setToken(storedToken);
      }
      try {
        const me: AuthUser = await fetchMeApi();
        if (!active) return;
        setCurrentUser(me);
        await loadUsers();
      } catch (err) {
        console.warn("Stored token is invalid or expired:", err);
        if (typeof window !== "undefined") {
          localStorage.removeItem("currere_token");
        }
        if (!active) return;
        setToken(null);
        setCurrentUser(null);
        setAllUsers([]);
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    void restoreSession();
    return () => {
      active = false;
    };
  }, [loadUsers]);

  // ログイン関数（初回オンボーディング判定のため AuthUser を返却）
  const login = async (email: string, password: string): Promise<AuthUser> => {
    const res = await loginApi(email, password);
    const accessToken = res.access_token;
    if (typeof window !== "undefined") {
      localStorage.setItem("currere_token", accessToken);
    }
    setToken(accessToken);
    setCurrentUser(res.user);
    void loadUsers();

    return res.user;
  };

  // ログアウト関数
  const logout = useCallback(() => {
    if (typeof window !== "undefined") {
      localStorage.removeItem("currere_token");
    }
    setToken(null);
    setCurrentUser(null);
    setAllUsers([]);
  }, []);

  // API クライアント側で 401 Unauthorized（セッション失効）を検知したら自動ログアウト
  useEffect(() => {
    return subscribeUnauthorized(() => {
      logout();
    });
  }, [logout]);

  return (
    <UserContext.Provider
      value={{
        currentUser,
        allUsers,
        token,
        isAuthenticated: !!currentUser && !!token,
        isLoading,
        login,
        logout,
        setCurrentUser,
        refreshCurrentUser,
        refreshUsers: async () => {
          await loadUsers();
        },
      }}
    >
      {children}
    </UserContext.Provider>
  );
}

export function useCurrentUser() {
  const context = useContext(UserContext);
  if (!context) {
    throw new Error("useCurrentUser must be used within a UserProvider");
  }
  return context;
}
