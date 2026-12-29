import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext.jsx";
import {
  getMyBloodBankProfile,
  updateMyBloodBankProfile,
} from "../services/bloodBankService.js";

const emptyProfile = {
  name: "",
  city: "",
  state: "",
  pincode: "",
  address: "",
  phone: "",
};

function profileFields(profile) {
  return {
    name: profile.name ?? "",
    city: profile.city ?? "",
    state: profile.state ?? "",
    pincode: profile.pincode ?? "",
    address: profile.address ?? "",
    phone: profile.phone ?? "",
  };
}

export default function BloodBankProfile() {
  const { user } = useAuth();
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState(emptyProfile);
  const [assignedRequestCount, setAssignedRequestCount] = useState(0);
  const [pendingRequestCount, setPendingRequestCount] = useState(0);
  const [isProfileComplete, setIsProfileComplete] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    getMyBloodBankProfile(controller.signal)
      .then((result) => {
        setProfile(result.profile);
        setForm(profileFields(result.profile));
        setAssignedRequestCount(result.assignedRequestCount);
        setPendingRequestCount(result.pendingRequestCount);
        setIsProfileComplete(result.isProfileComplete);
      })
      .catch((requestError) => {
        if (requestError.name !== "AbortError") setError(requestError.message || "Could not load the blood bank profile.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  function updateField(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  }

  function showResult(result) {
    setProfile(result.profile);
    setForm(profileFields(result.profile));
    setAssignedRequestCount(result.assignedRequestCount);
    setPendingRequestCount(result.pendingRequestCount);
    setIsProfileComplete(result.isProfileComplete);
    setMessage(result.message || "Blood bank profile updated.");
  }

  async function saveProfile(event) {
    event.preventDefault();
    setError("");
    setMessage("");
    setSaving(true);
    try {
      showResult(await updateMyBloodBankProfile(form));
    } catch (requestError) {
      setError(requestError.message || "Could not save the blood bank profile.");
    } finally {
      setSaving(false);
    }
  }

  const profileStatus = !isProfileComplete
    ? "Complete your blood bank profile before receiving city requests."
    : profile?.isActive && profile?.isVerified
      ? "Automatically verified - eligible to receive city requests."
      : "Save the complete profile to activate and verify this bank.";

  return (
    <div className="content-page blood-bank-profile-page">
      <div className="page-intro-row">
        <div>
          <span className="section-kicker">ADMIN WORKSPACE</span>
          <h2>My Blood Bank Profile</h2>
          <p>Maintain the profile used to match your bank with requests in its city.</p>
        </div>
      </div>

      {error && <div className="incoming-error" role="alert">{error}</div>}
      {message && <div className="form-success" role="status">{message}</div>}

      <div className="blood-bank-profile-grid">
        <section className="panel blood-bank-profile-panel">
          <div className="form-panel-title">
            <h3>Blood bank details</h3>
            <p>Complete every field to activate city request matching.</p>
          </div>
          {loading ? (
            <p className="profile-loading" role="status">Loading blood bank profile…</p>
          ) : (
            <form className="blood-bank-profile-form" onSubmit={saveProfile}>
              <div className="form-fields">
                <label>
                  <span>Blood bank name <i>*</i></span>
                  <input name="name" value={form.name} onChange={updateField} maxLength="160" required />
                </label>
                <label>
                  <span>City <i>*</i></span>
                  <input name="city" value={form.city} onChange={updateField} maxLength="100" required />
                </label>
                <label>
                  <span>State <i>*</i></span>
                  <input name="state" value={form.state} onChange={updateField} maxLength="100" required />
                </label>
                <label>
                  <span>Pincode <i>*</i></span>
                  <input name="pincode" value={form.pincode} onChange={updateField} maxLength="20" required />
                </label>
                <label className="form-full">
                  <span>Address <i>*</i></span>
                  <textarea name="address" value={form.address} onChange={updateField} maxLength="300" rows="3" required />
                </label>
                <label className="form-full">
                  <span>Phone number <i>*</i></span>
                  <input type="tel" name="phone" value={form.phone} onChange={updateField} maxLength="30" required />
                </label>
              </div>
              <div className="profile-status" role="status">
                <strong>Profile status</strong>
                <span>{profileStatus}</span>
              </div>
              <div className="profile-actions">
                <button className="button button-primary" type="submit" disabled={saving}>
                  {saving ? "Saving…" : "Save profile"}
                </button>
              </div>
              <p className="demo-verification-note">
                Automatic verification enables request matching in this application; it does not represent official blood-bank accreditation.
              </p>
            </form>
          )}
        </section>

        <aside className="panel blood-bank-profile-summary">
          <h3>Request matching</h3>
          <p>Your profile city is normalized before it is matched with active, verified requesters’ city submissions.</p>
          <div className="profile-summary-row"><span>Assigned requests</span><strong>{loading ? "—" : assignedRequestCount}</strong></div>
          {!loading && pendingRequestCount === 0 && profile?.isActive && profile?.isVerified && (
            <p className="profile-empty-message">No pending requests exist in your city.</p>
          )}
        </aside>
      </div>

      {import.meta.env.DEV && !loading && (
        <section className="panel blood-bank-debug-panel" aria-label="Development blood bank diagnostics">
          <h3>Development diagnostics</h3>
          <dl>
            <div><dt>Current Admin user ID</dt><dd>{user?.id || "Not available"}</dd></div>
            <div><dt>Linked BloodBank ID</dt><dd>{profile?._id || "Not linked"}</dd></div>
            <div><dt>BloodBank city</dt><dd>{profile?.city || "Not set"}</dd></div>
            <div><dt>isActive</dt><dd>{String(Boolean(profile?.isActive))}</dd></div>
            <div><dt>isVerified</dt><dd>{String(Boolean(profile?.isVerified))}</dd></div>
            <div><dt>Assigned requests</dt><dd>{assignedRequestCount}</dd></div>
          </dl>
        </section>
      )}
    </div>
  );
}
