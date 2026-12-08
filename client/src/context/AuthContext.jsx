// Stores the API-authenticated user and bearer token for the current browser session.
import { createContext, useContext, useMemo, useState } from "react";
import { login as authenticate } from "../services/authService.js";

const AuthContext = createContext(null);

function getSavedSession() {
  const token = sessionStorage.getItem("sbb-auth-token");
  const savedUser = sessionStorage.getItem("sbb-auth-user");
  if (!token || !savedUser) return null;
  try {
    return { token, user: JSON.parse(savedUser) };
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(getSavedSession);

  const value = useMemo(() => ({
    user: session?.user ?? null,
    token: session?.token ?? null,
    async login(email, password) {
      const result = await authenticate(email, password);
      const nextSession = { token: result.token, user: result.user };
      sessionStorage.setItem("sbb-auth-token", result.token);
      sessionStorage.setItem("sbb-auth-user", JSON.stringify(result.user));
      setSession(nextSession);
      return result.user;
    },
    logout() {
      sessionStorage.removeItem("sbb-auth-token");
      sessionStorage.removeItem("sbb-auth-user");
      setSession(null);
    },
  }), [session]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider.");
  return context;
}
