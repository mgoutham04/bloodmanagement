// Requester overview with session-local history and plain-language status timelines.
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import DashboardCard from "../components/DashboardCard.jsx";
import Icon from "../components/Icons.jsx";
import { readRequestHistory } from "../services/requestHistory.js";

function dateOffset(days) {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + days);
  return date.toISOString();
}

function formatDate(value) {
  return new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(new Date(value));
}

function formatDateTime(value) {
  return new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

const initialRequests = [
  {
    requestId: "REQ-1028",
    group: "O+",
    units: 4,
    emergencyLevel: "Critical",
    submittedAt: dateOffset(0),
    status: "Pending",
    adminMessage: "Your request is received. The blood bank team is reviewing availability.",
  },
  {
    requestId: "REQ-1025",
    group: "O−",
    units: 2,
    emergencyLevel: "Urgent",
    submittedAt: dateOffset(-1),
    status: "Approved",
    adminMessage: "Your request has been approved. Please wait for collection instructions.",
  },
  {
    requestId: "REQ-1018",
    group: "A+",
    units: 3,
    approvedUnits: 2,
    emergencyLevel: "Normal",
    submittedAt: dateOffset(-5),
    status: "Partially Approved",
    adminMessage: "2 of 3 requested units have been approved. Contact the blood bank for coordination.",
  },
  {
    requestId: "REQ-1011",
    group: "B+",
    units: 1,
    approvedUnits: 1,
    emergencyLevel: "Urgent",
    submittedAt: dateOffset(-8),
    status: "Ready for Collection",
    adminMessage: "Your approved request is marked ready. Contact the blood bank to coordinate collection.",
  },
  {
    requestId: "REQ-1004",
    group: "AB+",
    units: 1,
    approvedUnits: 1,
    emergencyLevel: "Normal",
    submittedAt: dateOffset(-14),
    status: "Completed",
    adminMessage: "This request is completed.",
  },
  {
    requestId: "REQ-0998",
    group: "B−",
    units: 2,
    emergencyLevel: "Normal",
    submittedAt: dateOffset(-19),
    status: "Rejected",
    adminMessage: "The blood bank could not approve this request. Contact the team for more information.",
  },
];

const timelineSteps = ["Pending", "Approved / Partially Approved", "Ready for Collection", "Completed"];

function getTimelineProgress(status) {
  if (status === "Pending") return 0;
  if (status === "Approved" || status === "Partially Approved") return 1;
  if (status === "Ready for Collection") return 2;
  if (status === "Completed") return 3;
  if (status === "Rejected") return 1;
  return -1;
}

function statusClass(status) {
  return status.toLowerCase().replace(/\s+/g, "-");
}

export default function RequesterDashboard() {
  const [selectedRequest, setSelectedRequest] = useState(null);
  const requests = useMemo(() => {
    const savedRequests = readRequestHistory();
    const allRequests = [...savedRequests, ...initialRequests];
    return allRequests.sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());
  }, []);

  const pendingCount = requests.filter((request) => request.status === "Pending").length;
  const approvedCount = requests.filter((request) => ["Approved", "Partially Approved", "Ready for Collection"].includes(request.status)).length;
  const completedCount = requests.filter((request) => request.status === "Completed").length;
  const timelineProgress = selectedRequest ? getTimelineProgress(selectedRequest.status) : -1;

  return (
    <div className="dashboard-page">
      <div className="welcome-row">
        <div>
          <div className="date-line">REQUESTER WORKSPACE <span>·</span> REQUEST TRACKING</div>
          <h2>Your request dashboard <span className="wave">✦</span></h2>
          <p>See updates from the blood bank and follow each request in plain language.</p>
        </div>
        <Link to="/request-blood" className="button button-primary"><Icon name="plus" size={17} /> Raise New Request</Link>
      </div>

      <div className="metrics-grid requester-metrics">
        <DashboardCard label="Total requests raised" value={String(requests.length).padStart(2, "0")} note="In this browser session demo" icon="inbox" tone="blue" />
        <DashboardCard label="Pending requests" value={String(pendingCount).padStart(2, "0")} note="Waiting for blood bank review" icon="clock" tone="amber" />
        <DashboardCard label="Approved requests" value={String(approvedCount).padStart(2, "0")} note="Includes partial approvals and ready requests" icon="shield" tone="green" />
        <DashboardCard label="Completed requests" value={String(completedCount).padStart(2, "0")} note="Marked completed by the blood bank" icon="chart" tone="purple" />
      </div>

      <section className="panel inventory-table-panel requester-list-panel requester-history-panel">
        <div className="table-toolbar">
          <div><h3>Request history <span className="count-bubble">{requests.length}</span></h3><p>Messages and statuses shown here are operational updates from the demo.</p></div>
          <Link to="/request-blood" className="panel-link">Raise New Request <Icon name="arrow" size={15} /></Link>
        </div>
        <div className="table-scroll">
          <table className="data-table requester-history-table">
            <thead><tr><th>REQUEST ID</th><th>BLOOD GROUP</th><th>UNITS REQUESTED</th><th>EMERGENCY LEVEL</th><th>REQUEST DATE</th><th>STATUS</th><th>ADMIN MESSAGE</th><th>ACTION</th></tr></thead>
            <tbody>{requests.map((request) => (
              <tr key={request.requestId}>
                <td className="mono-text">{request.requestId}</td>
                <td><span className="blood-chip large">{request.group}</span></td>
                <td>{request.units} {request.units === 1 ? "unit" : "units"}</td>
                <td><span className={`status-pill ${request.emergencyLevel === "Critical" ? "critical" : request.emergencyLevel === "Urgent" ? "pending" : "neutral"}`}>{request.emergencyLevel}</span></td>
                <td>{formatDate(request.submittedAt)}</td>
                <td><span className={`status-pill ${statusClass(request.status)}`}>{request.status}</span></td>
                <td className="requester-admin-message">{request.adminMessage || "No message has been added yet."}</td>
                <td><button type="button" className="request-open-button" onClick={() => setSelectedRequest(request)}>View Request Details</button></td>
              </tr>
            ))}
            {requests.length === 0 && <tr><td className="empty-row" colSpan="8">You have not raised any requests yet. Use “Raise New Request” to get started.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="table-foot"><span>Showing {requests.length} requests</span><span>Demo request history is stored in this browser tab only</span></div>
      </section>

      <div className="requester-help"><span className="help-icon"><Icon name="shield" size={18} /></span><div><strong>Need help with a request?</strong><p>Contact your blood bank through your organization’s established communication channel.</p></div><Icon name="arrow" size={17} /></div>
      <div className="safety-note"><Icon name="shield" size={18} /><p><strong>Important:</strong> Request statuses are coordination updates only and do not guarantee blood availability. Blood compatibility, screening, and issue must be verified by authorized healthcare professionals.</p></div>

      {selectedRequest && <div className="modal-backdrop requester-detail-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedRequest(null); }}>
        <section className="modal-card requester-detail-modal" role="dialog" aria-modal="true" aria-labelledby="requester-detail-title">
          <button type="button" className="modal-close" aria-label="Close request details" onClick={() => setSelectedRequest(null)}>×</button>
          <span className="section-kicker">REQUEST DETAILS · {selectedRequest.requestId}</span>
          <div className="requester-detail-title-row">
            <div><h3 id="requester-detail-title">Request {selectedRequest.requestId}</h3><p>Submitted {formatDateTime(selectedRequest.submittedAt)}</p></div>
            <span className={`status-pill ${statusClass(selectedRequest.status)}`}>{selectedRequest.status}</span>
          </div>
          <div className="requester-detail-summary">
            <div><span>Blood group</span><strong><span className="blood-chip large">{selectedRequest.group}</span></strong></div>
            <div><span>Units requested</span><strong>{selectedRequest.units} {selectedRequest.units === 1 ? "unit" : "units"}</strong></div>
            <div><span>Emergency level</span><strong>{selectedRequest.emergencyLevel}</strong></div>
            {selectedRequest.approvedUnits > 0 && <div><span>Units approved</span><strong>{selectedRequest.approvedUnits} {selectedRequest.approvedUnits === 1 ? "unit" : "units"}</strong></div>}
            {selectedRequest.requiredAt && <div><span>Required date and time</span><strong>{formatDateTime(selectedRequest.requiredAt)}</strong></div>}
            {selectedRequest.patientReferenceId && <div><span>Your reference ID</span><strong>{selectedRequest.patientReferenceId}</strong></div>}
          </div>

          <div className="requester-timeline">
            <div className="requester-timeline-heading"><div><h4>Status timeline</h4><p>Follow the request from review through collection.</p></div><span className={`status-pill ${statusClass(selectedRequest.status)}`}>{selectedRequest.status}</span></div>
            <ol className="timeline-steps">
              {timelineSteps.map((step, index) => {
                const isComplete = index < timelineProgress || selectedRequest.status === "Completed";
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
          <div className="safety-note requester-detail-safety"><Icon name="shield" size={18} /><p><strong>Availability is not guaranteed.</strong> Status updates do not confirm compatibility. Blood compatibility, screening, and issue must be verified by authorized healthcare professionals.</p></div>
        </section>
      </div>}
    </div>
  );
}
