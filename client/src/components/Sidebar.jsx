// Role-aware navigation links and sign-out action for the application.
import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import Icon from "./Icons.jsx";

const adminLinks = [
  { to: "/admin", label: "Dashboard", icon: "grid" },
  { to: "/inventory", label: "Product inventory", icon: "drop" },
  { to: "/blood-requests", label: "Requests", icon: "inbox" },
  { to: "/incoming-city-requests", label: "Incoming city requests", icon: "inbox" },
  { to: "/blood-bank-profile", label: "My Blood Bank Profile", icon: "grid" },
  { to: "/expiry-alerts", label: "Expiry monitoring", icon: "clock" },
  { to: "/reports", label: "Reports", icon: "chart" },
];

export default function Sidebar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const isAdmin = user?.role === "admin";
  const links = isAdmin ? adminLinks : [
    { to: "/requester", label: "Overview", icon: "grid" },
    { to: "/request-blood", label: "Request product", icon: "plus" },
    { to: "/blood-bank-offers", label: "Blood Bank Offers", icon: "inbox" },
  ];

  function handleLogout() {
    logout();
    navigate("/login", { replace: true });
  }

  return (
    <aside className="sidebar">
      <NavLink className="brand" to={isAdmin ? "/admin" : "/requester"}>
        <span className="brand-mark"><Icon name="drop" size={23} /></span>
        <span className="brand-copy"><strong>lifeline</strong><small>blood bank system</small></span>
      </NavLink>
      <div className="sidebar-label">WORKSPACE</div>
      <nav className="sidebar-nav" aria-label="Main navigation">
        {links.map(({ to, label, icon, badge }) => (
          <NavLink key={to} to={to} end aria-label={label} className={({ isActive }) => `nav-link${isActive ? " active" : ""}`}>
            <Icon name={icon} />
            <span>{label}</span>
            {badge && <span className="nav-badge">{badge}</span>}
          </NavLink>
        ))}
        <button type="button" className="nav-link sidebar-logout" onClick={handleLogout} aria-label="Logout">
          <Icon name="logout" />
          <span>Logout</span>
        </button>
      </nav>
      <div className="sidebar-bottom">
        <div className="sidebar-help">
          <span className="help-icon"><Icon name="shield" size={18} /></span>
          <strong>Connected workspace</strong>
          <p>Changes are saved to the blood bank database.</p>
        </div>
        <div className="sidebar-version">SMART BLOOD BANK <span>v1.0</span></div>
      </div>
    </aside>
  );
}
