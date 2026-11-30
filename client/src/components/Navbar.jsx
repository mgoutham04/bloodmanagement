// Compact top bar with page context, notifications, and account actions.
import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import Icon from "./Icons.jsx";

const titles = {
  "/admin": ["Overview", "Your blood bank at a glance"],
  "/inventory": ["Blood inventory", "Track units, availability and stock levels"],
  "/expiry-alerts": ["Expiry monitoring", "Prioritize units approaching their expiry date"],
  "/blood-requests": ["Blood requests", "Review and coordinate hospital requests"],
  "/reports": ["Reports", "Operational summaries for your blood bank"],
  "/requester": ["Requester overview", "Track your hospital's blood requests"],
  "/request-blood": ["Request blood", "Submit an operational request to a blood bank"],
};

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [title, subtitle] = titles[location.pathname] ?? ["Workspace", "Blood bank operations"];

  function signOut() {
    logout();
    navigate("/login");
  }

  return (
    <header className="topbar">
      <div className="topbar-mobile-brand"><span className="brand-mark"><Icon name="drop" size={21} /></span><strong>lifeline</strong></div>
      <div className="topbar-heading"><h1>{title}</h1><p>{subtitle}</p></div>
      <div className="topbar-actions">
        <div className="live-status"><span /> Demo workspace</div>
        <button className="profile-button" onClick={() => setMenuOpen((open) => !open)} aria-expanded={menuOpen}>
          <span className="avatar">{user?.role === "admin" ? "MC" : "CH"}</span>
          <span className="profile-copy"><strong>{user?.name}</strong><small>{user?.role === "admin" ? "Blood bank admin" : "Hospital / requester"}</small></span>
          <span className="chevron">⌄</span>
        </button>
        {menuOpen && <div className="profile-menu"><button onClick={signOut}><Icon name="logout" size={17} /> Sign out</button></div>}
      </div>
    </header>
  );
}
