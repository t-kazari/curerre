"use client";

import React, { createContext, useContext, useState, useEffect, useCallback } from "react";
import { fetchUsers, fetchMeApi, loginApi, SupervisorSimple, AuthUser } from "@/lib/api";

interface UserContextType {
  currentUser: SupervisorSimple | null;
  allUsers: SupervisorSimple[];
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  setCurrentUser: (user: SupervisorSimple) => void;
  refreshUsers: () => Promise<void>;
}

const UserContext = createContext<UserContextType | undefined>(undefined);

export function UserProvider({ children }: { children: React.ReactNode }) {
  const [currentUser, setCurrentUser] = useState<SupervisorSimple | null>(null);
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

  // セッション復元処理
  const initSession = useCallback(async () => {
    setIsLoading(true);
    try {
      const users = await loadUsers();
      const storedToken = typeof window !== "undefined" ? localStorage.getItem("currere_token") : null;

      if (storedToken) {
        setToken(storedToken);
        try {
          const me: AuthUser = await fetchMeApi();
          const matched = users.find((u) => u.id === me.id);
          if (matched) {
            setCurrentUser(matched);
          } else {
            setCurrentUser({
              id: me.id,
              name: me.name,
              email: me.email,
              role: me.role,
              department: me.department || undefined,
              is_mentor: me.is_mentor,
            });
          }
        } catch (err) {
          console.warn("Stored token is invalid or expired:", err);
          if (typeof window !== "undefined") {
            localStorage.removeItem("currere_token");
          }
          setToken(null);
          setCurrentUser(null);
        }
      } else {
        // トークン未設定時
        setToken(null);
        setCurrentUser(null);
      }
    } finally {
      setIsLoading(false);
    }
  }, [loadUsers]);

  useEffect(() => {
    initSession();
  }, [initSession]);

  // ログイン関数
  const login = async (email: string, password: string) => {
    const res = await loginApi(email, password);
    const accessToken = res.access_token;
    if (typeof window !== "undefined") {
      localStorage.setItem("currere_token", accessToken);
    }
    setToken(accessToken);

    // ユーザー設定
    const users = allUsers.length > 0 ? allUsers : await loadUsers();
    const matched = users.find((u) => u.id === res.user.id);
    if (matched) {
      setCurrentUser(matched);
    } else {
      setCurrentUser({
        id: res.user.id,
        name: res.user.name,
        email: res.user.email,
        role: res.user.role,
        department: res.user.department || undefined,
        is_mentor: res.user.is_mentor,
      });
    }
  };

  // ログアウト関数
  const logout = () => {
    if (typeof window !== "undefined") {
      localStorage.removeItem("currere_token");
    }
    setToken(null);
    setCurrentUser(null);
  };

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
