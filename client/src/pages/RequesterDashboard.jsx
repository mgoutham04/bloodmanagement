// Requester overview with API-backed history and plain-language status timelines.
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import DashboardCard from "../components/DashboardCard.jsx";
import Icon from "../components/Icons.jsx";
import { cancelMyRequest, getMyRequests } from "../services/requestService.js";

function formatDate(value) {
  return new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(new Date(value));
}

function formatDateTime(value) {
  return new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

const timelineSteps = ["Pending", "Approved / Partially Approved", "Ready for Collection"];

function getTimelineProgress(status) {
  if (status === "Pending") return 0;
  if (status === "Approved" || status === "Partially Approved") return 1;
  if (status === "Ready for Collection") return 2;
  if (status === "Rejected") return 1;
  return -1;
}

function statusClass(status) {
  return status.toLowerCase().replace(/\s+/g, "-");
}

function formatRequest(request) {
  return {
    ...request,
    group: request.bloodGroup,
    units: request.quantityRequested,
    emergencyLevel: request.priorityLevel,
    submittedAt: request.createdAt,
    requiredAt: request.requiredDateTime,
    adminMessage: request.adminRemarks || request.recipients
      .map((recipient) => recipient.adminRemarks)
      .find((message) => message),
  };
}

export default function RequesterDashboard() {
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [requestToCancel, setRequestToCancel] = useState(null);
  const [requests, setRequests] = useState([]);
  const [requestFilter, setRequestFilter] = useState("active");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [cancellationError, setCancellationError] = useState("");
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    getMyRequests(controller.signal)
      .then(({ requests: savedRequests }) => {
        setRequests(savedRequests.map(formatRequest));
      })
      .catch((requestError) => {
        if (requestError.name !== "AbortError") setError(requestError.message || "Request history could not be loaded.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  const pendingCount = requests.filter((request) => request.status === "Pending").length;
  const approvedCount = requests.filter((request) => ["Approved", "Partially Approved", "Ready for Collection"].includes(request.status)).length;
  const readyCount = requests.filter((request) => request.status === "Ready for Collection").length;
  const timelineProgress = selectedRequest ? getTimelineProgress(selectedRequest.status) : -1;
  const visibleRequests = useMemo(() => requests.filter((request) => {
    if (requestFilter === "active") return !["Cancelled", "Completed", "Rejected"].includes(request.status);
    if (requestFilter === "pending") return request.status === "Pending";
    if (requestFilter === "approved") {
      return ["Approved", "Partially Approved", "Reserved", "Ready for Collection"].includes(request.status);
    }
    if (requestFilter === "cancelled") return request.status === "Cancelled";
    return true;
  }), [requestFilter, requests]);

  async function confirmCancelRequest() {
    if (!requestToCancel || cancelling) return;
    setCancellationError("");
    setCancelling(true);
    try {
      const { request: cancelledRequest } = await cancelMyRequest(requestToCancel._id);
      setRequests((current) => current.map((request) => (
        request._id === cancelledRequest._id ? formatRequest(cancelledRequest) : request
      )));
      setRequestToCancel(null);
      setSuccessMessage("Request cancelled successfully.");
      try {
        const { requests: savedRequests } = await getMyRequests();
        setRequests(savedRequests.map(formatRequest));
      } catch (refreshError) {
        setError(`Request cancelled successfully, but history could not be refreshed: ${refreshError.message}`);
      }
    } catch (cancelError) {
      setCancellationError(cancelError.message || "Request could not be cancelled.");
    } finally {
      setCancelling(false);
    }
  }

  return (
    <div className="dashboard-page">
      <div className="welcome-row">
        <div>
          <div className="date-line">REQUESTER WORKSPACE <span>·</span> REQUEST TRACKING</div>
          <h2>Your request dashboard <span className="wave">✦</span></h2>
          <p>See updates from the blood bank and follow each request in plain language.</p>
        </div>
        <div className="requester-welcome-actions">
          <Link to="/blood-bank-offers" className="button button-outline">View Blood Bank Offers</Link>
          <Link to="/request-blood" className="button button-primary"><Icon name="plus" size={17} /> Request Blood Product</Link>
        </div>
      </div>

      {error && <p className="report-date-error" role="alert">{error}</p>}
      {successMessage && <p className="request-cancellation-success" role="status">{successMessage}</p>}
      <div className="metrics-grid requester-metrics">
        <DashboardCard label="Total requests raised" value={String(requests.length).padStart(2, "0")} note="Saved requests" icon="inbox" tone="blue" />
        <DashboardCard label="Pending requests" value={String(pendingCount).padStart(2, "0")} note="Waiting for blood bank review" icon="clock" tone="amber" />
        <DashboardCard label="Approved requests" value={String(approvedCount).padStart(2, "0")} note="Includes partial approvals and ready requests" icon="shield" tone="green" />
        <DashboardCard label="Ready for collection" value={String(readyCount).padStart(2, "0")} note="Request coordination status only" icon="chart" tone="purple" />
      </div>

      <section className="panel inventory-table-panel requester-list-panel requester-history-panel">
        <div className="table-toolbar">
          <div><h3>Request history <span className="count-bubble">{requests.length}</span></h3><p>Messages and statuses from your connected blood banks.</p></div>
          <div className="requester-history-toolbar-actions">
            <label className="request-history-filter-label" htmlFor="request-history-filter">Filter requests</label>
            <select
              id="request-history-filter"
              className="request-history-filter"
              value={requestFilter}
              onChange={(event) => setRequestFilter(event.target.value)}
            >
              <option value="active">Active requests</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="cancelled">Cancelled</option>
              <option value="all">All requests</option>
            </select>
            <Link to="/request-blood" className="panel-link">Request Blood Product <Icon name="arrow" size={15} /></Link>
          </div>
        </div>
        <div className="table-scroll">
          <table className="data-table requester-history-table">
            <thead><tr><th>REQUEST ID</th><th>PRODUCT TYPE</th><th>BLOOD GROUP</th><th>QUANTITY REQUESTED</th><th>PRIORITY LEVEL</th><th>REQUIRED BY</th><th>STATUS</th><th>ADMIN REMARKS</th><th>ACTIONS</th></tr></thead>
            <tbody>{visibleRequests.map((request) => {
              const priorityLevel = request.priorityLevel ?? request.emergencyLevel;
              return (
                <tr key={request.requestId}>
                  <td className="mono-text">{request.requestId}</td>
                  <td>{request.productType || "Not recorded"}</td>
                  <td><span className="blood-chip large">{request.group}</span></td>
                  <td>{request.quantity ?? request.units} {request.unitOfMeasure || "product units"}</td>
                  <td><span className={`status-pill ${priorityLevel === "Critical" ? "critical" : priorityLevel === "Urgent" ? "pending" : "neutral"}`}>{priorityLevel}</span></td>
                  <td>{request.requiredAt ? formatDateTime(request.requiredAt) : "Not recorded"}</td>
                  <td><span className={`status-pill ${statusClass(request.status)}`}>{request.status}</span></td>
                  <td className="requester-admin-message">{request.adminMessage || "No message has been added yet."}</td>
                  <td><div className="requester-history-actions">
                    <button type="button" className="request-open-button" onClick={() => setSelectedRequest(request)}>View Request Details</button>
                    {request.status === "Pending" && <button
                      type="button"
                      className="request-cancel-button"
                      onClick={() => {
                        setCancellationError("");
                        setSuccessMessage("");
                        setError("");
                        setRequestToCancel(request);
                      }}
                    >Cancel request</button>}
                  </div></td>
                </tr>
              );
            })}
            {loading && <tr><td className="empty-row" colSpan="9">Loading your saved requests…</td></tr>}
            {!loading && requests.length === 0 && <tr><td className="empty-row" colSpan="9">You have not raised any requests yet. Use “Request Blood Product” to get started.</td></tr>}
            {!loading && requests.length > 0 && visibleRequests.length === 0 && <tr><td className="empty-row" colSpan="9">No requests match this filter.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="table-foot"><span>{loading ? "Loading request history" : `Showing ${visibleRequests.length} of ${requests.length} requests`}</span><span>Request history is saved to your account</span></div>
      </section>

      <div className="requester-help"><span className="help-icon"><Icon name="shield" size={18} /></span><div><strong>Need help with a request?</strong><p>Contact your blood bank through your organization’s established communication channel.</p></div><Icon name="arrow" size={17} /></div>
      <div className="safety-note"><Icon name="shield" size={18} /><p><strong>Professional verification required.</strong> Request statuses are coordination updates only and do not guarantee availability. Product issue, compatibility testing, screening, storage, and transfusion decisions require authorized healthcare professionals.</p></div>

      {selectedRequest && <div className="modal-backdrop requester-detail-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedRequest(null); }}>
        <section className="modal-card requester-detail-modal" role="dialog" aria-modal="true" aria-labelledby="requester-detail-title">
          <button type="button" className="modal-close" aria-label="Close request details" onClick={() => setSelectedRequest(null)}>×</button>
          <span className="section-kicker">REQUEST DETAILS · {selectedRequest.requestId}</span>
          <div className="requester-detail-title-row">
            <div><h3 id="requester-detail-title">Request {selectedRequest.requestId}</h3><p>Submitted {formatDateTime(selectedRequest.submittedAt)}</p></div>
            <span className={`status-pill ${statusClass(selectedRequest.status)}`}>{selectedRequest.status}</span>
          </div>
          <div className="requester-detail-summary">
            <div><span>Blood product type</span><strong>{selectedRequest.productType || "Not recorded"}</strong></div>
            <div><span>Blood group</span><strong><span className="blood-chip large">{selectedRequest.group}</span></strong></div>
            <div><span>Quantity</span><strong>{selectedRequest.quantity ?? selectedRequest.units} {selectedRequest.unitOfMeasure || "product units"}</strong></div>
            <div><span>Priority level</span><strong>{selectedRequest.priorityLevel ?? selectedRequest.emergencyLevel}</strong></div>
            {selectedRequest.approvedUnits > 0 && <div><span>Units approved</span><strong>{selectedRequest.approvedUnits} {selectedRequest.approvedUnits === 1 ? "unit" : "units"}</strong></div>}
            {selectedRequest.requiredAt && <div><span>Required date and time</span><strong>{formatDateTime(selectedRequest.requiredAt)}</strong></div>}
            {selectedRequest.patientReferenceId && <div><span>Your reference ID</span><strong>{selectedRequest.patientReferenceId}</strong></div>}
            {selectedRequest.hospitalReferenceNumber && <div><span>Doctor or hospital reference number</span><strong>{selectedRequest.hospitalReferenceNumber}</strong></div>}
          </div>

          <div className="requester-timeline">
            <div className="requester-timeline-heading"><div><h4>Status timeline</h4><p>Follow the request from review through collection.</p></div><span className={`status-pill ${statusClass(selectedRequest.status)}`}>{selectedRequest.status}</span></div>
            <ol className="timeline-steps">
              {timelineSteps.map((step, index) => {
                const isComplete = index < timelineProgress;
                const isCurrent = index === timelineProgress;
                let displayLabel = step;
                if (step === "Approved / Partially Approved" && (selectedRequest.status === "Approved" || selectedRequest.status === "Partially Approved")) {
                  displayLabel = selectedRequest.status;
                }
                if (step === "Approved / Partially Approved" && selectedRequest.status === "Rejected") displayLabel = "Rejected";
                return <li key={step} className={`${isComplete ? "complete" : ""} ${isCurrent ? "current" : ""}`}>
                  <span className="timeline-marker">{isComplete ? "✓" : index + 1}</span>
                  <span className="timeline-step-label">{displayLabel}</span>
                </li>;
              })}
            </ol>
            {selectedRequest.status === "Rejected" && <div className="rejected-timeline-note"><span className="status-pill rejected">Rejected</span><p>This request was not approved. Contact the blood bank for details or coordination.</p></div>}
          </div>

          <div className="requester-admin-note"><span className="requester-note-icon"><Icon name="inbox" size={17} /></span><div><strong>Message from the blood bank</strong><p>{selectedRequest.adminMessage || "No message has been added yet."}</p></div></div>
          <div className="safety-note requester-detail-safety"><Icon name="shield" size={18} /><p><strong>Professional verification required.</strong> This system manages inventory and requests only. Product issue, compatibility testing, screening, storage, and transfusion decisions require authorized healthcare professionals.</p></div>
        </section>
      </div>}

      {requestToCancel && <div className="modal-backdrop cancellation-modal-backdrop">
        <section className="modal-card cancellation-confirmation-modal" role="dialog" aria-modal="true" aria-labelledby="cancel-request-title">
          <span className="delete-warning-icon"><Icon name="inbox" size={19} /></span>
          <h3 id="cancel-request-title">Cancel pending request?</h3>
          <p>This request will be removed from active blood-bank queues. This action cannot be undone.</p>
          {cancellationError && <p className="request-cancellation-error" role="alert">{cancellationError}</p>}
          <div className="unit-form-buttons">
            <button type="button" className="button button-outline" disabled={cancelling} onClick={() => setRequestToCancel(null)}>Keep request</button>
            <button type="button" className="button button-danger" disabled={cancelling} onClick={confirmCancelRequest}>
              {cancelling ? "Cancelling…" : "Cancel request"}
            </button>
          </div>
        </section>
      </div>}
    </div>
  );
}
