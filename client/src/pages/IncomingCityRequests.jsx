// Lists and manually responds to requests assigned to the signed-in blood bank.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import CityRequestSyncDiagnostics from "../components/CityRequestSyncDiagnostics.jsx";
import { BLOOD_BANK_PROFILE_UPDATED_EVENT, syncCityRequests } from "../services/bloodBankService.js";
import { getIncomingRequests } from "../services/requestService.js";

const productTypes = ["Whole Blood", "Red Blood Cells", "Platelets", "Plasma", "Cryoprecipitate"];
const bloodGroups = ["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"];
const priorities = ["Normal", "Urgent", "Critical"];
const recipientStatuses = [
  "New",
  "Viewed",
  "Available",
  "Partially Available",
  "Not Available",
  "Offer Selected",
  "Closed",
];
function formatDateTime(value) {
  return new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function statusClass(status) {
  return status.toLowerCase().replace(/\s+/g, "-");
}

export default function IncomingCityRequests() {
  const [filters, setFilters] = useState({
    productType: "",
    bloodGroup: "",
    priorityLevel: "",
    recipientStatus: "",
    from: "",
    to: "",
  });
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [syncDiagnostics, setSyncDiagnostics] = useState(null);
  const [syncError, setSyncError] = useState("");

  useEffect(() => {
    let controller = new AbortController();
    async function loadRequests(signal) {
      setLoading(true);
      setError("");
      setSyncError("");
      setSyncDiagnostics(null);
      try {
        const synchronization = await syncCityRequests(signal);
        setSyncDiagnostics(synchronization.diagnostics ?? null);
      } catch (syncFailure) {
        if (syncFailure.name === "AbortError" || signal.aborted) return;
        const message = syncFailure.message || "City requests could not be synchronized.";
        setSyncError(message);
        if (!import.meta.env.DEV) setError(`City request synchronization failed: ${message}`);
      }
      if (signal.aborted) return;
      try {
        const { requests: incomingRequests } = await getIncomingRequests(filters, signal);
        setRequests(incomingRequests);
      } catch (requestError) {
        if (requestError.name !== "AbortError") setError(requestError.message || "Could not load incoming requests.");
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }
    function refreshAfterProfileUpdate() {
      controller.abort();
      controller = new AbortController();
      loadRequests(controller.signal);
    }
    loadRequests(controller.signal);
    window.addEventListener(BLOOD_BANK_PROFILE_UPDATED_EVENT, refreshAfterProfileUpdate);
    return () => {
      window.removeEventListener(BLOOD_BANK_PROFILE_UPDATED_EVENT, refreshAfterProfileUpdate);
      controller.abort();
    };
  }, [filters]);

  function updateFilter(event) {
    const { name, value } = event.target;
    setFilters((current) => ({ ...current, [name]: value }));
  }

  return (
    <div className="content-page incoming-city-requests">
      <div className="page-intro-row">
        <div>
          <span className="section-kicker">HOSPITAL COORDINATION</span>
          <h2>Incoming City Requests</h2>
          <p>Review and respond to hospital requests assigned to your blood bank.</p>
        </div>
      </div>

      <CityRequestSyncDiagnostics diagnostics={syncDiagnostics} error={syncError} />

      <section className="panel incoming-filters" aria-label="Filter incoming requests">
        <label>
          <span>Product type</span>
          <select name="productType" value={filters.productType} onChange={updateFilter}>
            <option value="">All product types</option>
            {productTypes.map((productType) => <option key={productType}>{productType}</option>)}
          </select>
        </label>
        <label>
          <span>Blood group</span>
          <select name="bloodGroup" value={filters.bloodGroup} onChange={updateFilter}>
            <option value="">All blood groups</option>
            {bloodGroups.map((bloodGroup) => <option key={bloodGroup}>{bloodGroup}</option>)}
          </select>
        </label>
        <label>
          <span>Priority level</span>
          <select name="priorityLevel" value={filters.priorityLevel} onChange={updateFilter}>
            <option value="">All priorities</option>
            {priorities.map((priority) => <option key={priority}>{priority}</option>)}
          </select>
        </label>
        <label>
          <span>Recipient status</span>
          <select name="recipientStatus" value={filters.recipientStatus} onChange={updateFilter}>
            <option value="">All recipient statuses</option>
            {recipientStatuses.map((status) => <option key={status}>{status}</option>)}
          </select>
        </label>
        <label>
          <span>Required from</span>
          <input type="date" name="from" value={filters.from} onChange={updateFilter} />
        </label>
        <label>
          <span>Required to</span>
          <input type="date" name="to" value={filters.to} onChange={updateFilter} />
        </label>
      </section>

      {error && <div className="incoming-error" role="alert">{error}</div>}

      <section className="panel incoming-table-panel">
        <div className="table-toolbar">
          <div>
            <h3>Requests assigned to this bank <span className="count-bubble">{requests.length}</span></h3>
            <p>Only requests addressed to your bank are shown.</p>
          </div>
        </div>
        <div className="table-scroll">
          <table className="data-table incoming-request-table">
            <thead>
              <tr>
                <th>REQUEST ID</th>
                <th>HOSPITAL NAME</th>
                <th>CITY</th>
                <th>PRODUCT TYPE</th>
                <th>BLOOD GROUP</th>
                <th>QUANTITY REQUESTED</th>
                <th>UNIT</th>
                <th>PRIORITY</th>
                <th>REQUIRED DATE &amp; TIME</th>
                <th>RECIPIENT STATUS</th>
                <th>ACTION</th>
              </tr>
            </thead>
            <tbody>
              {requests.map((request) => (
                <tr key={request._id}>
                  <td className="mono-text">{request.requestId}</td>
                  <td><strong>{request.hospitalName}</strong></td>
                  <td>{request.city}</td>
                  <td>{request.productType}</td>
                  <td><span className="blood-chip">{request.bloodGroup}</span></td>
                  <td>{request.quantityRequested}</td>
                  <td>{request.unitOfMeasure}</td>
                  <td><span className={`status-pill ${statusClass(request.priorityLevel)}`}>{request.priorityLevel}</span></td>
                  <td>{formatDateTime(request.requiredDateTime)}</td>
                  <td><span className={`status-pill ${statusClass(request.recipientStatus)}`}>{request.recipientStatus}</span></td>
                  <td><Link className="button button-outline incoming-view-button" to={`/blood-bank-response/${request.recipientId}`}>View and Respond</Link></td>
                </tr>
              ))}
              {!loading && requests.length === 0 && !error && (
                <tr><td className="empty-row" colSpan="11">
                  {Object.values(filters).some(Boolean)
                    ? "No incoming requests match these filters."
                    : "No pending requests exist in your city."}
                </td></tr>
              )}
              {loading && <tr><td className="empty-row" colSpan="11">Loading incoming requests…</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="table-foot">
          <span>{loading ? "Loading assigned requests" : `${requests.length} assigned request${requests.length === 1 ? "" : "s"}`}</span>
          <span>Availability is not guaranteed until reviewed by bank staff.</span>
        </div>
      </section>
    </div>
  );
}
