// Compact top bar with page context, notifications, and account actions.
import { useEffect, useState } from "react";
import { io } from "socket.io-client";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import { getNotifications, markNotificationRead } from "../services/notificationService.js";
import { apiSocketUrl } from "../services/apiClient.js";
import Icon from "./Icons.jsx";

const titles = {
  "/admin": ["Overview", "Your blood bank at a glance"],
  "/inventory": ["Blood product inventory", "Track product types, quantities and label dates"],
  "/expiry-alerts": ["Expiry monitoring", "Review label dates and same-group FEFO suggestions"],
  "/blood-requests": ["Blood requests", "Review and coordinate hospital requests"],
  "/incoming-city-requests": ["Incoming City Requests", "Requests assigned to your blood bank"],
  "/blood-bank-response": ["Blood Bank Response", "Review and respond to a city-broadcast request"],
  "/reports": ["Reports", "Operational summaries for your blood bank"],
  "/requester": ["Requester overview", "Track your hospital's blood requests"],
  "/request-blood": ["Request blood product", "Submit an operational request to a blood bank"],
  "/blood-bank-offers": ["Blood Bank Offers", "Compare responses to your city requests"],
};

export default function Navbar() {
  const { user, token, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [notificationError, setNotificationError] = useState("");
  const [liveConnectionError, setLiveConnectionError] = useState("");
  const isAdmin = user?.role === "admin";
  const [title, subtitle] = titles[location.pathname] ?? (location.pathname.startsWith("/blood-bank-response/")
    ? titles["/blood-bank-response"]
    : ["Workspace", "Blood bank operations"]);

  useEffect(() => {
    if (!token) return undefined;
    let active = true;
    async function loadNotifications() {
      try {
        const result = await getNotifications();
        if (active) {
          setNotifications((current) => {
            const notificationsById = new Map(current.map((notification) => [notification._id, notification]));
            for (const notification of result.notifications) {
              notificationsById.set(notification._id, notification);
            }
            return [...notificationsById.values()]
              .sort((left, right) => new Date(right.createdAt) - new Date(left.createdAt))
              .slice(0, 20);
          });
          setNotificationError("");
        }
      } catch (error) {
        if (active) setNotificationError(error.message || "Notifications could not be loaded.");
      }
    }
    const socket = io(apiSocketUrl, { auth: { token } });
    socket.on("connect", () => {
      if (active) setLiveConnectionError("");
    });
    socket.on("connect_error", () => {
      if (active) setLiveConnectionError("Live updates are reconnecting; saved notifications will still load.");
    });
    socket.on("notification", (notification) => {
      if (!active) return;
      setNotifications((current) => [
        notification,
        ...current.filter((item) => item._id !== notification._id),
      ].slice(0, 20));
      setNotificationError("");
    });
    loadNotifications();
    const intervalId = window.setInterval(loadNotifications, 30000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
      socket.disconnect();
    };
  }, [token]);

  const unreadCount = notifications.filter((notification) => !notification.readAt).length;

  function signOut() {
    logout();
    navigate("/login");
  }

  async function openNotification(notification) {
    try {
      if (!notification.readAt) {
        await markNotificationRead(notification._id);
        const { notifications: refreshedNotifications } = await getNotifications();
        setNotifications(refreshedNotifications
          .sort((left, right) => new Date(right.createdAt) - new Date(left.createdAt))
          .slice(0, 20));
      }
      setNotificationsOpen(false);
      navigate(isAdmin ? "/incoming-city-requests" : "/blood-bank-offers");
    } catch (error) {
      setNotificationError(error.message || "Notification could not be opened.");
    }
  }

  return (
    <header className="topbar">
      <div className="topbar-mobile-brand"><span className="brand-mark"><Icon name="drop" size={21} /></span><strong>lifeline</strong></div>
      <div className="topbar-heading"><h1>{title}</h1><p>{subtitle}</p></div>
      <div className="topbar-actions">
        <div className="live-status"><span /> API-backed workspace</div>
        {token && (
          <div className="notification-menu-wrap">
            <button type="button" className="icon-button notification-button" aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`} aria-expanded={notificationsOpen} onClick={() => { setNotificationsOpen((open) => !open); setMenuOpen(false); }}>
              <Icon name="bell" size={18} />
              {unreadCount > 0 && <span className="notification-count">{unreadCount > 9 ? "9+" : unreadCount}</span>}
            </button>
            {notificationsOpen && (
              <section className="notification-panel" aria-label="Notifications">
                <div className="notification-panel-heading"><strong>Notifications</strong><span>{unreadCount} unread</span></div>
                {notificationError && <p className="notification-error" role="alert">{notificationError}</p>}
                {liveConnectionError && <p className="notification-live-status" role="status">{liveConnectionError}</p>}
                {notifications.length === 0 && !notificationError
                  ? <p className="notification-empty">No notifications yet.</p>
                  : <div className="notification-list">{notifications.map((notification) => (
                    <button type="button" key={notification._id} className={`notification-item${notification.readAt ? "" : " unread"}`} onClick={() => openNotification(notification)}>
                      <span className="notification-item-dot" />
                      <span><strong>{notification.title}</strong><small>{notification.message}</small><small>{new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(new Date(notification.createdAt))}</small></span>
                    </button>
                  ))}</div>}
              </section>
            )}
          </div>
        )}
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
