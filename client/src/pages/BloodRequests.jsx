// Admin request queue with FEFO review and explicitly confirmed demo issue.
import { useMemo, useState } from "react";
import Icon from "../components/Icons.jsx";

function dateOffset(days) {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + days);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatDateTime(value) {
  return new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function formatDate(value) {
  return new Intl.DateTimeFormat("en", { month: "short", day: "2-digit", year: "numeric" }).format(new Date(`${value}T00:00:00`));
}

function daysUntil(value) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.ceil((new Date(`${value}T00:00:00`).getTime() - today.getTime()) / 86400000);
}

function statusClass(status) {
  return status.toLowerCase().replace(/\s+/g, "-");
}

const initialStock = [
  { unitId: "BBU-24041", group: "O+", quantity: 3, expiryDate: dateOffset(2), collectionDate: dateOffset(-26), storage: "Cold room A · Shelf 02" },
  { unitId: "BBU-24018", group: "O+", quantity: 5, expiryDate: dateOffset(13), collectionDate: dateOffset(-15), storage: "Cold room A · Shelf 04" },
  { unitId: "BBU-24022", group: "A+", quantity: 8, expiryDate: dateOffset(18), collectionDate: dateOffset(-10), storage: "Cold room B · Shelf 01" },
  { unitId: "BBU-24031", group: "B+", quantity: 6, expiryDate: dateOffset(22), collectionDate: dateOffset(-6), storage: "Cold room B · Shelf 03" },
  { unitId: "BBU-24034", group: "AB+", quantity: 4, expiryDate: dateOffset(25), collectionDate: dateOffset(-3), storage: "Cold room C · Shelf 02" },
  { unitId: "BBU-24043", group: "A−", quantity: 7, expiryDate: dateOffset(10), collectionDate: dateOffset(-18), storage: "Cold room C · Shelf 04" },
];

const initialRequests = [
  {
    id: "REQ-1028",
    requester: "City General Hospital",
    contactName: "Elena Morris",
    phone: "+1 (555) 010-2048",
    referenceId: "CGH-REF-4821",
    address: "12 Health Way, Boston",
    group: "O+",
    units: 4,
    approvedUnits: 0,
    emergency: "Critical",
    requestedAt: new Date(Date.now() - 12 * 60000).toISOString(),
    requiredAt: dateOffset(0) + "T14:00",
    notes: "Please coordinate with the receiving desk.",
    status: "Pending",
  },
  {
    id: "REQ-1027",
    requester: "Northside Medical",
    contactName: "James Rivera",
    phone: "+1 (555) 010-1372",
    referenceId: "NSM-REF-1159",
    address: "88 North Avenue, Boston",
    group: "A+",
    units: 2,
    approvedUnits: 2,
    emergency: "Urgent",
    requestedAt: new Date(Date.now() - 38 * 60000).toISOString(),
    requiredAt: dateOffset(1) + "T09:00",
    notes: "",
    status: "Approved",
  },
  {
    id: "REQ-1026",
    requester: "St. Mary's Healthcare",
    contactName: "Priya Patel",
    phone: "+1 (555) 010-4418",
    referenceId: "SMH-REF-6230",
    address: "240 West Street, Boston",
    group: "B+",
    units: 3,
    approvedUnits: 0,
    emergency: "Normal",
    requestedAt: new Date(Date.now() - 61 * 60000).toISOString(),
    requiredAt: dateOffset(2) + "T11:30",
    notes: "Daytime collection preferred.",
    status: "Pending",
  },
  {
    id: "REQ-1025",
    requester: "West Park Hospital",
    contactName: "Alex Morgan",
    phone: "+1 (555) 010-8850",
    referenceId: "WPH-REF-0921",
    address: "5 Park Road, Boston",
    group: "O+",
    units: 2,
    approvedUnits: 2,
    requestedAt: new Date(Date.now() - 3 * 3600000).toISOString(),
    requiredAt: dateOffset(0) + "T12:00",
    notes: "",
    emergency: "Urgent",
    status: "Ready for Collection",
  },
  {
    id: "REQ-1024",
    requester: "Riverside Health",
    contactName: "Taylor Kim",
    phone: "+1 (555) 010-6721",
    referenceId: "RH-REF-3098",
    address: "72 Riverside Drive, Boston",
    group: "AB+",
    units: 1,
    approvedUnits: 1,
    requestedAt: new Date(Date.now() - 7 * 3600000).toISOString(),
    requiredAt: dateOffset(1) + "T10:00",
    notes: "",
    emergency: "Normal",
    status: "Completed",
    issueConfirmed: true,
  },
];

const statusOptions = [
  "All statuses",
  "Pending",
  "Approved",
  "Partially Approved",
  "Ready for Collection",
  "Rejected",
  "Completed",
];

export default function BloodRequests() {
  const [requests, setRequests] = useState(initialRequests);
  const [stock, setStock] = useState(initialStock);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All statuses");
  const [selectedRequestId, setSelectedRequestId] = useState(null);
  const [partialUnits, setPartialUnits] = useState("");
  const [issueDialogOpen, setIssueDialogOpen] = useState(false);
  const [notice, setNotice] = useState("");

  const filteredRequests = useMemo(() => requests.filter((request) => {
    const searchText = `${request.id} ${request.requester} ${request.group}`.toLowerCase();
    return (statusFilter === "All statuses" || request.status === statusFilter)
      && searchText.includes(search.trim().toLowerCase());
  }), [requests, search, statusFilter]);
  const selectedRequest = requests.find((request) => request.id === selectedRequestId) ?? null;

  const selectedStock = useMemo(() => {
    if (!selectedRequest) return [];
    return stock
      .filter((unit) => unit.group === selectedRequest.group && unit.quantity > 0 && daysUntil(unit.expiryDate) >= 0)
      .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
  }, [selectedRequest, stock]);
  const availableUnits = selectedStock.reduce((total, unit) => total + unit.quantity, 0);
  const approvedUnits = selectedRequest?.approvedUnits ?? 0;
  const requestedUnits = selectedRequest?.units ?? 0;

  function updateRequest(requestId, updates) {
    setRequests((current) => current.map((request) => request.id === requestId
      ? { ...request, ...updates }
      : request));
  }

  function openRequest(request) {
    setSelectedRequestId(request.id);
    setPartialUnits(String(Math.max(1, Math.min(request.units - 1, availableForGroup(request.group)))));
    setIssueDialogOpen(false);
    setNotice("");
  }

  function availableForGroup(group) {
    return stock
      .filter((unit) => unit.group === group && unit.quantity > 0 && daysUntil(unit.expiryDate) >= 0)
      .reduce((total, unit) => total + unit.quantity, 0);
  }

  function approveRequest() {
    if (!selectedRequest || availableUnits < requestedUnits) return;
    updateRequest(selectedRequest.id, { status: "Approved", approvedUnits: requestedUnits });
    setNotice("Request approved. Inventory has not been reduced; confirm issue after collection.");
  }

  function partiallyApproveRequest() {
    const quantity = Number(partialUnits);
    if (!selectedRequest || !Number.isInteger(quantity) || quantity <= 0 || quantity >= requestedUnits || quantity > availableUnits) return;
    updateRequest(selectedRequest.id, { status: "Partially Approved", approvedUnits: quantity });
    setNotice("Partial approval recorded. Inventory has not been reduced.");
  }

  function rejectRequest() {
    if (!selectedRequest) return;
    updateRequest(selectedRequest.id, { status: "Rejected", approvedUnits: 0 });
    setNotice("Request rejected. Inventory was not changed.");
  }

  function markReady() {
    if (!selectedRequest || !["Approved", "Partially Approved"].includes(selectedRequest.status)) return;
    updateRequest(selectedRequest.id, { status: "Ready for Collection" });
    setNotice("Request marked ready for collection. Inventory has not been reduced.");
  }

  function confirmIssue() {
    if (!selectedRequest || selectedRequest.status !== "Ready for Collection") return;
    const issueQuantity = selectedRequest.approvedUnits;
    const currentAvailable = availableForGroup(selectedRequest.group);
    if (issueQuantity <= 0 || issueQuantity > currentAvailable) {
      setNotice("Issue cannot be confirmed: available stock has changed. Review FEFO stock and approval quantity.");
      setIssueDialogOpen(false);
      return;
    }

    let remainingToIssue = issueQuantity;
    const nextStock = [...stock]
      .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate))
      .map((unit) => {
        if (unit.group !== selectedRequest.group || daysUntil(unit.expiryDate) < 0 || remainingToIssue <= 0) return unit;
        const quantityIssued = Math.min(unit.quantity, remainingToIssue);
        remainingToIssue -= quantityIssued;
        return { ...unit, quantity: unit.quantity - quantityIssued };
      });

    setStock(nextStock);
    updateRequest(selectedRequest.id, {
      status: "Completed",
      issueConfirmed: true,
      completedAt: new Date().toISOString(),
    });
    setIssueDialogOpen(false);
    setNotice(`${issueQuantity} units issued using FEFO order. Inventory was reduced after your confirmation.`);
  }

  return (
    <div className="content-page">
      <div className="page-intro-row">
        <div><span className="section-kicker">HOSPITAL COORDINATION</span><h2>Blood requests</h2><p>Review request details, stock availability, and operational status.</p></div>
        <div className="date-range">ADMIN REVIEW <span>⌄</span></div>
      </div>

      <div className="metrics-grid inventory-metrics request-metrics">
        <div className="mini-metric"><span className="quick-icon blue"><Icon name="inbox" size={18} /></span><span><small>Total requests</small><strong>{requests.length}</strong><em>In this demo queue</em></span></div>
        <div className="mini-metric"><span className="quick-icon amber"><Icon name="clock" size={18} /></span><span><small>Pending</small><strong>{requests.filter((request) => request.status === "Pending").length.toString().padStart(2, "0")}</strong><em>Awaiting review</em></span></div>
        <div className="mini-metric"><span className="quick-icon green"><Icon name="shield" size={18} /></span><span><small>Ready for collection</small><strong>{requests.filter((request) => request.status === "Ready for Collection").length.toString().padStart(2, "0")}</strong><em>Awaiting confirmed issue</em></span></div>
        <div className="mini-metric"><span className="quick-icon purple"><Icon name="chart" size={18} /></span><span><small>Completed</small><strong>{requests.filter((request) => request.status === "Completed").length.toString().padStart(2, "0")}</strong><em>Issue confirmed</em></span></div>
      </div>

      <section className="panel inventory-table-panel requests-table-panel">
        <div className="table-toolbar">
          <div><h3>Request queue <span className="count-bubble">{requests.filter((request) => request.status === "Pending").length}</span></h3><p>Open a request to review full details and FEFO stock guidance.</p></div>
          <div className="table-controls">
            <label className="search-field"><Icon name="search" size={17} /><input aria-label="Search requests" placeholder="Search ID, hospital, group..." value={search} onChange={(event) => setSearch(event.target.value)} /></label>
            <select aria-label="Filter requests by status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>{statusOptions.map((status) => <option key={status}>{status}</option>)}</select>
          </div>
        </div>
        {notice && <div className="inventory-notice" role="status">{notice}<button type="button" aria-label="Dismiss message" onClick={() => setNotice("")}>×</button></div>}
        <div className="table-scroll">
          <table className="data-table request-table management-request-table">
            <thead><tr><th>REQUEST ID</th><th>HOSPITAL / REQUESTER</th><th>BLOOD GROUP</th><th>UNITS REQUESTED</th><th>EMERGENCY LEVEL</th><th>REQUESTED TIME</th><th>CURRENT STATUS</th><th>ACTIONS</th></tr></thead>
            <tbody>{filteredRequests.map((request) => (
              <tr key={request.id}>
                <td className="mono-text">{request.id}</td>
                <td><strong>{request.requester}</strong><small className="request-table-contact">{request.contactName}</small></td>
                <td><span className="blood-chip large">{request.group}</span></td>
                <td><strong>{request.units}</strong> units</td>
                <td><span className={`status-pill ${request.emergency === "Critical" ? "critical" : request.emergency === "Urgent" ? "pending" : "neutral"}`}>{request.emergency}</span></td>
                <td>{formatDateTime(request.requestedAt)}</td>
                <td><span className={`status-pill ${statusClass(request.status)}`}>{request.status}</span></td>
                <td><button type="button" className="request-open-button" onClick={() => openRequest(request)}>Open</button></td>
              </tr>
            ))}
            {filteredRequests.length === 0 && <tr><td className="empty-row" colSpan="8">No requests match the current search or status filter.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="table-foot"><span>Showing {filteredRequests.length} of {requests.length} requests</span><span>Sample data · status changes stay in this demo</span></div>
      </section>

      {selectedRequest && <div className="modal-backdrop request-detail-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedRequestId(null); }}>
        <section className="modal-card request-detail-modal" role="dialog" aria-modal="true" aria-labelledby="request-detail-title">
          <button type="button" className="modal-close" aria-label="Close request details" onClick={() => setSelectedRequestId(null)}>×</button>
          <span className="section-kicker">REQUEST REVIEW · {selectedRequest.id}</span>
          <div className="request-detail-title-row"><h3 id="request-detail-title">{selectedRequest.requester}</h3><span className={`status-pill ${statusClass(selectedRequest.status)}`}>{selectedRequest.status}</span></div>
          <div className="request-detail-content">
            <div className="request-detail-block">
              <h4>Request details</h4>
              <div className="request-detail-grid">
                <div><span>Requester contact</span><strong>{selectedRequest.contactName}</strong></div>
                <div><span>Contact phone</span><strong>{selectedRequest.phone}</strong></div>
                <div><span>Patient reference ID</span><strong>{selectedRequest.referenceId}</strong></div>
                <div><span>Blood group</span><strong><span className="blood-chip">{selectedRequest.group}</span></strong></div>
                <div><span>Units requested</span><strong>{selectedRequest.units} units</strong></div>
                <div><span>Emergency level</span><strong>{selectedRequest.emergency}</strong></div>
                <div><span>Requested time</span><strong>{formatDateTime(selectedRequest.requestedAt)}</strong></div>
                <div><span>Required by</span><strong>{formatDateTime(selectedRequest.requiredAt)}</strong></div>
                <div className="request-detail-wide"><span>Hospital address</span><strong>{selectedRequest.address}</strong></div>
                <div className="request-detail-wide"><span>Additional notes</span><strong>{selectedRequest.notes || "No additional notes."}</strong></div>
              </div>
            </div>
            <div className="request-detail-block">
              <div className="fefo-stock-heading"><div><h4>Available stock · {selectedRequest.group}</h4><p>Eligible sample stock sorted by nearest expiry date (FEFO)</p></div><strong>{availableUnits} units</strong></div>
              <div className="table-scroll">
                <table className="data-table fefo-stock-table">
                  <thead><tr><th>UNIT ID</th><th>AVAILABLE</th><th>COLLECTION DATE</th><th>EXPIRY DATE</th><th>DAYS LEFT</th><th>FEFO ORDER</th></tr></thead>
                  <tbody>{selectedStock.map((unit, index) => (
                    <tr key={unit.unitId}>
                      <td className="mono-text">{unit.unitId}</td>
                      <td>{unit.quantity} units</td>
                      <td>{formatDate(unit.collectionDate)}</td>
                      <td>{formatDate(unit.expiryDate)}</td>
                      <td>{daysUntil(unit.expiryDate)} days</td>
                      <td><span className={`recommended-action ${index === 0 ? "critical" : "safe"}`}>{index === 0 ? "First" : `#${index + 1}`}</span></td>
                    </tr>
                  ))}
                  {selectedStock.length === 0 && <tr><td className="empty-row" colSpan="6">No eligible units are currently listed for this blood group.</td></tr>}</tbody>
                </table>
              </div>
            </div>
          </div>

          {notice && <div className="inventory-notice request-detail-notice" role="status">{notice}<button type="button" aria-label="Dismiss message" onClick={() => setNotice("")}>×</button></div>}
          {selectedRequest.status === "Pending" && <div className="request-detail-actions">
            <div className="partial-approval-control"><label htmlFor="partial-units">Approve units</label><input id="partial-units" type="number" min="1" max={Math.max(1, Math.min(requestedUnits - 1, availableUnits))} value={partialUnits} onChange={(event) => setPartialUnits(event.target.value)} aria-label="Units to partially approve" /></div>
            <button type="button" className="button button-outline" onClick={rejectRequest}>Reject</button>
            <button type="button" className="button button-outline partial-approve-button" onClick={partiallyApproveRequest} disabled={availableUnits < 1 || requestedUnits < 2 || Number(partialUnits) >= requestedUnits || Number(partialUnits) > availableUnits}>Partially Approve</button>
            <button type="button" className="button button-primary" onClick={approveRequest} disabled={availableUnits < requestedUnits}>Approve</button>
            {availableUnits < requestedUnits && <p className="approval-limit-note">Only {availableUnits} units are currently available; full approval is disabled.</p>}
          </div>}
          {["Approved", "Partially Approved"].includes(selectedRequest.status) && <div className="request-detail-actions"><span className="no-stock-change-note">Approval does not reduce inventory.</span><button type="button" className="button button-primary" onClick={markReady}>Mark Ready for Collection</button></div>}
          {selectedRequest.status === "Ready for Collection" && <div className="request-detail-actions ready-issue-actions"><span className="no-stock-change-note">Stock stays unchanged until issue is confirmed.</span><button type="button" className="button button-primary" onClick={() => setIssueDialogOpen(true)}>Mark Completed</button></div>}
          {["Rejected", "Completed"].includes(selectedRequest.status) && <div className="request-detail-actions"><span className="no-stock-change-note">{selectedRequest.status === "Completed" ? "Issue confirmed; stock was reduced using FEFO." : "Request rejected; no stock was reduced."}</span></div>}
          <div className="safety-note request-detail-safety"><Icon name="shield" size={18} /><p><strong>Operational review only.</strong> FEFO is a stock-rotation recommendation, not a compatibility decision. Blood compatibility, screening, and issue must be verified by authorized healthcare professionals.</p></div>
        </section>
      </div>}

      {issueDialogOpen && selectedRequest && <div className="modal-backdrop issue-confirm-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setIssueDialogOpen(false); }}>
        <section className="modal-card issue-confirm-modal" role="alertdialog" aria-modal="true" aria-labelledby="issue-confirm-title" aria-describedby="issue-confirm-description">
          <span className="delete-warning-icon"><Icon name="drop" size={21} /></span>
          <h3 id="issue-confirm-title">Confirm blood issue?</h3>
          <p id="issue-confirm-description">Confirm that <strong>{approvedUnits} units</strong> of <strong>{selectedRequest.group}</strong> have been issued for request <strong>{selectedRequest.id}</strong>. This explicit confirmation will reduce demo inventory in FEFO order and mark the request Completed.</p>
          <p className="issue-confirm-warning">Do not confirm until the issue has been carried out and verified by authorized healthcare professionals.</p>
          <div className="unit-form-buttons"><button type="button" className="button button-outline" onClick={() => setIssueDialogOpen(false)}>Cancel</button><button type="button" className="button button-danger" onClick={confirmIssue}>Confirm issue & complete</button></div>
          <small className="modal-disclaimer">Demo only. Stock changes remain in this page session.</small>
        </section>
      </div>}

      <div className="safety-note"><Icon name="shield" size={18} /><p><strong>Important:</strong> Request statuses and FEFO recommendations are operational only. Inventory is reduced only after an admin explicitly confirms issue. Blood compatibility, screening, and issue must be verified by authorized healthcare professionals.</p></div>
    </div>
  );
}
