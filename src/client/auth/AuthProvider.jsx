"use client";

// Holds the signed-in user for the whole system.
//
// This is the same code App.jsx used to run: show the saved user straight
// away so there is no blank screen, then ask the server again so that a
// permission an administrator just changed takes effect on the next load
// without the person signing out, and sign the person out if the saved
// sign-in is no longer valid.

import { createContext, useContext, useEffect, useState } from "react";
import api from "../api/client";

const AuthContext = createContext({ user: null, setUser: () => {}, loading: true });

export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = sessionStorage.getItem("token");
    const userData = sessionStorage.getItem("user");
    if (token && userData) {
      const cachedUser = JSON.parse(userData);
      setUser(cachedUser); // show cached user immediately, no blank screen

      // Refresh permissions from server so admin's role/permission
      // changes take effect on next load without needing re-login.
      api.get("/auth/me")
        .then((res) => {
          const fresh = { ...cachedUser, ...res.data };
          setUser(fresh);
          sessionStorage.setItem("user", JSON.stringify(fresh));
        })
        .catch(() => {
          // token invalid/expired — force logout
          sessionStorage.removeItem("token");
          sessionStorage.removeItem("user");
          setUser(null);
        });
    }
    setLoading(false);
  }, []);

  return (
    <AuthContext.Provider value={{ user, setUser, loading }}>
      {children}
    </AuthContext.Provider>
  );
}

export default AuthProvider;
