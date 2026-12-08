// Shared responsive application frame for authenticated screens.
import { Outlet } from "react-router-dom";
import Navbar from "./Navbar.jsx";
import Sidebar from "./Sidebar.jsx";

export default function AppLayout() {
  return (
    <div className="app-frame">
      <Sidebar />
      <div className="app-main">
        <Navbar />
        <main className="page-content"><Outlet /></main>
        <footer className="app-footer">
          <span>Smart Blood Bank Management System</span>
          <span>This website manages blood product inventory and requests only. Product issue, compatibility testing, screening, storage, and transfusion decisions require authorized healthcare professionals.</span>
        </footer>
      </div>
    </div>
  );
}
