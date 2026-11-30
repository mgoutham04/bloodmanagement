// Enforces the demo session and role boundaries for frontend routes.
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";

export default function ProtectedRoute({ role }) {
  const { user } = useAuth();
  const location = useLocation();

  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;
  if (user.role !== role) return <Navigate to={user.role === "admin" ? "/admin" : "/requester"} replace />;
  return <Outlet />;
}
