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
          <span>This academic prototype supports inventory and request management. Blood screening, compatibility testing, and transfusion decisions must be handled by authorized healthcare professionals.</span>
        </footer>
      </div>
    </div>
  );
}
