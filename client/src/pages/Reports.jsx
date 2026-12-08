// Filterable reports for API-backed blood product inventory and requests.
import { useEffect, useMemo, useState } from "react";
import DashboardCard from "../components/DashboardCard.jsx";
import Icon from "../components/Icons.jsx";
import { getInventory, getProductStockSettings } from "../services/inventoryService.js";
import { getRequests } from "../services/requestService.js";
import { getAvailableInventoryQuantity } from "../utils/inventoryQuantities.js";

const productTypes = ["Whole Blood", "Red Blood Cells", "Platelets", "Plasma", "Cryoprecipitate"];
const bloodGroups = ["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"];
const storageStatuses = ["Available", "Reserved", "Issued", "Expired", "Discarded"];
const requestStatuses = [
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

function localDateString(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatDate(value) {
  return new Intl.DateTimeFormat("en", { month: "short", day: "2-digit", year: "numeric" })
    .format(new Date(`${value}T12:00:00`));
}

function statusClass(status) {
  return status.toLowerCase().replace(/\s+/g, "-");
}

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
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function matchesDateRange(value, startDate, endDate) {
  const date = value instanceof Date ? localDateString(value) : String(value).slice(0, 10);
  return (!startDate || date >= startDate) && (!endDate || date <= endDate);
}

function groupInventoryByProductAndGroup(items) {
  const groups = new Map();
  for (const item of items) {
    const key = `${item.productType}|${item.bloodGroup}|${item.unitOfMeasure}`;
    const group = groups.get(key) ?? {
      productType: item.productType,
      bloodGroup: item.bloodGroup,
      unitOfMeasure: item.unitOfMeasure,
      recordCount: 0,
      availableQuantity: 0,
    };
    group.recordCount += 1;
    group.availableQuantity += getAvailableInventoryQuantity(item);
    groups.set(key, group);
  }
  return [...groups.values()].sort((left, right) => (
    productTypes.indexOf(left.productType) - productTypes.indexOf(right.productType)
    || bloodGroups.indexOf(left.bloodGroup) - bloodGroups.indexOf(right.bloodGroup)
    || left.unitOfMeasure.localeCompare(right.unitOfMeasure)
  ));
}

function groupRequestsByProductType(items) {
  const groups = new Map();
  for (const request of items) {
    const key = `${request.productType}|${request.unitOfMeasure}`;
    const group = groups.get(key) ?? {
      productType: request.productType,
      unitOfMeasure: request.unitOfMeasure,
      requests: 0,
      quantityRequested: 0,
      quantityApproved: 0,
    };
    group.requests += 1;
    group.quantityRequested += request.quantityRequested;
    group.quantityApproved += request.quantityApproved;
    groups.set(key, group);
  }
  return [...groups.values()].sort((left, right) => (
    productTypes.indexOf(left.productType) - productTypes.indexOf(right.productType)
    || left.unitOfMeasure.localeCompare(right.unitOfMeasure)
  ));
}

export default function Reports() {
  const today = localDateString(new Date());
  const [inventory, setInventory] = useState([]);
  const [stockSettings, setStockSettings] = useState([]);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dataError, setDataError] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [groupFilter, setGroupFilter] = useState("all");
  const [storageStatusFilter, setStorageStatusFilter] = useState("all");
  const [requestStatusFilter, setRequestStatusFilter] = useState("all");
  const [dateError, setDateError] = useState("");
  const dateRangeValid = !startDate || !endDate || startDate <= endDate;

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      getInventory(controller.signal),
      getProductStockSettings(controller.signal),
      getRequests({}, controller.signal),
    ])
      .then(([inventoryItems, settings, requestResult]) => {
        setInventory(inventoryItems.map((item) => ({ ...item, bloodGroup: item.group })));
        setStockSettings(settings.map((setting) => ({ ...setting, bloodGroup: setting.group })));
        setRequests(requestResult.requests.map((request) => ({
          ...request,
          id: request._id,
          bloodGroup: request.bloodGroup,
          requestedAt: localDateString(new Date(request.createdAt)),
        })));
      })
      .catch((requestError) => {
        if (requestError.name !== "AbortError") setDataError(requestError.message || "Report data could not be loaded.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  const filteredInventory = useMemo(() => inventory.filter((item) => (
    (typeFilter === "all" || item.productType === typeFilter)
    && (groupFilter === "all" || item.bloodGroup === groupFilter)
  )), [inventory, typeFilter, groupFilter]);
  const availableStockRows = useMemo(() => groupInventoryByProductAndGroup(
    filteredInventory.filter((item) => getAvailableInventoryQuantity(item) > 0),
  ), [filteredInventory]);
  const lowStockRows = useMemo(() => stockSettings
    .filter((setting) => (typeFilter === "all" || setting.productType === typeFilter)
      && (groupFilter === "all" || setting.bloodGroup === groupFilter))
    .map((setting) => {
      const availableQuantity = inventory
        .filter((item) => item.productType === setting.productType
          && item.bloodGroup === setting.bloodGroup
          && item.unitOfMeasure === setting.unitOfMeasure)
        .reduce((total, item) => total + getAvailableInventoryQuantity(item), 0);
      return { ...setting, availableQuantity };
    })
    .filter((setting) => setting.availableQuantity < setting.minimumQuantity),
  [inventory, stockSettings, typeFilter, groupFilter]);
  const expiringProducts = useMemo(() => filteredInventory.filter((item) => (
    ["Available", "Reserved"].includes(item.storageStatus)
    && (storageStatusFilter === "all" || item.storageStatus === storageStatusFilter)
    && item.expiryDate >= today
    && matchesDateRange(item.expiryDate, startDate, endDate)
  )), [filteredInventory, storageStatusFilter, today, startDate, endDate]);
  const expiredOrDiscardedProducts = useMemo(() => filteredInventory.filter((item) => (
    (storageStatusFilter === "all" || item.storageStatus === storageStatusFilter)
    && (item.storageStatus === "Expired"
      || item.storageStatus === "Discarded"
      || item.expiryDate < today)
    && matchesDateRange(item.expiryDate, startDate, endDate)
  )), [filteredInventory, storageStatusFilter, today, startDate, endDate]);
  const filteredRequests = useMemo(() => requests.filter((request) => (
    matchesDateRange(request.requestedAt, startDate, endDate)
    && (typeFilter === "all" || request.productType === typeFilter)
    && (groupFilter === "all" || request.bloodGroup === groupFilter)
    && (requestStatusFilter === "all" || request.status === requestStatusFilter)
  )), [requests, startDate, endDate, typeFilter, groupFilter, requestStatusFilter]);
  const requestsByProductType = useMemo(() => groupRequestsByProductType(filteredRequests)
    .filter((item) => typeFilter === "all" || item.productType === typeFilter),
  [filteredRequests, typeFilter]);
  const issuedProducts = useMemo(() => filteredInventory
    .filter((item) => item.storageStatus === "Issued"),
  [filteredInventory]);
  const requestStatusRows = useMemo(() => requestStatuses
    .filter((status) => requestStatusFilter === "all" || status === requestStatusFilter)
    .map((status) => {
      const statusRequests = filteredRequests.filter((request) => request.status === status);
      return {
        status,
        requestCount: statusRequests.length,
        quantityRequested: statusRequests.reduce((total, request) => total + request.quantityRequested, 0),
        quantityApproved: statusRequests.reduce((total, request) => total + request.quantityApproved, 0),
      };
    }),
  [filteredRequests, requestStatusFilter]);
  const totalAvailable = availableStockRows.reduce((total, item) => total + item.availableQuantity, 0);
  const totalRequested = filteredRequests.reduce((total, request) => total + request.quantityRequested, 0);
  const labelDatesToReview = filteredInventory.filter((item) => !item.expiryVerified).length;
  const stockByProductTypeCount = new Set(availableStockRows.map((item) => item.productType)).size;
  const printFilterSummary = [
    `Date range: ${startDate ? formatDate(startDate) : "Any"} – ${endDate ? formatDate(endDate) : "Any"}`,
    `Product type: ${typeFilter === "all" ? "All" : typeFilter}`,
    `Blood group: ${groupFilter === "all" ? "All" : groupFilter}`,
    `Storage status: ${storageStatusFilter === "all" ? "All" : storageStatusFilter}`,
    `Request status: ${requestStatusFilter === "all" ? "All" : requestStatusFilter}`,
  ].join(" · ");

  function handleFilterChange(setter) {
    return (event) => {
      setter(event.target.value);
      setDateError("");
    };
  }

  function handleDownload() {
    if (!dateRangeValid) {
      setDateError("Choose a valid date range before exporting the reports.");
      return;
    }

    setDateError("");
    downloadCsv("blood-product-reports.csv", [
      {
        title: "Available stock by product type and blood group",
        headers: ["Product Type", "Blood Group", "Unit of Measure", "Inventory Records", "Available Quantity"],
        rows: availableStockRows.map((item) => [item.productType, item.bloodGroup, item.unitOfMeasure, item.recordCount, item.availableQuantity]),
      },
      {
        title: "Low-stock report (configured minimums)",
        headers: ["Product Type", "Blood Group", "Unit of Measure", "Available Quantity", "Minimum Quantity", "Warning Quantity"],
        rows: lowStockRows.map((item) => [item.productType, item.bloodGroup, item.unitOfMeasure, item.availableQuantity, item.minimumQuantity, item.warningQuantity]),
      },
      {
        title: "Expiring products (recorded label dates)",
        headers: ["Product Unit ID", "Product Type", "Blood Group", "Quantity", "Unit of Measure", "Label Expiry Date", "Storage Status", "Label Verified"],
        rows: expiringProducts.map((item) => [item.unitId, item.productType, item.bloodGroup, item.quantity, item.unitOfMeasure, item.expiryDate, item.storageStatus, item.expiryVerified ? "Yes" : "No"]),
      },
      {
        title: "Expired and discarded products",
        headers: ["Product Unit ID", "Product Type", "Blood Group", "Quantity", "Unit of Measure", "Label Expiry Date", "Storage Status", "Review Note"],
        rows: expiredOrDiscardedProducts.map((item) => [
          item.unitId,
          item.productType,
          item.bloodGroup,
          item.quantity,
          item.unitOfMeasure,
          item.expiryDate,
          item.storageStatus,
          item.storageStatus === "Discarded" ? "Marked discarded" : item.storageStatus === "Expired" ? "Marked expired" : "Recorded label date is past; verify",
        ]),
      },
      {
        title: "Requested versus approved quantities by product type",
        headers: ["Product Type", "Unit of Measure", "Request Count", "Quantity Requested", "Quantity Approved"],
        rows: requestsByProductType.map((item) => [item.productType, item.unitOfMeasure, item.requests, item.quantityRequested, item.quantityApproved]),
      },
      {
        title: "Inventory records marked issued",
        headers: ["Product Unit ID", "Product Type", "Blood Group", "Quantity", "Unit of Measure"],
        rows: issuedProducts.map((item) => [item.unitId, item.productType, item.bloodGroup, item.quantity, item.unitOfMeasure]),
      },
      {
        title: "Request status report",
        headers: ["Request Status", "Request Count", "Quantity Requested", "Quantity Approved"],
        rows: requestStatusRows.map((item) => [item.status, item.requestCount, item.quantityRequested, item.quantityApproved]),
      },
    ]);
  }

  function handlePrint() {
    if (!dateRangeValid) {
      setDateError("Choose a valid date range before printing the reports.");
      return;
    }
    setDateError("");
    window.print();
  }

  return (
    <div className="content-page reports-page">
      <div className="page-intro-row">
        <div><span className="section-kicker">OPERATIONAL INSIGHTS</span><h2>Blood product reports</h2><p>Review saved product stock, recorded label dates, and request outcomes.</p></div>
        <div className="report-actions">
          <button type="button" className="button button-outline" onClick={handleDownload}><Icon name="download" size={16} /> Export CSV</button>
          <button type="button" className="button button-primary" onClick={handlePrint}><Icon name="chart" size={16} /> Print Reports</button>
        </div>
      </div>

      {dataError && <p className="report-date-error" role="alert">{dataError}</p>}
      {loading && <p className="report-print-summary" role="status">Loading report data…</p>}
      <section className="panel report-filter-panel" aria-label="Report filters">
        <div className="report-filter-heading">
          <div><h3>Report filters</h3><p>Product and blood group apply across reports. Storage status filters expiry reports; request status filters request reports. Date range uses label expiry and request dates. Stock and low-stock reflect saved inventory and settings.</p></div>
          <span className="sample-data-tag">LIVE DATA</span>
        </div>
        <div className="report-filters">
          <label><span>From date</span><input type="date" value={startDate} max={endDate || undefined} onChange={handleFilterChange(setStartDate)} /></label>
          <label><span>To date</span><input type="date" value={endDate} min={startDate || undefined} onChange={handleFilterChange(setEndDate)} /></label>
          <label><span>Product type</span><select value={typeFilter} onChange={handleFilterChange(setTypeFilter)}><option value="all">All product types</option>{productTypes.map((type) => <option key={type}>{type}</option>)}</select></label>
          <label><span>Blood group</span><select value={groupFilter} onChange={handleFilterChange(setGroupFilter)}><option value="all">All blood groups</option>{bloodGroups.map((group) => <option key={group}>{group}</option>)}</select></label>
          <label><span>Storage status</span><select value={storageStatusFilter} onChange={handleFilterChange(setStorageStatusFilter)}><option value="all">All storage statuses</option>{storageStatuses.map((status) => <option key={status}>{status}</option>)}</select></label>
          <label><span>Request status</span><select value={requestStatusFilter} onChange={handleFilterChange(setRequestStatusFilter)}><option value="all">All request statuses</option>{requestStatuses.map((status) => <option key={status}>{status}</option>)}</select></label>
        </div>
        <p className="report-print-summary">{printFilterSummary}</p>
        {dateError && <p className="report-date-error" role="alert">{dateError}</p>}
      </section>

      <div className="metrics-grid inventory-metrics report-metrics">
        <DashboardCard label="Available product units" value={totalAvailable} note="Filtered product and group" icon="drop" tone="red" />
        <DashboardCard label="Product types in stock" value={stockByProductTypeCount} note="Of five supported types" icon="grid" tone="amber" />
        <DashboardCard label="Label dates to verify" value={labelDatesToReview} note="Authorized staff review required" icon="clock" tone="blue" />
        <DashboardCard label="Product units requested" value={totalRequested} note="Within selected request filters" icon="inbox" tone="green" />
      </div>

      <section className="panel report-section">
        <div className="report-section-heading"><div><h3>Available stock by product type and blood group</h3><p>Quantities reflect records marked Available; different units of measure are kept separate.</p></div><span className="report-row-count">{availableStockRows.length} combinations</span></div>
        <div className="table-scroll"><table className="data-table report-table">
          <thead><tr><th>PRODUCT TYPE</th><th>BLOOD GROUP</th><th>UNIT OF MEASURE</th><th>INVENTORY RECORDS</th><th>AVAILABLE QUANTITY</th></tr></thead>
          <tbody>{availableStockRows.map((item) => <tr key={`${item.productType}-${item.bloodGroup}-${item.unitOfMeasure}`}><td>{item.productType}</td><td><span className="blood-chip">{item.bloodGroup}</span></td><td>{item.unitOfMeasure}</td><td>{item.recordCount}</td><td><strong>{item.availableQuantity}</strong></td></tr>)}
            {availableStockRows.length === 0 && <tr><td className="empty-row" colSpan="5">No available stock matches the selected product and blood group.</td></tr>}</tbody>
        </table></div>
      </section>

      <section className="panel report-section">
        <div className="report-section-heading"><div><h3>Low-stock report</h3><p>Compares Available quantity with each editable minimum configured by product, group, and unit.</p></div><span className="report-row-count warning-count">{lowStockRows.length} below minimum</span></div>
        <div className="table-scroll"><table className="data-table report-table">
          <thead><tr><th>PRODUCT TYPE</th><th>BLOOD GROUP</th><th>UNIT OF MEASURE</th><th>AVAILABLE QUANTITY</th><th>MINIMUM QUANTITY</th><th>WARNING QUANTITY</th></tr></thead>
          <tbody>{lowStockRows.map((item) => <tr key={`${item.productType}-${item.bloodGroup}-${item.unitOfMeasure}`}><td>{item.productType}</td><td><span className="blood-chip">{item.bloodGroup}</span></td><td>{item.unitOfMeasure}</td><td><strong className="report-gap">{item.availableQuantity}</strong></td><td>{item.minimumQuantity}</td><td>{item.warningQuantity}</td></tr>)}
            {lowStockRows.length === 0 && <tr><td className="empty-row" colSpan="6">No configured combinations are below their minimum quantity.</td></tr>}</tbody>
        </table></div>
      </section>

      <section className="panel report-section">
        <div className="report-section-heading"><div><h3>Expiring products</h3><p>Upcoming label dates for Available or Reserved records; verify dates against the physical label.</p></div><span className="report-row-count expiry-count">{expiringProducts.length} records</span></div>
        <div className="table-scroll"><table className="data-table report-table expiring-report-table">
          <thead><tr><th>PRODUCT UNIT ID</th><th>PRODUCT TYPE</th><th>BLOOD GROUP</th><th>QUANTITY</th><th>UNIT OF MEASURE</th><th>LABEL EXPIRY DATE</th><th>STORAGE STATUS</th><th>LABEL REVIEW</th></tr></thead>
          <tbody>{expiringProducts.map((item) => <tr key={item.unitId}><td className="mono-text">{item.unitId}</td><td>{item.productType}</td><td><span className="blood-chip">{item.bloodGroup}</span></td><td>{item.quantity}</td><td>{item.unitOfMeasure}</td><td>{formatDate(item.expiryDate)}</td><td>{item.storageStatus}</td><td>{item.expiryVerified ? "Verified" : "Needs review"}</td></tr>)}
            {expiringProducts.length === 0 && <tr><td className="empty-row" colSpan="8">No upcoming label dates match the selected filters.</td></tr>}</tbody>
        </table></div>
      </section>

      <section className="panel report-section">
        <div className="report-section-heading"><div><h3>Expired and discarded products</h3><p>Includes records marked Expired or Discarded and records with past label dates; no status is changed automatically.</p></div><span className="report-row-count">{expiredOrDiscardedProducts.length} records</span></div>
        <div className="table-scroll"><table className="data-table report-table expiring-report-table">
          <thead><tr><th>PRODUCT UNIT ID</th><th>PRODUCT TYPE</th><th>BLOOD GROUP</th><th>QUANTITY</th><th>UNIT OF MEASURE</th><th>LABEL EXPIRY DATE</th><th>STORAGE STATUS</th><th>REVIEW NOTE</th></tr></thead>
          <tbody>{expiredOrDiscardedProducts.map((item) => {
            const reviewNote = item.storageStatus === "Discarded"
              ? "Marked discarded"
              : item.storageStatus === "Expired"
                ? "Marked expired"
                : "Past label date; verify";
            return <tr key={item.unitId}><td className="mono-text">{item.unitId}</td><td>{item.productType}</td><td><span className="blood-chip">{item.bloodGroup}</span></td><td>{item.quantity}</td><td>{item.unitOfMeasure}</td><td>{formatDate(item.expiryDate)}</td><td>{item.storageStatus}</td><td>{reviewNote}</td></tr>;
          })}
            {expiredOrDiscardedProducts.length === 0 && <tr><td className="empty-row" colSpan="8">No expired or discarded records match the selected filters.</td></tr>}</tbody>
        </table></div>
      </section>

      <section className="panel report-section">
        <div className="report-section-heading"><div><h3>Requested versus approved quantities by product type</h3><p>Operational totals in the selected request filters; different units of measure are kept separate.</p></div><span className="report-row-count">{filteredRequests.length} requests</span></div>
        <div className="table-scroll"><table className="data-table report-table">
          <thead><tr><th>PRODUCT TYPE</th><th>UNIT OF MEASURE</th><th>REQUEST COUNT</th><th>QUANTITY REQUESTED</th><th>QUANTITY APPROVED</th></tr></thead>
          <tbody>{requestsByProductType.map((item) => <tr key={item.productType}><td>{item.productType}</td><td>{item.unitOfMeasure}</td><td>{item.requests}</td><td>{item.quantityRequested}</td><td><strong>{item.quantityApproved}</strong></td></tr>)}
            {requestsByProductType.length === 0 && <tr><td className="empty-row" colSpan="5">No requests match the selected filters.</td></tr>}</tbody>
        </table></div>
      </section>

      <section className="panel report-section">
        <div className="report-section-heading"><div><h3>Inventory records marked issued</h3><p>Current inventory records marked Issued. This backend does not expose a separate allocation history.</p></div><span className="report-row-count">{issuedProducts.length} records</span></div>
        <div className="table-scroll"><table className="data-table report-table">
          <thead><tr><th>PRODUCT UNIT ID</th><th>PRODUCT TYPE</th><th>BLOOD GROUP</th><th>QUANTITY</th><th>UNIT OF MEASURE</th></tr></thead>
          <tbody>{issuedProducts.map((item) => <tr key={item._id}><td className="mono-text">{item.unitId}</td><td>{item.productType}</td><td><span className="blood-chip">{item.bloodGroup}</span></td><td>{item.quantity}</td><td>{item.unitOfMeasure}</td></tr>)}
            {!loading && issuedProducts.length === 0 && <tr><td className="empty-row" colSpan="5">No inventory records are marked Issued.</td></tr>}</tbody>
        </table></div>
      </section>

      <section className="panel report-section">
        <div className="report-section-heading"><div><h3>Request status report</h3><p>Counts and quantities for the selected request date, product, group, and status filters.</p></div><span className="report-row-count">{filteredRequests.length} requests</span></div>
        <div className="table-scroll"><table className="data-table report-table">
          <thead><tr><th>REQUEST STATUS</th><th>REQUEST COUNT</th><th>QUANTITY REQUESTED</th><th>QUANTITY APPROVED</th></tr></thead>
          <tbody>{requestStatusRows.map((item) => <tr key={item.status}><td><span className={`status-pill ${statusClass(item.status)}`}>{item.status}</span></td><td>{item.requestCount}</td><td>{item.quantityRequested}</td><td><strong>{item.quantityApproved}</strong></td></tr>)}</tbody>
        </table></div>
      </section>

      <div className="safety-note"><Icon name="shield" size={18} /><p><strong>Professional verification required.</strong> Reports show inventory and request data only. Expiry information must be verified against the physical label and blood-bank procedure before issue. Product issue, compatibility testing, screening, storage, and transfusion decisions require authorized healthcare professionals.</p></div>
    </div>
  );
}
