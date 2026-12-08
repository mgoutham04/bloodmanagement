// Defines public entry points and role-protected application routes.
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import AppLayout from "./components/AppLayout.jsx";
import ProtectedRoute from "./components/ProtectedRoute.jsx";
import AdminDashboard from "./pages/AdminDashboard.jsx";
import BloodRequests from "./pages/BloodRequests.jsx";
import ExpiryAlerts from "./pages/ExpiryAlerts.jsx";
import Home from "./pages/Home.jsx";
import Inventory from "./pages/Inventory.jsx";
import BloodBankResponse from "./pages/BloodBankResponse.jsx";
import BloodBankOffers from "./pages/BloodBankOffers.jsx";
import BloodBankProfile from "./pages/BloodBankProfile.jsx";
import IncomingCityRequests from "./pages/IncomingCityRequests.jsx";
import Login from "./pages/Login.jsx";
import Register from "./pages/Register.jsx";
import Reports from "./pages/Reports.jsx";
import RequestBlood from "./pages/RequestBlood.jsx";
import RequesterDashboard from "./pages/RequesterDashboard.jsx";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route element={<ProtectedRoute role="admin" />}>
          <Route element={<AppLayout />}>
            <Route path="/admin" element={<AdminDashboard />} />
            <Route path="/inventory" element={<Inventory />} />
            <Route path="/expiry-alerts" element={<ExpiryAlerts />} />
            <Route path="/blood-requests" element={<BloodRequests />} />
            <Route path="/incoming-city-requests" element={<IncomingCityRequests />} />
            <Route path="/blood-bank-profile" element={<BloodBankProfile />} />
            <Route path="/blood-bank-response/:recipientId" element={<BloodBankResponse />} />
            <Route path="/reports" element={<Reports />} />
          </Route>
        </Route>
        <Route element={<ProtectedRoute role="requester" />}>
          <Route element={<AppLayout />}>
            <Route path="/requester" element={<RequesterDashboard />} />
            <Route path="/request-blood" element={<RequestBlood />} />
            <Route path="/blood-bank-offers" element={<BloodBankOffers />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
