// Admin dashboard for blood-product inventory and request coordination.
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import DashboardCard from "../components/DashboardCard.jsx";
import Icon from "../components/Icons.jsx";
import { getInventory, getProductStockSettings } from "../services/inventoryService.js";
import { getRequests } from "../services/requestService.js";
import { getAvailableInventoryQuantity } from "../utils/inventoryQuantities.js";

const productTypes = ["Whole Blood", "Red Blood Cells", "Platelets", "Plasma", "Cryoprecipitate"];

function getDaysRemaining(expiryDate) {
  const [year, month, day] = expiryDate.split("-").map(Number);
  const expiry = Date.UTC(year, month - 1, day);
  const today = new Date();
  const todayDate = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((expiry - todayDate) / 86400000);
}

function isExpiringSoon(item) {
  const daysRemaining = getDaysRemaining(item.expiryDate);
  return ["Available", "Reserved"].includes(item.storageStatus)
    && daysRemaining >= 0
    && daysRemaining <= 7;
}

function getAvailableQuantity(inventory, productType, bloodGroup, unitOfMeasure) {
  return inventory
    .filter((item) => item.productType === productType
      && item.group === bloodGroup
      && item.unitOfMeasure === unitOfMeasure)
    .reduce((total, item) => total + getAvailableInventoryQuantity(item), 0);
}

function getStatusClass(status) {
  return status.toLowerCase().replace(/\s+/g, "-");
}

function formatRequiredTime(value) {
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function getGreeting(hour) {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export default function AdminDashboard() {
  const [inventory, setInventory] = useState([]);
  const [stockSettings, setStockSettings] = useState([]);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      getInventory(controller.signal),
      getProductStockSettings(controller.signal),
      getRequests({}, controller.signal),
    ])
      .then(([inventoryItems, settings, requestResult]) => {
        setInventory(inventoryItems);
        setStockSettings(settings);
        setRequests(requestResult.requests);
      })
      .catch((requestError) => {
        if (requestError.name !== "AbortError") setError(requestError.message || "Dashboard data could not be loaded.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  const lowStockSettings = useMemo(() => stockSettings.filter((setting) => (
    getAvailableQuantity(inventory, setting.productType, setting.group, setting.unitOfMeasure)
    < setting.minimumQuantity
  )), [inventory, stockSettings]);
  const stockByProductType = useMemo(() => productTypes.map((productType) => ({
    productType,
    availableQuantity: inventory
      .filter((item) => item.productType === productType)
      .reduce((total, item) => total + getAvailableInventoryQuantity(item), 0),
    lowStockCount: lowStockSettings.filter((setting) => setting.productType === productType).length,
    expiringSoonCount: inventory
      .filter((item) => item.productType === productType && isExpiringSoon(item))
      .reduce((total, item) => total + item.quantity, 0),
  })), [inventory, lowStockSettings]);
  const criticalRequests = requests.filter((request) => request.priorityLevel === "Critical" && request.status !== "Cancelled");
  const pendingRequests = requests.filter((request) => request.status === "Pending").length;
  const totalAvailable = inventory
    .reduce((total, item) => total + getAvailableInventoryQuantity(item), 0);
  const expiringWithinSevenDays = inventory
    .filter(isExpiringSoon)
    .reduce((total, item) => total + item.quantity, 0);
  const reservedProducts = inventory
    .reduce((total, item) => total + item.reservedQuantity, 0);
  const today = new Date();
  const issuedProducts = inventory
    .filter((item) => item.storageStatus === "Issued")
    .reduce((total, item) => total + item.quantity, 0);
  const dateLabel = new Intl.DateTimeFormat("en", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(today).toUpperCase();

  return (
    <div className="dashboard-page">
      <div className="welcome-row">
        <div>
          <div className="date-line">{dateLabel} <span>·</span> {getGreeting(today.getHours()).toUpperCase()}</div>
          <h2>Blood bank overview</h2>
          <p>Product inventory and request coordination at a glance.</p>
        </div>
        <Link to="/blood-requests" className="button button-primary"><Icon name="inbox" size={17} /> Review requests</Link>
      </div>

      {error && <p className="report-date-error" role="alert">{error}</p>}
      <div className="metrics-grid admin-metrics">
        <DashboardCard label="Total available product units" value={totalAvailable} note="Across all product types" icon="drop" tone="red" />
        <DashboardCard label="Low-stock product and group combinations" value={lowStockSettings.length} note="Below configured minimums" icon="chart" tone="amber" />
        <DashboardCard label="Products expiring within 7 days" value={expiringWithinSevenDays} note="Units; check label dates" icon="clock" tone="purple" />
        <DashboardCard label="Pending product requests" value={pendingRequests} note="Awaiting review" icon="inbox" tone="blue" />
        <DashboardCard label="Reserved products" value={reservedProducts} note="Units marked reserved" icon="shield" tone="green" />
        <DashboardCard label="Issued product units" value={issuedProducts} note="Units currently marked issued" icon="chart" tone="red" />
      </div>

      <div className="dashboard-grid admin-dashboard-grid">
        <section className="panel inventory-overview admin-wide-panel">
          <div className="panel-heading">
            <div><h3>Stock by Product Type</h3><p>Available quantity and configured stock alerts</p></div>
            <Link className="panel-link" to="/inventory">Manage inventory <Icon name="arrow" size={15} /></Link>
          </div>
          <div className="table-scroll">
            <table className="data-table stock-type-table">
              <thead><tr><th>PRODUCT TYPE</th><th>AVAILABLE QUANTITY</th><th>LOW-STOCK COUNT</th><th>EXPIRING-SOON COUNT</th><th>ACTION</th></tr></thead>
              <tbody>{stockByProductType.map((item) => (
                <tr key={item.productType}>
                  <td><strong>{item.productType}</strong></td>
                  <td>{item.availableQuantity} product units</td>
                  <td>{item.lowStockCount}</td>
                  <td>{item.expiringSoonCount} product units</td>
                  <td><Link className="request-review-link" to="/inventory">View inventory</Link></td>
                </tr>
              ))}
              {loading && <tr><td className="empty-row" colSpan="5">Loading dashboard data…</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="table-foot"><span>Low-stock counts use the admin-configured minimum for each product/group.</span><span>{inventory.length} inventory records</span></div>
        </section>

        <section className="panel requests-panel admin-wide-panel">
          <div className="panel-heading">
            <div><h3>Critical Requests</h3><p>Requests marked Critical priority</p></div>
            <Link className="panel-link" to="/blood-requests">All requests <Icon name="arrow" size={15} /></Link>
          </div>
          <div className="table-scroll">
            <table className="data-table request-table critical-requests-table">
              <thead><tr><th>REQUEST ID</th><th>PRODUCT TYPE</th><th>BLOOD GROUP</th><th>QUANTITY</th><th>HOSPITAL</th><th>REQUIRED TIME</th><th>STATUS</th><th>ACTION</th></tr></thead>
              <tbody>{criticalRequests.map((request) => (
                <tr key={request.requestId}>
                  <td className="mono-text">{request.requestId}</td>
                  <td>{request.productType}</td>
                  <td><span className="blood-chip">{request.bloodGroup}</span></td>
                  <td>{request.quantityRequested} {request.unitOfMeasure}</td>
                  <td><strong>{request.hospitalName}</strong></td>
                  <td>{formatRequiredTime(request.requiredDateTime)}</td>
                  <td><span className={`status-pill ${getStatusClass(request.status)}`}>{request.status}</span></td>
                  <td><Link className="request-review-link" to="/blood-requests" aria-label={`Review request ${request.requestId}`}>Review</Link></td>
                </tr>
              ))}
              {loading && <tr><td className="empty-row" colSpan="8">Loading requests…</td></tr>}
              {!loading && criticalRequests.length === 0 && <tr><td className="empty-row" colSpan="8">No critical-priority requests to review.</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="table-foot"><span>{criticalRequests.length} critical-priority requests</span><span>Connected request data</span></div>
        </section>
      </div>

      <div className="safety-note"><Icon name="shield" size={18} /><p><strong>Professional verification required.</strong> This system manages blood product inventory and requests only. Product issue, compatibility testing, screening, storage, and transfusion decisions require authorized healthcare professionals. Expiry information must be verified against the physical label and blood-bank procedure before issue.</p></div>
    </div>
  );
}
