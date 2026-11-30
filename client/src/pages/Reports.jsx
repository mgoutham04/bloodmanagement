// Filterable sample reports for inventory, expiry, requests, and issued units.
import { useMemo, useState } from "react";
import DashboardCard from "../components/DashboardCard.jsx";
import Icon from "../components/Icons.jsx";

const bloodGroups = ["O+", "O−", "A+", "A−", "B+", "B−", "AB+", "AB−"];
const minimumStock = { "O+": 10, "O−": 5, "A+": 8, "A−": 4, "B+": 7, "B−": 4, "AB+": 4, "AB−": 3 };

function localDateString(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function isWithinRange(value, start, end) {
  return (!start || value >= start) && (!end || value <= end);
}

function dateOffset(days) {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + days);
  return localDateString(date);
}

function monthOffset(offset, day) {
  const date = new Date();
  date.setDate(1);
  date.setMonth(date.getMonth() + offset);
  date.setDate(Math.min(day, new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()));
  return localDateString(date);
}

function monthName(value) {
  return new Intl.DateTimeFormat("en", { month: "short", year: "numeric" }).format(new Date(`${value}T12:00:00`));
}

function formatDate(value) {
  return new Intl.DateTimeFormat("en", { month: "short", day: "2-digit", year: "numeric" }).format(new Date(`${value}T12:00:00`));
}

function daysUntil(value) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.ceil((new Date(`${value}T00:00:00`).getTime() - today.getTime()) / 86400000);
}

function stockStatus(available, minimum) {
  if (available === 0 || available < minimum / 2) return { label: "Critical", className: "critical" };
  if (available < minimum) return { label: "Low stock", className: "low-stock" };
  return { label: "Sufficient", className: "sufficient" };
}

function statusClass(status) {
  return status.toLowerCase().replace(/\s+/g, "-");
}

const inventory = [
  { unitId: "BBU-24018", group: "O+", quantity: 12, availability: "Available", expiryDate: dateOffset(20) },
  { unitId: "BBU-24019", group: "O+", quantity: 3, availability: "Reserved", expiryDate: dateOffset(5) },
  { unitId: "BBU-24022", group: "A+", quantity: 8, availability: "Available", expiryDate: dateOffset(22) },
  { unitId: "BBU-24031", group: "B+", quantity: 6, availability: "Available", expiryDate: dateOffset(14) },
  { unitId: "BBU-24034", group: "AB+", quantity: 5, availability: "Available", expiryDate: dateOffset(2) },
  { unitId: "BBU-24041", group: "O−", quantity: 2, availability: "Available", expiryDate: dateOffset(6) },
  { unitId: "BBU-24043", group: "A−", quantity: 7, availability: "Available", expiryDate: dateOffset(27) },
  { unitId: "BBU-24045", group: "B−", quantity: 3, availability: "Reserved", expiryDate: dateOffset(4) },
  { unitId: "BBU-24048", group: "AB−", quantity: 2, availability: "Available", expiryDate: dateOffset(31) },
];

const requests = [
  { id: "REQ-1028", group: "O+", units: 4, status: "Pending", requestedAt: dateOffset(0) },
  { id: "REQ-1027", group: "A+", units: 2, status: "Approved", requestedAt: dateOffset(-1) },
  { id: "REQ-1026", group: "B+", units: 3, status: "Partially Approved", requestedAt: dateOffset(-2) },
  { id: "REQ-1025", group: "O−", units: 2, status: "Ready for Collection", requestedAt: dateOffset(-4) },
  { id: "REQ-1024", group: "AB+", units: 1, status: "Completed", requestedAt: dateOffset(-7) },
  { id: "REQ-1023", group: "B−", units: 2, status: "Rejected", requestedAt: dateOffset(-10) },
  { id: "REQ-1022", group: "A+", units: 1, status: "Completed", requestedAt: dateOffset(-18) },
  { id: "REQ-1021", group: "O+", units: 3, status: "Approved", requestedAt: dateOffset(-26) },
  { id: "REQ-1020", group: "A−", units: 2, status: "Pending", requestedAt: dateOffset(-33) },
  { id: "REQ-1019", group: "AB−", units: 1, status: "Completed", requestedAt: dateOffset(-42) },
];

const issuedEvents = [
  { group: "O+", units: 8, issuedAt: monthOffset(-5, 11) },
  { group: "A+", units: 4, issuedAt: monthOffset(-5, 22) },
  { group: "B+", units: 3, issuedAt: monthOffset(-4, 9) },
  { group: "O−", units: 2, issuedAt: monthOffset(-4, 20) },
  { group: "O+", units: 7, issuedAt: monthOffset(-3, 5) },
  { group: "AB+", units: 2, issuedAt: monthOffset(-3, 17) },
  { group: "A+", units: 6, issuedAt: monthOffset(-2, 8) },
  { group: "B−", units: 2, issuedAt: monthOffset(-2, 22) },
  { group: "O+", units: 5, issuedAt: monthOffset(-1, 7) },
  { group: "B+", units: 4, issuedAt: monthOffset(-1, 19) },
  { group: "A−", units: 3, issuedAt: monthOffset(0, 4) },
  { group: "AB+", units: 2, issuedAt: monthOffset(0, 12) },
];

const requestStatuses = ["Pending", "Approved", "Partially Approved", "Ready for Collection", "Rejected", "Completed"];

function downloadCsv(filename, sections) {
  const csvEscape = (value) => `"${String(value ?? "").replaceAll('"', '""')}"`;
  const lines = sections.flatMap(({ title, headers, rows }) => [
    csvEscape(title),
    headers.map(csvEscape).join(","),
    ...rows.map((row) => row.map(csvEscape).join(",")),
    "",
  ]);
  const blob = new Blob([`\uFEFF${lines.join("\r\n")}`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export default function Reports() {
  const today = localDateString(new Date());
  const reportStart = monthOffset(-5, 1);
  const [startDate, setStartDate] = useState(reportStart);
  const [endDate, setEndDate] = useState(today);
  const [groupFilter, setGroupFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dateError, setDateError] = useState("");

  const dateRangeValid = startDate <= endDate;
  const filteredInventory = useMemo(() => inventory.filter((unit) => groupFilter === "all" || unit.group === groupFilter), [groupFilter]);
  const stockByGroup = useMemo(() => bloodGroups
    .filter((group) => groupFilter === "all" || group === groupFilter)
    .map((group) => {
      const units = filteredInventory.filter((unit) => unit.group === group);
      const available = units.filter((unit) => unit.availability === "Available").reduce((sum, unit) => sum + unit.quantity, 0);
      const reserved = units.filter((unit) => unit.availability === "Reserved").reduce((sum, unit) => sum + unit.quantity, 0);
      return { group, available, reserved, minimum: minimumStock[group], status: stockStatus(available, minimumStock[group]) };
    }), [filteredInventory, groupFilter]);
  const lowStock = stockByGroup.filter((row) => row.available < row.minimum);
  const expiringUnits = useMemo(() => filteredInventory
    .filter((unit) => unit.availability === "Available" && unit.expiryDate >= startDate && unit.expiryDate <= endDate && daysUntil(unit.expiryDate) >= 0)
    .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate)), [filteredInventory, startDate, endDate]);
  const filteredRequests = useMemo(() => requests.filter((request) =>
    isWithinRange(request.requestedAt, startDate, endDate)
      && (groupFilter === "all" || request.group === groupFilter)
      && (statusFilter === "all" || request.status === statusFilter)), [startDate, endDate, groupFilter, statusFilter]);
  const requestsByStatus = requestStatuses
    .map((status) => ({ status, count: filteredRequests.filter((request) => request.status === status).length }))
    .filter((item) => statusFilter === "all" || item.status === statusFilter);
  const monthlyIssued = useMemo(() => Array.from({ length: 6 }, (_, index) => {
    const offset = index - 5;
    const key = monthOffset(offset, 1).slice(0, 7);
    const monthEvents = issuedEvents.filter((event) => {
      const isInRange = isWithinRange(event.issuedAt, startDate, endDate);
      const isInMonth = event.issuedAt.startsWith(key);
      const isInGroup = groupFilter === "all" || event.group === groupFilter;
      return isInRange && isInMonth && isInGroup;
    });
    return { key, label: monthName(monthOffset(offset, 1)), units: monthEvents.reduce((sum, event) => sum + event.units, 0) };
  }), [startDate, endDate, groupFilter]);
  const totalAvailable = stockByGroup.reduce((sum, row) => sum + row.available, 0);
  const totalExpiring = expiringUnits.reduce((sum, unit) => sum + unit.quantity, 0);
  const totalIssued = monthlyIssued.reduce((sum, month) => sum + month.units, 0);
  const maxIssued = Math.max(1, ...monthlyIssued.map((month) => month.units));

  function updateStartDate(event) {
    const value = event.target.value;
    setStartDate(value);
    setDateError(value && endDate && value > endDate ? "Start date must be on or before the end date." : "");
  }

  function updateEndDate(event) {
    const value = event.target.value;
    setEndDate(value);
    setDateError(startDate && value && startDate > value ? "End date must be on or after the start date." : "");
  }

  function handleDownload() {
    if (!dateRangeValid) {
      setDateError("Choose a valid date range before downloading the report.");
      return;
    }

    downloadCsv("smart-blood-bank-report.csv", [
      {
        title: "Available stock by blood group",
        headers: ["Blood Group", "Available Units", "Reserved Units", "Minimum Stock", "Status"],
        rows: stockByGroup.map((row) => [row.group, row.available, row.reserved, row.minimum, row.status.label]),
      },
      {
        title: "Low-stock report",
        headers: ["Blood Group", "Available Units", "Minimum Stock", "Status"],
        rows: lowStock.map((row) => [row.group, row.available, row.minimum, row.status.label]),
      },
      {
        title: "Expiring units in selected date range",
        headers: ["Unit ID", "Blood Group", "Quantity", "Expiry Date", "Days Remaining"],
        rows: expiringUnits.map((unit) => [unit.unitId, unit.group, unit.quantity, unit.expiryDate, daysUntil(unit.expiryDate)]),
      },
      {
        title: "Blood requests in selected date range",
        headers: ["Request ID", "Blood Group", "Units Requested", "Request Date", "Status"],
        rows: filteredRequests.map((request) => [request.id, request.group, request.units, request.requestedAt, request.status]),
      },
      {
        title: "Blood requests by status",
        headers: ["Status", "Request Count"],
        rows: requestsByStatus.map((row) => [row.status, row.count]),
      },
      {
        title: "Monthly issued units summary",
        headers: ["Month", "Units Issued"],
        rows: monthlyIssued.map((month) => [month.label, month.units]),
      },
    ]);
  }

  return (
    <div className="content-page reports-page">
      <div className="page-intro-row">
        <div><span className="section-kicker">OPERATIONAL INSIGHTS</span><h2>Reports</h2><p>Review sample inventory, expiry, request, and issued-unit summaries.</p></div>
        <div className="report-actions">
          <button type="button" className="button button-outline" onClick={handleDownload}><Icon name="download" size={16} /> Download CSV</button>
          <button type="button" className="button button-primary" onClick={() => window.print()}><Icon name="chart" size={16} /> Print Report</button>
        </div>
      </div>

      <section className="panel report-filter-panel" aria-label="Report filters">
        <div className="report-filter-heading"><div><h3>Report filters</h3><p>Date range applies to requests and issued units; stock and expiry reflect the selected blood group.</p></div><span className="sample-data-tag">SAMPLE DATA</span></div>
        <div className="report-filters">
          <label><span>Date from</span><input type="date" value={startDate} max={endDate || undefined} onChange={updateStartDate} /></label>
          <label><span>Date to</span><input type="date" value={endDate} min={startDate || undefined} onChange={updateEndDate} /></label>
          <label><span>Blood group</span><select value={groupFilter} onChange={(event) => setGroupFilter(event.target.value)}><option value="all">All blood groups</option>{bloodGroups.map((group) => <option key={group} value={group}>{group}</option>)}</select></label>
          <label><span>Request status</span><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="all">All statuses</option>{requestStatuses.map((status) => <option key={status}>{status}</option>)}</select></label>
        </div>
        {dateError && <p className="report-date-error" role="alert">{dateError}</p>}
      </section>

      <div className="report-period"><span className="period-dot" /> REPORT PERIOD <strong>{startDate ? formatDate(startDate) : "Any date"} – {endDate ? formatDate(endDate) : "Any date"}</strong><span className="period-spacer" /> SAMPLE DATA ONLY</div>

      <div className="metrics-grid inventory-metrics report-metrics">
        <DashboardCard label="Available stock" value={totalAvailable} note="Filtered blood groups" icon="drop" tone="red" />
        <DashboardCard label="Low-stock groups" value={lowStock.length} note="Below minimum stock" icon="grid" tone="amber" />
        <DashboardCard label="Expiring units" value={totalExpiring} note="In selected date range" icon="clock" tone="blue" />
        <DashboardCard label="Units issued" value={totalIssued} note="Across visible months" icon="chart" tone="green" />
      </div>

      <section className="panel report-section">
        <div className="report-section-heading"><div><h3>Available stock by blood group</h3><p>Available and reserved sample units compared with minimum targets.</p></div><span className="report-row-count">{stockByGroup.length} groups</span></div>
        <div className="table-scroll"><table className="data-table report-table">
          <thead><tr><th>BLOOD GROUP</th><th>AVAILABLE UNITS</th><th>RESERVED UNITS</th><th>MINIMUM REQUIRED</th><th>STATUS</th></tr></thead>
          <tbody>{stockByGroup.map((row) => <tr key={row.group}><td><span className="blood-chip large">{row.group}</span></td><td><strong>{row.available}</strong> units</td><td>{row.reserved} units</td><td>{row.minimum} units</td><td><span className={`stock-status ${row.status.className}`}><i />{row.status.label}</span></td></tr>)}</tbody>
        </table></div>
      </section>

      <div className="reports-grid report-details-grid">
        <section className="panel report-section">
          <div className="report-section-heading"><div><h3>Low-stock report</h3><p>Groups below the minimum required stock level.</p></div><span className="report-row-count warning-count">{lowStock.length} groups</span></div>
          <div className="table-scroll"><table className="data-table report-table">
            <thead><tr><th>BLOOD GROUP</th><th>AVAILABLE</th><th>MINIMUM</th><th>GAP</th><th>STATUS</th></tr></thead>
            <tbody>{lowStock.map((row) => <tr key={row.group}><td><span className="blood-chip">{row.group}</span></td><td>{row.available} units</td><td>{row.minimum} units</td><td className="report-gap">{Math.max(0, row.minimum - row.available)} units</td><td><span className={`stock-status ${row.status.className}`}><i />{row.status.label}</span></td></tr>)}
              {lowStock.length === 0 && <tr><td className="empty-row" colSpan="5">No groups are below minimum stock in this sample.</td></tr>}</tbody>
          </table></div>
        </section>

        <section className="panel report-section">
          <div className="report-section-heading"><div><h3>Expiring-units report</h3><p>Available units expiring within the selected dates.</p></div><span className="report-row-count expiry-count">{expiringUnits.length} records</span></div>
          <div className="table-scroll"><table className="data-table report-table expiring-report-table">
            <thead><tr><th>UNIT ID</th><th>GROUP</th><th>QUANTITY</th><th>EXPIRY DATE</th><th>DAYS LEFT</th></tr></thead>
            <tbody>{expiringUnits.map((unit) => <tr key={unit.unitId}><td className="mono-text">{unit.unitId}</td><td><span className="blood-chip">{unit.group}</span></td><td>{unit.quantity} units</td><td>{formatDate(unit.expiryDate)}</td><td><span className={`expiry-days-value ${daysUntil(unit.expiryDate) <= 3 ? "critical" : "warning"}`}>{daysUntil(unit.expiryDate)} days</span></td></tr>)}
              {expiringUnits.length === 0 && <tr><td className="empty-row" colSpan="5">No available units expire within these dates.</td></tr>}</tbody>
          </table></div>
        </section>
      </div>

      <div className="reports-grid report-details-grid">
        <section className="panel report-section">
          <div className="report-section-heading"><div><h3>Blood requests by status</h3><p>{filteredRequests.length} matching requests in the selected filters.</p></div><span className="report-row-count">{filteredRequests.length} requests</span></div>
          <div className="table-scroll"><table className="data-table report-table">
            <thead><tr><th>REQUEST STATUS</th><th>REQUEST COUNT</th><th>SHARE</th></tr></thead>
            <tbody>{filteredRequests.length === 0 ? <tr><td className="empty-row" colSpan="3">No requests match the selected date, group, and status filters.</td></tr> : requestsByStatus.map((item) => {
              const share = filteredRequests.length ? Math.round((item.count / filteredRequests.length) * 100) : 0;
              return <tr key={item.status}><td><span className={`status-pill ${statusClass(item.status)}`}>{item.status}</span></td><td><strong>{item.count}</strong></td><td><div className="status-share"><span><i style={{ width: `${share}%` }} /></span><small>{share}%</small></div></td></tr>;
            })}
              </tbody>
          </table></div>
        </section>

        <section className="panel report-section issued-summary">
          <div className="report-section-heading"><div><h3>Monthly issued blood units</h3><p>Sample units confirmed as issued by month.</p></div><span className="report-row-count">{totalIssued} units</span></div>
          <div className="issued-chart" role="img" aria-label={`Monthly issued sample units: ${monthlyIssued.map((month) => `${month.label}, ${month.units} units`).join("; ")}`}>
            {monthlyIssued.map((month) => <div className="issued-chart-row" key={month.key}><span>{month.label}</span><div className="issued-chart-track"><i style={{ width: `${month.units ? Math.max(4, (month.units / maxIssued) * 100) : 0}%` }} /></div><strong>{month.units}</strong></div>)}
          </div>
          <p className="issued-chart-note">Monthly totals follow the selected date range and blood-group filter.</p>
        </section>
      </div>

      <div className="safety-note"><Icon name="shield" size={18} /><p><strong>Report note:</strong> Figures are illustrative sample data and are not for clinical use. Blood compatibility, screening, and issue must be verified by authorized healthcare professionals.</p></div>
    </div>
  );
}
