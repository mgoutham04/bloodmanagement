// Provides a demo-only role session; real authentication belongs on the API.
import { createContext, useContext, useMemo, useState } from "react";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("sbb-demo-user")) ?? null;
    } catch {
      return null;
    }
  });

  const value = useMemo(() => ({
    user,
    login(role, email = "") {
      const demoUser = {
        role,
        email: email || (role === "admin" ? "admin@lifeline.org" : "requester@cityhospital.org"),
        name: role === "admin" ? "Maya Chen" : "City General Hospital",
      };
      localStorage.setItem("sbb-demo-user", JSON.stringify(demoUser));
      setUser(demoUser);
    },
    logout() {
      localStorage.removeItem("sbb-demo-user");
      setUser(null);
    },
  }), [user]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider.");
  return context;
}
