// Requester form and local confirmation state for blood request submission.
import { useState } from "react";
import BloodRequestForm from "../components/BloodRequestForm.jsx";
import Icon from "../components/Icons.jsx";
import { addRequestToHistory } from "../services/requestHistory.js";

function createRequestId() {
  const suffix = Date.now().toString(36).toUpperCase().slice(-6);
  return `REQ-${suffix}`;
}

function formatRequiredAt(value) {
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export default function RequestBlood() {
  const [submittedRequest, setSubmittedRequest] = useState(null);
  const [submissionError, setSubmissionError] = useState("");

  function submitRequest(details) {
    const request = {
      ...details,
      requestId: createRequestId(),
      status: "Pending",
      submittedAt: new Date().toISOString(),
      adminMessage: "Your request is received. The blood bank team is reviewing it.",
    };
    try {
      addRequestToHistory(request);
      setSubmissionError("");
      setSubmittedRequest(request);
    } catch (error) {
      console.error("Could not save the demo request.", error);
      setSubmissionError("Your request could not be saved in this browser session. Please try again.");
    }
  }

  return (
    <div className="content-page">
      <div className="page-intro-row"><div><span className="section-kicker">REQUESTER WORKSPACE</span><h2>{submittedRequest ? "Request confirmation" : "Request blood"}</h2><p>{submittedRequest ? "Your request has been recorded for blood bank review." : "Share operational details with your connected blood bank."}</p></div><div className="verified-tag"><Icon name="shield" size={16} /> Hospital / requester</div></div>
      {submittedRequest ? (
        <section className="panel request-confirmation" aria-labelledby="confirmation-title">
          <div className="confirmation-heading">
            <span className="confirmation-check"><Icon name="inbox" size={24} /></span>
            <div><span className="section-kicker">REQUEST SUBMITTED</span><h3 id="confirmation-title">Your request is pending review</h3><p>The blood bank will verify availability and approve or reject your request. Submission does not confirm that units are available.</p></div>
          </div>
          <div className="confirmation-id-row"><span>REQUEST ID</span><strong>{submittedRequest.requestId}</strong><span className="status-pill pending">{submittedRequest.status}</span></div>
          <div className="confirmation-details">
            <div><span>Hospital / requester</span><strong>{submittedRequest.requesterName}</strong></div>
            <div><span>Patient reference ID</span><strong>{submittedRequest.patientReferenceId || "Not provided"}</strong></div>
            <div><span>Contact phone</span><strong>{submittedRequest.phone}</strong></div>
            <div><span>Blood group</span><strong><span className="blood-chip">{submittedRequest.group}</span></strong></div>
            <div><span>Units requested</span><strong>{submittedRequest.units} units</strong></div>
            <div><span>Emergency level</span><strong><span className={`status-pill ${submittedRequest.emergencyLevel.toLowerCase() === "critical" ? "urgent" : submittedRequest.emergencyLevel.toLowerCase() === "urgent" ? "pending" : "neutral"}`}>{submittedRequest.emergencyLevel}</span></strong></div>
            <div><span>Required date and time</span><strong>{formatRequiredAt(submittedRequest.requiredAt)}</strong></div>
            <div><span>Hospital address</span><strong>{submittedRequest.address}</strong></div>
            {submittedRequest.notes && <div className="confirmation-notes"><span>Additional notes</span><strong>{submittedRequest.notes}</strong></div>}
          </div>
          <div className="confirmation-next"><Icon name="clock" size={18} /><p><strong>What happens next?</strong>The blood bank team will review your request, verify stock availability, and update its status. Wait for confirmation from the blood bank before making plans based on availability.</p></div>
          <div className="confirmation-actions"><button type="button" className="button button-outline" onClick={() => setSubmittedRequest(null)}>Submit another request</button></div>
          <div className="safety-note"><Icon name="shield" size={18} /><p><strong>Professional verification required.</strong> This request does not determine blood compatibility. Compatibility, screening, and issue must be verified by authorized healthcare professionals.</p></div>
        </section>
      ) : (
        <div className="request-form-layout"><section className="panel request-form-panel"><div className="form-panel-title"><h3>New blood request</h3><p>Fields marked <i>*</i> are required.</p></div>{submissionError && <p className="request-submission-error" role="alert">{submissionError}</p>}<BloodRequestForm onSubmit={submitRequest} /></section>
          <aside className="request-aside"><div className="panel request-info-card"><span className="info-card-icon"><Icon name="inbox" size={19} /></span><h3>What happens next?</h3><ol><li><i>1</i><span><strong>Hospital raises request</strong><small>Your request is recorded with Pending status.</small></span></li><li><i>2</i><span><strong>Blood bank checks availability</strong><small>The blood bank reviews stock and request details.</small></span></li><li><i>3</i><span><strong>Admin approves or rejects</strong><small>The team updates you after review.</small></span></li></ol></div>
            <div className="safety-note side-safety"><Icon name="shield" size={18} /><p><strong>No availability or compatibility guarantee.</strong> Blood compatibility testing and transfusion are handled by authorized healthcare professionals.</p></div>
          </aside>
        </div>
      )}
    </div>
  );
}
