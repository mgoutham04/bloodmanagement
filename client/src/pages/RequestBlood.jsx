// Requester form and confirmation state for API-backed blood requests.
import { useState } from "react";
import { Link } from "react-router-dom";
import BloodRequestForm from "../components/BloodRequestForm.jsx";
import Icon from "../components/Icons.jsx";
import { createBloodRequest, getRequest } from "../services/requestService.js";

function formatRequiredAt(value) {
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export default function RequestBlood() {
  const [submittedRequest, setSubmittedRequest] = useState(null);
  const [submissionError, setSubmissionError] = useState("");

  async function submitRequest(details) {
    setSubmissionError("");
    try {
      const { request: createdRequest, recipientCount } = await createBloodRequest({
        city: details.city,
        hospitalName: details.requesterName,
        hospitalAddress: details.address,
        doctorOrHospitalReferenceNumber: details.hospitalReferenceNumber,
        additionalNotes: details.notes,
        contactPhone: details.phone,
        patientReferenceId: details.patientReferenceId,
        productType: details.productType,
        bloodGroup: details.group,
        quantityRequested: details.units,
        unitOfMeasure: details.unitOfMeasure,
        priorityLevel: details.emergencyLevel,
        requiredDateTime: new Date(details.requiredAt).toISOString(),
      });
      let request = createdRequest;
      try {
        ({ request } = await getRequest(createdRequest._id));
      } catch (refreshError) {
        setSubmissionError(`Your request was saved, but its latest details could not be refreshed: ${refreshError.message}`);
      }
      setSubmittedRequest({
        ...details,
        requestId: request.requestId,
        status: request.status,
        submittedAt: request.createdAt,
        quantity: request.quantityRequested,
        group: request.bloodGroup,
        priorityLevel: request.priorityLevel,
        requiredAt: request.requiredDateTime,
        recipientCount,
      });
    } catch (error) {
      setSubmissionError(error.message || "Your request could not be submitted. Please try again.");
    }
  }

  return (
    <div className="content-page">
      <div className="page-intro-row"><div><span className="section-kicker">REQUESTER WORKSPACE</span><h2>{submittedRequest ? "Request confirmation" : "Request Blood Product"}</h2><p>{submittedRequest ? "Your request has been recorded for blood bank review." : "Share operational details to find eligible blood banks in your city."}</p></div><div className="verified-tag"><Icon name="shield" size={16} /> Hospital / requester</div></div>
      {submittedRequest ? (
        <section className="panel request-confirmation" aria-labelledby="confirmation-title">
          {submissionError && <p className="request-submission-error" role="alert">{submissionError}</p>}
          <div className="confirmation-heading">
            <span className="confirmation-check"><Icon name="inbox" size={24} /></span>
            <div><span className="section-kicker">REQUEST SUBMITTED</span><h3 id="confirmation-title">{submittedRequest.recipientCount ? "Your request reached city blood banks" : "Your request is recorded"}</h3><p>{submittedRequest.recipientCount ? `${submittedRequest.recipientCount} eligible blood bank${submittedRequest.recipientCount === 1 ? "" : "s"} received the request.` : "No active, verified blood banks were found in this city yet."} Submission does not confirm availability.</p></div>
          </div>
          <div className="confirmation-id-row"><span>REQUEST ID</span><strong>{submittedRequest.requestId}</strong><span className="status-pill pending">{submittedRequest.status}</span></div>
          <div className="confirmation-details">
            <div><span>Hospital / requester</span><strong>{submittedRequest.requesterName}</strong></div>
            <div><span>City</span><strong>{submittedRequest.city}</strong></div>
            <div><span>Patient reference ID</span><strong>{submittedRequest.patientReferenceId || "Not provided"}</strong></div>
            <div><span>Contact phone</span><strong>{submittedRequest.phone}</strong></div>
            <div><span>Blood product type</span><strong>{submittedRequest.productType}</strong></div>
            <div><span>Blood group</span><strong><span className="blood-chip">{submittedRequest.group}</span></strong></div>
            <div><span>Quantity</span><strong>{submittedRequest.quantity} {submittedRequest.unitOfMeasure}</strong></div>
            <div><span>Priority level</span><strong><span className={`status-pill ${submittedRequest.priorityLevel.toLowerCase() === "critical" ? "urgent" : submittedRequest.priorityLevel.toLowerCase() === "urgent" ? "pending" : "neutral"}`}>{submittedRequest.priorityLevel}</span></strong></div>
            <div><span>Required date and time</span><strong>{formatRequiredAt(submittedRequest.requiredAt)}</strong></div>
            <div><span>Hospital address</span><strong>{submittedRequest.address}</strong></div>
            {submittedRequest.hospitalReferenceNumber && <div><span>Doctor or hospital reference number</span><strong>{submittedRequest.hospitalReferenceNumber}</strong></div>}
            {submittedRequest.notes && <div className="confirmation-notes"><span>Additional notes</span><strong>{submittedRequest.notes}</strong></div>}
          </div>
          <div className="request-safety-notice" role="note">The request does not confirm availability, compatibility, or medical suitability. The blood bank and authorized professionals must verify the request.</div>
          <div className="confirmation-next"><Icon name="clock" size={18} /><p><strong>What happens next?</strong>Blood banks may respond with offers. Review them on the Blood Bank Offers page. Selecting an offer does not reserve stock; the blood bank must verify availability before issue.</p></div>
          <div className="confirmation-actions"><Link to="/requester" className="button button-primary">View Request Dashboard</Link><Link to="/blood-bank-offers" className="button button-outline">View Blood Bank Offers</Link><button type="button" className="button button-outline" onClick={() => setSubmittedRequest(null)}>Submit another request</button></div>
          <div className="safety-note"><Icon name="shield" size={18} /><p><strong>Professional verification required.</strong> The system manages inventory and requests only. Product issue, compatibility testing, screening, storage, and transfusion decisions require authorized healthcare professionals.</p></div>
        </section>
      ) : (
        <div className="request-form-layout"><section className="panel request-form-panel"><div className="form-panel-title"><h3>New blood product request</h3><p>Fields marked <i>*</i> are required.</p></div>{submissionError && <p className="request-submission-error" role="alert">{submissionError}</p>}<BloodRequestForm onSubmit={submitRequest} /></section>
          <aside className="request-aside"><div className="panel request-info-card"><span className="info-card-icon"><Icon name="inbox" size={19} /></span><h3>What happens next?</h3><ol><li><i>1</i><span><strong>Hospital raises request</strong><small>Your request is recorded with Pending status.</small></span></li><li><i>2</i><span><strong>Blood bank checks availability</strong><small>The blood bank reviews stock and request details.</small></span></li><li><i>3</i><span><strong>Admin approves or rejects</strong><small>The team updates you after review.</small></span></li></ol></div>
            <div className="safety-note side-safety"><Icon name="shield" size={18} /><p><strong>Professional review required.</strong> Product issue, compatibility testing, screening, storage, and transfusion decisions are handled by authorized healthcare professionals.</p></div>
          </aside>
        </div>
      )}
    </div>
  );
}
