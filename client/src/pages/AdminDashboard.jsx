// Admin dashboard with sample inventory, expiry, and request operations.
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import DashboardCard from "../components/DashboardCard.jsx";
import Icon from "../components/Icons.jsx";

const stock = [
  { group: "O+", available: 42, minimum: 20 },
  { group: "O−", available: 8, minimum: 15 },
  { group: "A+", available: 31, minimum: 20 },
  { group: "A−", available: 9, minimum: 10 },
  { group: "B+", available: 24, minimum: 15 },
  { group: "B−", available: 16, minimum: 10 },
  { group: "AB+", available: 13, minimum: 12 },
  { group: "AB−", available: 4, minimum: 8 },
];

const expiringUnits = [
  { id: "BBU-2048", group: "O−", collected: "Oct 31, 2026", expiry: "Nov 28, 2026", days: 2 },
  { id: "BBU-2071", group: "A+", collected: "Nov 02, 2026", expiry: "Nov 30, 2026", days: 4 },
  { id: "BBU-2084", group: "B−", collected: "Nov 03, 2026", expiry: "Dec 01, 2026", days: 5 },
  { id: "BBU-2110", group: "O+", collected: "Nov 04, 2026", expiry: "Dec 02, 2026", days: 6 },
];

const initialRequests = [
  { id: "REQ-1028", hospital: "City General Hospital", group: "O+", units: 4, emergency: "Emergency", status: "Pending" },
  { id: "REQ-1027", hospital: "Northside Medical", group: "A−", units: 2, emergency: "Urgent", status: "Pending" },
  { id: "REQ-1026", hospital: "St. Mary's Healthcare", group: "B+", units: 3, emergency: "Standard", status: "Pending" },
  { id: "REQ-1025", hospital: "West Park Hospital", group: "O−", units: 2, emergency: "Urgent", status: "Approved" },
  { id: "REQ-1024", hospital: "Riverside Health", group: "AB+", units: 1, emergency: "Standard", status: "Approved" },
];

function getStockStatus(item) {
  if (item.available <= item.minimum * 0.5) return "Critical";
  if (item.available < item.minimum) return "Low stock";
  return "Sufficient";
}

function getStatusClass(status) {
  return status.toLowerCase().replace(/\s+/g, "-");
}

export default function AdminDashboard() {
  const [requests, setRequests] = useState(initialRequests);
  const [approvedToday, setApprovedToday] = useState(4);
  const totalUnits = useMemo(() => stock.reduce((total, item) => total + item.available, 0), []);
  const lowStockGroups = useMemo(() => stock.filter((item) => getStockStatus(item) !== "Sufficient").length, []);
  const pendingRequests = requests.filter((request) => request.status === "Pending").length;

  function updateRequest(requestId, status) {
    const request = requests.find((item) => item.id === requestId);
    if (request?.status === "Pending" && status === "Approved") {
      setApprovedToday((count) => count + 1);
    }
    setRequests((current) => current.map((request) =>
      request.id === requestId ? { ...request, status } : request,
    ));
  }

  return (
    <div className="dashboard-page">
      <div className="welcome-row">
        <div>
          <div className="date-line">THURSDAY, NOVEMBER 26, 2026 <span>·</span> GOOD MORNING</div>
          <h2>Good morning, Maya <span className="wave">✦</span></h2>
          <p>Here’s what’s happening at your blood bank today.</p>
        </div>
        <Link to="/blood-requests" className="button button-primary"><Icon name="inbox" size={17} /> Review requests</Link>
      </div>

      <div className="metrics-grid admin-metrics">
        <DashboardCard label="Total blood units available" value={totalUnits} note="Across 8 blood groups" icon="drop" tone="red" />
        <DashboardCard label="Blood groups with low stock" value={lowStockGroups} note="Below minimum required" icon="chart" tone="amber" />
        <DashboardCard label="Units expiring within 7 days" value="12" note="Across 4 upcoming batches" icon="clock" tone="purple" />
        <DashboardCard label="Pending blood requests" value={pendingRequests} note="Awaiting review" icon="inbox" tone="blue" />
        <DashboardCard label="Approved requests today" value={approvedToday} note="Operational approvals" icon="shield" tone="green" />
      </div>

      <div className="dashboard-grid admin-dashboard-grid">
        <section className="panel inventory-overview admin-wide-panel">
          <div className="panel-heading">
            <div><h3>Blood-group stock</h3><p>Available units compared with minimum required stock</p></div>
            <Link className="panel-link" to="/inventory">Manage inventory <Icon name="arrow" size={15} /></Link>
          </div>
          <div className="table-scroll">
            <table className="data-table stock-table">
              <thead><tr><th>BLOOD GROUP</th><th>AVAILABLE UNITS</th><th>MINIMUM REQUIRED STOCK</th><th>STATUS</th></tr></thead>
              <tbody>{stock.map((item) => {
                const status = getStockStatus(item);
                return <tr key={item.group}>
                  <td><span className="blood-chip large">{item.group}</span></td>
                  <td><strong>{item.available}</strong> units</td>
                  <td>{item.minimum} units</td>
                  <td><span className={`stock-status ${getStatusClass(status)}`}><i />{status}</span></td>
                </tr>;
              })}</tbody>
            </table>
          </div>
          <div className="stock-legend">
            <span><i className="status-dot sufficient-dot" /> Sufficient stock</span>
            <span><i className="status-dot low-dot" /> Low stock</span>
            <span><i className="status-dot critical-dot" /> Critical stock</span>
          </div>
        </section>

        <section className="panel expiry-panel admin-wide-panel">
          <div className="panel-heading">
            <div><h3>Expiring Soon</h3><p>Units with expiry dates in the next 7 days</p></div>
            <Link className="panel-link" to="/expiry-alerts">View expiry alerts <Icon name="arrow" size={15} /></Link>
          </div>
          <div className="table-scroll">
            <table className="data-table expiry-table">
              <thead><tr><th>BLOOD UNIT ID</th><th>BLOOD GROUP</th><th>COLLECTION DATE</th><th>EXPIRY DATE</th><th>DAYS REMAINING</th><th>STATUS</th></tr></thead>
              <tbody>{expiringUnits.map((unit) => <tr key={unit.id}>
                <td className="mono-text">{unit.id}</td>
                <td><span className="blood-chip">{unit.group}</span></td>
                <td>{unit.collected}</td>
                <td>{unit.expiry}</td>
                <td><strong className={unit.days <= 2 ? "expiry-critical-days" : "expiry-warning-days"}>{unit.days} days</strong></td>
                <td><span className={`status-pill ${unit.days <= 2 ? "urgent" : "pending"}`}>{unit.days <= 2 ? "Urgent review" : "Expiring soon"}</span></td>
              </tr>)}</tbody>
            </table>
          </div>
        </section>

        <section className="panel requests-panel admin-wide-panel">
          <div className="panel-heading">
            <div><h3>Recent Blood Requests</h3><p>Latest requests from hospital partners</p></div>
            <Link className="panel-link" to="/blood-requests">All requests <Icon name="arrow" size={15} /></Link>
          </div>
          <div className="table-scroll">
            <table className="data-table request-table">
              <thead><tr><th>REQUEST ID</th><th>HOSPITAL NAME</th><th>BLOOD GROUP</th><th>UNITS NEEDED</th><th>EMERGENCY LEVEL</th><th>STATUS</th><th>ACTION</th></tr></thead>
              <tbody>{requests.map((request) => <tr key={request.id}>
                <td className="mono-text">{request.id}</td>
                <td><strong>{request.hospital}</strong></td>
                <td><span className="blood-chip">{request.group}</span></td>
                <td>{request.units} units</td>
                <td><span className={`status-pill ${request.emergency === "Emergency" ? "urgent" : request.emergency === "Urgent" ? "pending" : "neutral"}`}>{request.emergency}</span></td>
                <td><span className={`status-pill ${getStatusClass(request.status)}`}>{request.status}</span></td>
                <td>{request.status === "Pending"
                  ? <div className="request-actions"><button type="button" className="approve-button" onClick={() => updateRequest(request.id, "Approved")}>Approve</button><button type="button" className="decline-button" onClick={() => updateRequest(request.id, "Declined")}>Decline</button></div>
                  : <span className="action-complete">{request.status}</span>}</td>
              </tr>)}</tbody>
            </table>
          </div>
          <div className="table-foot"><span>{pendingRequests} requests waiting for review</span><span>Sample data · actions update this demo only</span></div>
        </section>
      </div>

      <div className="safety-note"><Icon name="shield" size={18} /><p><strong>Important:</strong> This system supports inventory and request coordination only. Blood compatibility, screening, and issue must always be verified by authorized healthcare professionals.</p></div>
    </div>
  );
}
