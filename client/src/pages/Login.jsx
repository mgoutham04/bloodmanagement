// Role-aware sign-in form for the academic prototype.
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import Icon from "../components/Icons.jsx";

export default function Login() {
  const { login, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [role, setRole] = useState(() => new URLSearchParams(location.search).get("role") === "requester" ? "requester" : "admin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    const nextErrors = {};
    if (!email.trim()) nextErrors.email = "Enter your email address.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) nextErrors.email = "Enter a valid email address.";
    if (!password) nextErrors.password = "Enter your password.";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    setSubmitting(true);
    try {
      const authenticatedUser = await login(email.trim(), password);
      if (authenticatedUser.role !== role) {
        logout();
        setErrors({ form: `This account is registered as a ${authenticatedUser.role}. Select that role and try again.` });
        return;
      }
      const roleHome = role === "admin" ? "/admin" : "/requester";
      const requestedPath = location.state?.from?.pathname;
      const rolePrefix = role === "admin"
        ? ["/admin", "/inventory", "/expiry-alerts", "/blood-requests", "/incoming-city-requests", "/blood-bank-response", "/reports"]
        : ["/requester", "/request-blood"];
      const canReturnToPath = rolePrefix.some((prefix) => (
        requestedPath === prefix || requestedPath?.startsWith(`${prefix}/`)
      ));
      navigate(canReturnToPath ? requestedPath : roleHome, { replace: true });
    } catch (error) {
      setErrors({ form: error.message || "Sign-in failed. Check your connection and try again." });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-art"><Link className="brand light-brand" to="/"><span className="brand-mark"><Icon name="drop" size={23} /></span><span className="brand-copy"><strong>lifeline</strong><small>blood bank system</small></span></Link><div className="auth-art-content"><span className="eyebrow light-eyebrow">A MORE CONNECTED WORKSPACE</span><h1>Better visibility<br />for every <em>product.</em></h1><p>One place to coordinate blood product inventory, label-date review, and hospital requests.</p><div className="auth-art-note"><Icon name="shield" size={19} /><span>Clear information. Thoughtful coordination.</span></div></div><div className="auth-art-footer">SMART BLOOD BANK · ACADEMIC PROTOTYPE</div></div>
      <div className="auth-panel"><div className="auth-form-wrap"><Link className="auth-back" to="/">← Back to home</Link><span className="section-kicker">WELCOME BACK</span><h2>Sign in to your workspace</h2><p className="auth-subtitle">Select your role and enter your account details.</p>
        <form onSubmit={handleSubmit}>
          <label className="field-label" id="workspace-role-label">Workspace role</label>
          <div className="role-picker" role="group" aria-labelledby="workspace-role-label">
            <button type="button" className={`role-option${role === "admin" ? " selected" : ""}`} aria-pressed={role === "admin"} onClick={() => setRole("admin")}><span className="role-icon"><Icon name="grid" size={18} /></span><span><strong>Blood bank admin</strong><small>Manage inventory & requests</small></span><i>{role === "admin" ? "●" : "○"}</i></button>
            <button type="button" className={`role-option${role === "requester" ? " selected" : ""}`} aria-pressed={role === "requester"} onClick={() => setRole("requester")}><span className="role-icon requester"><Icon name="inbox" size={18} /></span><span><strong>Hospital / requester</strong><small>Submit & track requests</small></span><i>{role === "requester" ? "●" : "○"}</i></button>
          </div>
          <label className="field-label" htmlFor="login-email">Email</label>
          <input id="login-email" className="text-input" type="email" autoComplete="username" placeholder={role === "admin" ? "name@bloodbank.org" : "name@hospital.org"} value={email} onChange={(event) => { setEmail(event.target.value); setErrors((current) => ({ ...current, email: "" })); }} aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? "login-email-error" : undefined} />
          {errors.email && <span className="field-error" id="login-email-error">{errors.email}</span>}
          <label className="field-label" htmlFor="login-password">Password</label>
          <input id="login-password" className="text-input" type="password" autoComplete="current-password" placeholder="Enter your password" value={password} onChange={(event) => { setPassword(event.target.value); setErrors((current) => ({ ...current, password: "" })); }} aria-invalid={Boolean(errors.password)} aria-describedby={errors.password ? "login-password-error" : undefined} />
          {errors.password && <span className="field-error" id="login-password-error">{errors.password}</span>}
          {errors.form && <span className="field-error" role="alert">{errors.form}</span>}
          <button type="submit" className="button button-primary auth-submit" disabled={submitting}>{submitting ? "Signing in..." : "Login"} <Icon name="arrow" size={17} /></button>
        </form>
        <p className="auth-legal">Sign in with an account registered in the connected BloodBank API.</p><p className="auth-register">New to the workspace? <Link to="/register">Create an account</Link></p>
        <footer className="auth-footer">This website manages blood product inventory and requests only. Product issue, compatibility testing, screening, storage, and transfusion decisions require authorized healthcare professionals.</footer>
      </div></div>
    </main>
  );
}
