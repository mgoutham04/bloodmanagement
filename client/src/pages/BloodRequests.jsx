// Admin request queue for blood product inventory and request coordination.
import { useEffect, useMemo, useState } from "react";
import Icon from "../components/Icons.jsx";
import CityRequestSyncDiagnostics from "../components/CityRequestSyncDiagnostics.jsx";
import { getInventory } from "../services/inventoryService.js";
import { BLOOD_BANK_PROFILE_UPDATED_EVENT, syncCityRequests } from "../services/bloodBankService.js";
import { getRequests, updateRequestStatus } from "../services/requestService.js";
import { getAvailableInventoryQuantity } from "../utils/inventoryQuantities.js";

function formatDateTime(value) {
  return new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function formatDate(value) {
  return new Intl.DateTimeFormat("en", { month: "short", day: "2-digit", year: "numeric" }).format(new Date(`${value}T00:00:00`));
}

function statusClass(status) {
  return status.toLowerCase().replace(/\s+/g, "-");
}

const statusOptions = [
  "All statuses",
  "Pending",
  "Under Review",
  "Partially Approved",
  "Approved",
  "Reserved",
  "Ready for Collection",
  "Rejected",
  "Completed",
  "Cancelled",
];

export default function BloodRequests() {
  const [requests, setRequests] = useState([]);
  const [stock, setStock] = useState([]);
  const [loading, setLoading] = useState(true);
  const [stockLoading, setStockLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [syncDiagnostics, setSyncDiagnostics] = useState(null);
  const [syncError, setSyncError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All statuses");
  const [selectedRequestId, setSelectedRequestId] = useState(null);
  const [partialUnits, setPartialUnits] = useState("");
  const [adminRemarks, setAdminRemarks] = useState("");
  const [notice, setNotice] = useState("");

  async function refreshData(signal) {
    setLoading(true);
    setError("");
    setSyncError("");
    setSyncDiagnostics(null);
    try {
      const synchronization = await syncCityRequests(signal);
      setSyncDiagnostics(synchronization.diagnostics ?? null);
    } catch (syncFailure) {
      if (syncFailure.name === "AbortError" || signal?.aborted) return false;
      const message = syncFailure.message || "City requests could not be synchronized.";
      setSyncError(message);
      if (!import.meta.env.DEV) setError(`City request synchronization failed: ${message}`);
    }
    try {
      const [requestResult, inventory] = await Promise.all([
        getRequests({ recipientStatuses: "New,Viewed,Available,Partially Available" }, signal),
        getInventory(signal),
      ]);
      if (signal?.aborted) return false;
      setRequests(requestResult.requests.map((request) => ({
        ...request,
        id: request._id,
        code: request.requestId,
        requester: request.hospitalName,
        phone: request.contactPhone || "Not recorded",
        referenceId: request.patientReferenceId || "Not provided",
        address: request.hospitalAddress || "Not recorded",
        group: request.bloodGroup,
        units: request.quantityRequested,
        approvedUnits: request.quantityApproved,
        requestedAt: request.createdAt,
        requiredAt: request.requiredDateTime,
        notes: request.additionalNotes,
        adminRemarks: request.adminRemarks || "",
      })));
      setStock(inventory);
      return true;
    } catch (requestError) {
      if (requestError.name !== "AbortError") setError(requestError.message || "Requests and inventory could not be loaded.");
      return false;
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }

  useEffect(() => {
    let controller = new AbortController();
    function refreshAfterProfileUpdate() {
      controller.abort();
      controller = new AbortController();
      refreshData(controller.signal);
    }
    refreshData(controller.signal);
    window.addEventListener(BLOOD_BANK_PROFILE_UPDATED_EVENT, refreshAfterProfileUpdate);
    return () => {
      window.removeEventListener(BLOOD_BANK_PROFILE_UPDATED_EVENT, refreshAfterProfileUpdate);
      controller.abort();
    };
  }, []);

  const filteredRequests = useMemo(() => requests.filter((request) => {
    const searchText = `${request.code} ${request.requester} ${request.productType} ${request.group}`.toLowerCase();
    return (statusFilter === "All statuses" || request.status === statusFilter)
      && searchText.includes(search.trim().toLowerCase());
  }), [requests, search, statusFilter]);
  const selectedRequest = requests.find((request) => request.id === selectedRequestId) ?? null;

  const selectedStock = useMemo(() => {
    if (!selectedRequest) return [];
    return stock.filter((unit) => unit.productType === selectedRequest.productType
      && unit.group === selectedRequest.group
      && unit.unitOfMeasure === selectedRequest.unitOfMeasure)
      .sort((left, right) => (
        Number(getAvailableInventoryQuantity(right) > 0) - Number(getAvailableInventoryQuantity(left) > 0)
        || new Date(left.expiryDate) - new Date(right.expiryDate)
      ));
  }, [selectedRequest, stock]);
  const availableUnits = selectedStock.reduce((total, unit) => total + getAvailableInventoryQuantity(unit), 0);
  const requestedUnits = selectedRequest?.units ?? 0;

  async function changeStatus(request, status, quantityApproved, additionalFields = {}) {
    if (saving) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await updateRequestStatus(request.id, {
        status,
        adminRemarks: adminRemarks.trim(),
        ...(quantityApproved === undefined ? {} : { quantityApproved }),
        ...additionalFields,
      });
      setNotice(`Request ${request.code} updated to ${status}.`);
      await refreshData();
    } catch (requestError) {
      setError(requestError.message || "Request status could not be updated.");
    } finally {
      setSaving(false);
    }
  }

  async function openRequest(request) {
    setSelectedRequestId(request.id);
    setPartialUnits(String(Math.max(1, Math.min(request.units - 1, availableUnitsFor(request.productType, request.group, request.unitOfMeasure)))));
    setAdminRemarks(request.adminRemarks || "");
    setNotice("");
    setStockLoading(true);
    setError("");
    try {
      setStock(await getInventory());
    } catch (requestError) {
      setError(requestError.message || "Matching inventory could not be refreshed.");
    } finally {
      setStockLoading(false);
    }
  }

  function availableUnitsFor(productType, group, unitOfMeasure) {
    return stock
      .filter((unit) => unit.productType === productType
        && unit.group === group
        && unit.unitOfMeasure === unitOfMeasure)
      .reduce((total, unit) => total + getAvailableInventoryQuantity(unit), 0);
  }

  function approveRequest() {
    if (!selectedRequest || availableUnits < requestedUnits) return;
    return changeStatus(selectedRequest, "Approved", requestedUnits);
  }

  function partiallyApproveRequest() {
    const quantity = Number(partialUnits);
    if (!selectedRequest || !Number.isInteger(quantity) || quantity <= 0 || quantity >= requestedUnits || quantity > availableUnits) return;
    return changeStatus(selectedRequest, "Partially Approved", quantity);
  }

  function rejectRequest() {
    if (!selectedRequest) return;
    return changeStatus(selectedRequest, "Rejected", 0);
  }

  function markReady() {
    if (!selectedRequest || !["Approved", "Partially Approved"].includes(selectedRequest.status)) return;
    return changeStatus(selectedRequest, "Ready for Collection");
  }

  function reserveInventory() {
    if (!selectedRequest || !["Approved", "Partially Approved", "Ready for Collection"].includes(selectedRequest.status)) return;
    return changeStatus(selectedRequest, "Reserved");
  }

  function issueReservedProduct() {
    if (!selectedRequest || selectedRequest.status !== "Reserved") return;
    if (!window.confirm("Confirm that the approved product has been issued to the requester? This permanently reduces inventory.")) return;
    return changeStatus(selectedRequest, "Completed", undefined, { confirmIssue: true });
  }

  return (
    <div className="content-page">
      <div className="page-intro-row">
        <div><span className="section-kicker">HOSPITAL COORDINATION</span><h2>Blood product requests</h2><p>Review requested product units and update operational request status.</p></div>
        <div className="date-range">ADMIN REVIEW <span>⌄</span></div>
      </div>

      <CityRequestSyncDiagnostics diagnostics={syncDiagnostics} error={syncError} />

      <div className="metrics-grid inventory-metrics request-metrics">
        <div className="mini-metric"><span className="quick-icon blue"><Icon name="inbox" size={18} /></span><span><small>Total requests</small><strong>{requests.length}</strong><em>Assigned to this blood bank</em></span></div>
        <div className="mini-metric"><span className="quick-icon amber"><Icon name="clock" size={18} /></span><span><small>Pending</small><strong>{requests.filter((request) => request.status === "Pending").length.toString().padStart(2, "0")}</strong><em>Awaiting review</em></span></div>
        <div className="mini-metric"><span className="quick-icon green"><Icon name="shield" size={18} /></span><span><small>Ready for collection</small><strong>{requests.filter((request) => request.status === "Ready for Collection").length.toString().padStart(2, "0")}</strong><em>Request coordination only</em></span></div>
        <div className="mini-metric"><span className="quick-icon purple"><Icon name="chart" size={18} /></span><span><small>Staff expiry reviews</small><strong>{stock.filter((unit) => !unit.expiryVerified).length.toString().padStart(2, "0")}</strong><em>Label dates to verify</em></span></div>
      </div>

      <section className="panel inventory-table-panel requests-table-panel">
        <div className="table-toolbar">
          <div><h3>Request queue <span className="count-bubble">{requests.filter((request) => request.status === "Pending").length}</span></h3><p>Open a request to review details and product inventory counts.</p></div>
          <div className="table-controls">
            <label className="search-field"><Icon name="search" size={17} /><input aria-label="Search requests" placeholder="Search ID, hospital, product..." value={search} onChange={(event) => setSearch(event.target.value)} /></label>
            <select aria-label="Filter requests by status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>{statusOptions.map((status) => <option key={status}>{status}</option>)}</select>
          </div>
        </div>
        {error && <p className="report-date-error" role="alert">{error}</p>}
        {notice && <div className="inventory-notice" role="status">{notice}<button type="button" aria-label="Dismiss message" onClick={() => setNotice("")}>×</button></div>}
        <div className="table-scroll">
          <table className="data-table request-table management-request-table">
            <thead><tr><th>REQUEST ID</th><th>HOSPITAL / REQUESTER</th><th>PRODUCT TYPE</th><th>BLOOD GROUP</th><th>PRODUCT UNITS</th><th>REQUESTED TIME</th><th>CURRENT STATUS</th><th>RECIPIENT STATUS</th><th>ACTIONS</th></tr></thead>
            <tbody>{filteredRequests.map((request) => (
              <tr key={request.id}>
                <td className="mono-text">{request.code}</td>
                <td><strong>{request.requester}</strong><small className="request-table-contact">Patient reference: {request.referenceId}</small></td>
                <td>{request.productType}</td>
                <td><span className="blood-chip large">{request.group}</span></td>
                <td><strong>{request.units}</strong> {request.unitOfMeasure}</td>
                <td>{formatDateTime(request.requestedAt)}</td>
                <td><span className={`status-pill ${statusClass(request.status)}`}>{request.status}</span></td>
                <td><span className={`status-pill ${statusClass(request.recipientStatus || "New")}`}>{request.recipientStatus || "New"}</span></td>
                <td><button type="button" className="request-open-button" onClick={() => openRequest(request)}>Open</button></td>
              </tr>
            ))}
            {loading && <tr><td className="empty-row" colSpan="9">Loading requests…</td></tr>}
            {!loading && filteredRequests.length === 0 && <tr><td className="empty-row" colSpan="9">{requests.length ? "No requests match the current search or status filter." : "No pending requests exist in your city."}</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="table-foot"><span>{loading ? "Loading requests" : `Showing ${filteredRequests.length} of ${requests.length} requests`}</span><span>Request data is saved to the connected database</span></div>
      </section>

      {selectedRequest && <div className="modal-backdrop request-detail-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedRequestId(null); }}>
        <section className="modal-card request-detail-modal" role="dialog" aria-modal="true" aria-labelledby="request-detail-title">
          <button type="button" className="modal-close" aria-label="Close request details" onClick={() => setSelectedRequestId(null)}>×</button>
          <span className="section-kicker">REQUEST REVIEW · {selectedRequest.code}</span>
          <div className="request-detail-title-row"><h3 id="request-detail-title">{selectedRequest.requester}</h3><span className={`status-pill ${statusClass(selectedRequest.status)}`}>{selectedRequest.status}</span></div>
          <div className="request-detail-content">
            <div className="request-detail-block">
              <h4>Request details</h4>
              <div className="request-detail-grid">
                <div><span>Contact phone</span><strong>{selectedRequest.phone}</strong></div>
                <div><span>Patient reference ID</span><strong>{selectedRequest.referenceId}</strong></div>
                <div><span>Blood product type</span><strong>{selectedRequest.productType}</strong></div>
                <div><span>Blood group</span><strong><span className="blood-chip">{selectedRequest.group}</span></strong></div>
                <div><span>Product quantity requested</span><strong>{selectedRequest.units} {selectedRequest.unitOfMeasure}</strong></div>
                <div><span>Requested time</span><strong>{formatDateTime(selectedRequest.requestedAt)}</strong></div>
                <div><span>Required by</span><strong>{formatDateTime(selectedRequest.requiredAt)}</strong></div>
                <div className="request-detail-wide"><span>Hospital address</span><strong>{selectedRequest.address}</strong></div>
                <div className="request-detail-wide"><span>Additional notes</span><strong>{selectedRequest.notes || "No additional notes."}</strong></div>
              </div>
            </div>
            <div className="request-detail-block">
              <div className="request-stock-heading"><div><h4>Inventory count · {selectedRequest.productType} · {selectedRequest.group}</h4><p>Sorted by label expiry; matching does not determine clinical compatibility.</p></div><strong>{availableUnits} {selectedRequest.unitOfMeasure}</strong></div>
              <div className="table-scroll">
                <table className="data-table request-stock-table">
                  <thead><tr><th>PRODUCT UNIT ID</th><th>AVAILABLE / RESERVED</th><th>COLLECTION DATE</th><th>LABEL EXPIRY DATE</th><th>TEST STATUS</th><th>STORAGE STATUS</th><th>STAFF DATE REVIEW</th></tr></thead>
                  <tbody>                  {selectedStock.map((unit) => (
                    <tr key={unit.unitId}>
                      <td className="mono-text">{unit.unitId}</td>
                      <td>{getAvailableInventoryQuantity(unit)} available / {unit.reservedQuantity ?? 0} reserved {unit.unitOfMeasure}</td>
                      <td>{formatDate(unit.collectionDate)}</td>
                      <td>{formatDate(unit.expiryDate)}</td>
                      <td>{unit.testStatus}</td>
                      <td>{unit.storageStatus}</td>
                      <td>{unit.expiryVerified ? "Verified" : "Needs review"}</td>
                    </tr>
                  ))}
                  {stockLoading && <tr><td className="empty-row" colSpan="7">Refreshing this blood bank's matching inventory…</td></tr>}
                  {selectedStock.length === 0 && <tr><td className="empty-row" colSpan="7">No inventory records match this requested product type and blood group.</td></tr>}</tbody>
                </table>
              </div>
            </div>
          </div>

          {error && <p className="report-date-error" role="alert">{error}</p>}
          {notice && <div className="inventory-notice request-detail-notice" role="status">{notice}<button type="button" aria-label="Dismiss message" onClick={() => setNotice("")}>×</button></div>}
          <label className="request-admin-remarks"><span>Admin remarks for requester</span><textarea rows="3" maxLength="1000" value={adminRemarks} onChange={(event) => setAdminRemarks(event.target.value)} placeholder="Add a status update or coordination remark." /></label>
          {["Pending", "Under Review"].includes(selectedRequest.status) && <div className="request-detail-actions">
            <div className="partial-approval-control"><label htmlFor="partial-units">Approve product units</label><input id="partial-units" type="number" min="1" max={Math.max(1, Math.min(requestedUnits - 1, availableUnits))} value={partialUnits} onChange={(event) => setPartialUnits(event.target.value)} aria-label="Product units to partially approve" /></div>
            <button type="button" className="button button-outline" onClick={rejectRequest} disabled={saving}>{saving ? "Saving…" : "Reject"}</button>
            <button type="button" className="button button-outline partial-approve-button" onClick={partiallyApproveRequest} disabled={saving || availableUnits < 1 || requestedUnits < 2 || Number(partialUnits) >= requestedUnits || Number(partialUnits) > availableUnits}>Partially Approve</button>
            <button type="button" className="button button-primary" onClick={approveRequest} disabled={saving || availableUnits < requestedUnits}>{saving ? "Saving…" : "Approve"}</button>
            {availableUnits < requestedUnits && <p className="approval-limit-note">There are {availableUnits} matching product units in inventory; full approval is disabled.</p>}
          </div>}
          {["Approved", "Partially Approved"].includes(selectedRequest.status) && <div className="request-detail-actions"><span className="no-stock-change-note">Approval does not reduce inventory or record issue.</span><button type="button" className="button button-primary" onClick={markReady} disabled={saving}>{saving ? "Saving…" : "Mark Ready for Collection"}</button></div>}
          {["Approved", "Partially Approved", "Ready for Collection"].includes(selectedRequest.status) && <div className="request-detail-actions"><span className="no-stock-change-note">Reservation does not reduce total stock. Available quantity is protected from duplicate reservations.</span><button type="button" className="button button-primary" onClick={reserveInventory} disabled={saving || availableUnits < (selectedRequest.approvedUnits ?? selectedRequest.units)}>{saving ? "Saving…" : "Reserve Inventory"}</button></div>}
          {selectedRequest.status === "Reserved" && <div className="request-detail-actions"><span className="no-stock-change-note">Inventory is reserved. Issuing will reduce its quantity after confirmation.</span><button type="button" className="button button-primary" onClick={issueReservedProduct} disabled={saving}>{saving ? "Saving…" : "Confirm Product Issued"}</button></div>}
          {["Ready for Collection", "Reserved", "Completed", "Rejected"].includes(selectedRequest.status) && <div className="request-detail-actions"><span className="no-stock-change-note">{selectedRequest.status === "Ready for Collection" ? "Request coordination status only; inventory remains unchanged." : selectedRequest.status === "Reserved" ? "Inventory remains reserved until issue is confirmed." : selectedRequest.status === "Completed" ? "Product issue was confirmed and inventory quantity was reduced." : "Request rejected; no stock was changed."}</span></div>}
          <div className="safety-note request-detail-safety"><Icon name="shield" size={18} /><p><strong>Inventory and request coordination only.</strong> Product issue, compatibility testing, screening, storage, and transfusion decisions require authorized healthcare professionals.</p></div>
        </section>
      </div>}

      <div className="safety-note"><Icon name="shield" size={18} /><p><strong>Professional verification required.</strong> This system manages blood product inventory and requests only. Product issue, compatibility testing, screening, storage, and transfusion decisions require authorized healthcare professionals.</p></div>
    </div>
  );
}
