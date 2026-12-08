// Validated, role-specific registration form for the academic prototype.
import { useState } from "react";
import { Link } from "react-router-dom";
import Icon from "../components/Icons.jsx";
import { register } from "../services/authService.js";

const requesterFields = [
  { name: "fullName", label: "Full name", placeholder: "Your full name", autoComplete: "name" },
  { name: "organization", label: "Hospital or organization name", placeholder: "e.g. City General Hospital", autoComplete: "organization" },
  { name: "email", label: "Email", placeholder: "name@hospital.org", type: "email", autoComplete: "email" },
  { name: "phone", label: "Phone number", placeholder: "+1 (555) 000-0000", type: "tel", autoComplete: "tel" },
  { name: "city", label: "City", placeholder: "Your city", autoComplete: "address-level2" },
];

const adminFields = [
  { name: "organization", label: "Blood bank name", placeholder: "e.g. Lifeline Blood Center", autoComplete: "organization" },
  { name: "fullName", label: "Admin name", placeholder: "Your full name", autoComplete: "name" },
  { name: "email", label: "Email", placeholder: "name@bloodbank.org", type: "email", autoComplete: "email" },
  { name: "phone", label: "Phone number", placeholder: "+1 (555) 000-0000", type: "tel", autoComplete: "tel" },
  { name: "city", label: "City", placeholder: "Blood bank city", autoComplete: "address-level2" },
  { name: "address", label: "Blood bank address", placeholder: "Street, city, postal code", autoComplete: "street-address" },
];

const initialValues = { fullName: "", organization: "", email: "", phone: "", city: "", address: "", password: "", confirmPassword: "" };

export default function Register() {
  const [role, setRole] = useState("requester");
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const fields = role === "admin" ? adminFields : requesterFields;

  function updateField(event) {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: "", form: "" }));
    setSubmitted(false);
  }

  function validate() {
    const nextErrors = {};
    for (const field of fields) {
      const value = values[field.name].trim();
      if (!value) {
        nextErrors[field.name] = `${field.label} is required.`;
      } else if (field.name === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
        nextErrors.email = "Enter a valid email address.";
      } else if (field.name === "phone" && !/^\+?[0-9\s().-]{7,20}$/.test(value)) {
        nextErrors.phone = "Enter a valid phone number.";
      } else if (field.name === "address" && value.length < 5) {
        nextErrors.address = "Enter a complete address.";
      }
    }

    if (!values.password) nextErrors.password = "Create a password.";
    else if (values.password.length < 8) nextErrors.password = "Use at least 8 characters.";
    if (!values.confirmPassword) nextErrors.confirmPassword = "Confirm your password.";
    else if (values.password !== values.confirmPassword) nextErrors.confirmPassword = "Passwords do not match.";
    return nextErrors;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const nextErrors = validate();
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      setSubmitted(false);
      return;
    }

    setSubmitting(true);
    try {
      await register({
        name: values.fullName.trim(),
        organizationName: values.organization.trim(),
        email: values.email.trim(),
        phone: values.phone.trim(),
        city: values.city.trim(),
        role,
        password: values.password,
        ...(role === "admin" ? {
          bloodBankName: values.organization.trim(),
          address: values.address.trim(),
        } : {}),
      });
      setValues((current) => ({ ...current, password: "", confirmPassword: "" }));
      setSubmitted(true);
    } catch (error) {
      setErrors({ form: error.message || "Account creation failed. Please try again." });
      setSubmitted(false);
    } finally {
      setSubmitting(false);
    }
  }

  function chooseRole(nextRole) {
    setRole(nextRole);
    setErrors({});
    setSubmitted(false);
  }

  return (
    <main className="auth-page">
      <div className="auth-art"><Link className="brand light-brand" to="/"><span className="brand-mark"><Icon name="drop" size={23} /></span><span className="brand-copy"><strong>lifeline</strong><small>blood bank system</small></span></Link><div className="auth-art-content"><span className="eyebrow light-eyebrow">A MORE CONNECTED WORKSPACE</span><h1>Better visibility<br />for every <em>unit.</em></h1><p>Connect hospital requesters and blood bank operations in one shared workspace.</p><div className="auth-art-note"><Icon name="shield" size={19} /><span>Clear information. Thoughtful coordination.</span></div></div><div className="auth-art-footer">SMART BLOOD BANK · ACADEMIC PROTOTYPE</div></div>
      <div className="auth-panel register-panel"><div className="auth-form-wrap register-form-wrap">
        <Link className="auth-back" to="/">← Back to home</Link>
        <span className="section-kicker">CREATE YOUR PROFILE</span>
        <h2>Register your workspace</h2>
        <p className="auth-subtitle">Choose an account type and enter your organization details.</p>
        {submitted && <div className="form-success register-success" role="status">Account created successfully. <Link to="/login">Continue to login</Link></div>}
        <form onSubmit={handleSubmit} noValidate>
          <label className="field-label" id="register-role-label">Account type</label>
          <div className="role-picker register-role-picker" role="group" aria-labelledby="register-role-label">
            <button type="button" className={`role-option${role === "requester" ? " selected" : ""}`} aria-pressed={role === "requester"} onClick={() => chooseRole("requester")}><span className="role-icon requester"><Icon name="inbox" size={18} /></span><span><strong>Hospital / Requester</strong><small>Request and track blood products</small></span><i>{role === "requester" ? "●" : "○"}</i></button>
            <button type="button" className={`role-option${role === "admin" ? " selected" : ""}`} aria-pressed={role === "admin"} onClick={() => chooseRole("admin")}><span className="role-icon"><Icon name="grid" size={18} /></span><span><strong>Blood Bank Admin</strong><small>Manage inventory and requests</small></span><i>{role === "admin" ? "●" : "○"}</i></button>
          </div>
          <div className="registration-fields">
            {fields.map((field) => (
              <div className="registration-field" key={field.name}>
                <label className="field-label" htmlFor={`register-${field.name}`}>{field.label}</label>
                <input id={`register-${field.name}`} className="text-input" name={field.name} type={field.type ?? "text"} autoComplete={field.autoComplete} placeholder={field.placeholder} value={values[field.name]} onChange={updateField} aria-invalid={Boolean(errors[field.name])} aria-describedby={errors[field.name] ? `register-${field.name}-error` : undefined} />
                {errors[field.name] && <span className="field-error" id={`register-${field.name}-error`}>{errors[field.name]}</span>}
              </div>
            ))}
            <div className="registration-field">
              <label className="field-label" htmlFor="register-password">Password</label>
              <input id="register-password" className="text-input" name="password" type="password" autoComplete="new-password" minLength={8} placeholder="At least 8 characters" value={values.password} onChange={updateField} aria-invalid={Boolean(errors.password)} aria-describedby={errors.password ? "register-password-error" : "password-hint"} />
              {errors.password ? <span className="field-error" id="register-password-error">{errors.password}</span> : <span className="field-hint" id="password-hint">Use at least 8 characters.</span>}
            </div>
            <div className="registration-field">
              <label className="field-label" htmlFor="register-confirm-password">Confirm password</label>
              <input id="register-confirm-password" className="text-input" name="confirmPassword" type="password" autoComplete="new-password" placeholder="Re-enter your password" value={values.confirmPassword} onChange={updateField} aria-invalid={Boolean(errors.confirmPassword)} aria-describedby={errors.confirmPassword ? "register-confirm-password-error" : undefined} />
              {errors.confirmPassword && <span className="field-error" id="register-confirm-password-error">{errors.confirmPassword}</span>}
            </div>
          </div>
          {errors.form && <span className="field-error" role="alert">{errors.form}</span>}
          <button type="submit" className="button button-primary auth-submit" disabled={submitting}>{submitting ? "Creating account..." : "Create account"} <Icon name="arrow" size={17} /></button>
        </form>
        <p className="auth-legal">Your password is securely hashed before it is stored.</p>
        <p className="auth-register">Already have an account? <Link to="/login">Login</Link></p>
        <footer className="auth-footer">This website manages blood product inventory and requests only. Product issue, compatibility testing, screening, storage, and transfusion decisions require authorized healthcare professionals.</footer>
      </div></div>
    </main>
  );
}
