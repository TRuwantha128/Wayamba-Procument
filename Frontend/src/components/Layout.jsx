import { Outlet, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import Navigation from "./Navigation";
import Footer from "./Footer";
import api from "../api/client";
import { dialog } from "../utils/dialog";
import { LogOut } from "lucide-react";
import "./Layout.css";

export default function Layout({ user, setUser }) {
  const navigate = useNavigate();

  // ── Re-fetch permissions on every page load ──────────────────────
  // This means when admin adds/removes a permission, the user sees
  // the change immediately on next navigation (no logout needed)
  useEffect(() => {
    if (!user) return;
    const refreshPermissions = async () => {
      try {
        const res = await api.get("/auth/my-permissions");
        const permissions = res.data.permissions || [];
        // Only update if permissions actually changed
        const current = JSON.stringify(user.permissions || []);
        const fresh   = JSON.stringify(permissions);
        if (current !== fresh) {
          const updatedUser = { ...user, permissions };
          setUser(updatedUser);
          sessionStorage.setItem("user", JSON.stringify(updatedUser));
        }
      } catch {
        // silently fail — don't log out user on network error
      }
    };
    refreshPermissions();
  }, []);

  const handleLogout = async () => {
    const ok = await dialog.confirm("You will need to sign in again to continue.", { title: "Log out?", tone: "warning", icon: LogOut, className: "dlg-logout", confirmText: "Log out" });
    if (!ok) return;
    sessionStorage.removeItem("token");
    sessionStorage.removeItem("user");
    setUser(null);
    navigate("/login");
  };

  return (
    <div className="layout">
      <Navigation user={user} onLogout={handleLogout} />
      <main className="main-content">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}