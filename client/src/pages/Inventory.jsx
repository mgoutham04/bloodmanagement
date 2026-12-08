// Blood product inventory workspace with searchable, filterable records and API-backed CRUD.
import { useEffect, useMemo, useState } from "react";
import DashboardCard from "../components/DashboardCard.jsx";
import Icon from "../components/Icons.jsx";
import {
  createInventoryItem,
  deleteInventoryItem,
  deleteProductStockSetting,
  getInventory,
  getProductStockSettings,
  saveProductStockSetting,
  updateInventoryItem,
} from "../services/inventoryService.js";

const productTypes = ["Whole Blood", "Red Blood Cells", "Platelets", "Plasma", "Cryoprecipitate"];
const unitsOfMeasure = ["Unit", "Bag", "Pack"];
const storageStatuses = ["Available", "Reserved", "Issued", "Expired", "Discarded"];
const testStatuses = ["Pending Verification", "Verified", "Hold"];
const expiryStatuses = ["Expired", "Expiring within 7 days", "More than 7 days left"];
const bloodGroups = ["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"];
const emptyForm = {
  unitCode: "",
  productType: "",
  group: "",
  quantity: "",
  unitOfMeasure: "Unit",
  collectionDate: "",
  processingDate: "",
  expiryDate: "",
  expiryVerified: false,
  storageLocation: "",
  storageStatus: "Available",
  testStatus: "Pending Verification",
  notes: "",
};
const emptyStockSetting = {
  productType: "",
  group: "",
  minimumQuantity: "",
  warningQuantity: "",
  unitOfMeasure: "Unit",
};

function formatDate(dateString) {
  if (!dateString) return "—";
  return new Intl.DateTimeFormat("en", { month: "short", day: "2-digit", year: "numeric" })
    .format(new Date(`${dateString}T00:00:00`));
}

function getDaysRemaining(expiryDate) {
  if (!expiryDate) return null;
  const [year, month, day] = expiryDate.split("-").map(Number);
  const expiry = Date.UTC(year, month - 1, day);
  const today = new Date();
  const todayDate = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((expiry - todayDate) / 86400000);
}

function getExpiryStatus(expiryDate) {
  const daysRemaining = getDaysRemaining(expiryDate);
  if (daysRemaining < 0) return "Expired";
  if (daysRemaining <= 7) return "Expiring within 7 days";
  return "More than 7 days left";
}

function getProductBadgeStyle(productType) {
  const styles = {
    "Whole Blood": { icon: "drop", className: "product-type-whole" },
    "Red Blood Cells": { icon: "grid", className: "product-type-red-cells" },
    Platelets: { icon: "chart", className: "product-type-platelets" },
    Plasma: { icon: "inbox", className: "product-type-plasma" },
    Cryoprecipitate: { icon: "shield", className: "product-type-cryo" },
  };
  return styles[productType] ?? { icon: "grid", className: "" };
}

function validateForm(form, items, editingId) {
  const errors = {};
  const unitCode = form.unitCode.trim().toUpperCase();
  if (!unitCode) {
    errors.unitCode = "Enter the product unit code.";
  } else if (items.some((item) => item.unitCode.toUpperCase() === unitCode && item._id !== editingId)) {
    errors.unitCode = "This unit code is already in use.";
  }
  if (!form.productType) errors.productType = "Select a blood product type.";
  if (!form.group) errors.group = "Select a blood group.";
  if (!form.quantity || !Number.isInteger(Number(form.quantity)) || Number(form.quantity) <= 0) {
    errors.quantity = "Quantity must be a whole number greater than zero.";
  }
  if (!form.collectionDate) errors.collectionDate = "Enter the collection date.";
  if (!form.unitOfMeasure) errors.unitOfMeasure = "Select a unit of measure.";
  if (!form.expiryDate) errors.expiryDate = "Enter the expiry date shown on the product label.";
  if (!form.storageLocation.trim()) errors.storageLocation = "Enter the storage location.";
  return errors;
}

function getStockAlert(setting, items) {
  const availableQuantity = items
    .filter((item) => item.productType === setting.productType
      && item.group === setting.group
      && item.unitOfMeasure === setting.unitOfMeasure
      && item.storageStatus === "Available")
    .reduce((total, item) => total + item.quantity, 0);
  if (availableQuantity < Number(setting.minimumQuantity)) return { availableQuantity, label: "Below minimum", className: "critical" };
  if (availableQuantity < Number(setting.warningQuantity)) return { availableQuantity, label: "Warning", className: "low-stock" };
  return { availableQuantity, label: "Within configured levels", className: "sufficient" };
}

export default function Inventory() {
  const [items, setItems] = useState([]);
  const [stockSettings, setStockSettings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [dataError, setDataError] = useState("");
  const [saving, setSaving] = useState(false);
  const [stockSettingForm, setStockSettingForm] = useState(emptyStockSetting);
  const [editingSettingId, setEditingSettingId] = useState(null);
  const [stockSettingError, setStockSettingError] = useState("");
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [groupFilter, setGroupFilter] = useState("all");
  const [storageStatusFilter, setStorageStatusFilter] = useState("all");
  const [testStatusFilter, setTestStatusFilter] = useState("all");
  const [expiryStatusFilter, setExpiryStatusFilter] = useState("all");
  const [expiryFrom, setExpiryFrom] = useState("");
  const [expiryTo, setExpiryTo] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [errors, setErrors] = useState({});
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [notice, setNotice] = useState("");

  async function refreshData(signal) {
    setLoading(true);
    setDataError("");
    try {
      const [inventory, settings] = await Promise.all([
        getInventory(signal),
        getProductStockSettings(signal),
      ]);
      setItems(inventory);
      setStockSettings(settings);
      return true;
    } catch (error) {
      if (error.name !== "AbortError") setDataError(error.message || "Inventory data could not be loaded.");
      return false;
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    refreshData(controller.signal);
    return () => controller.abort();
  }, []);

  const visibleItems = useMemo(() => items.filter((item) => {
    const matchesQuery = item.unitCode.toLowerCase().includes(query.trim().toLowerCase());
    const matchesType = typeFilter === "all" || item.productType === typeFilter;
    const matchesGroup = groupFilter === "all" || item.group === groupFilter;
    const matchesStorageStatus = storageStatusFilter === "all" || item.storageStatus === storageStatusFilter;
    const matchesTestStatus = testStatusFilter === "all" || item.testStatus === testStatusFilter;
    const matchesExpiryStatus = expiryStatusFilter === "all" || getExpiryStatus(item.expiryDate) === expiryStatusFilter;
    const matchesExpiryFrom = !expiryFrom || item.expiryDate >= expiryFrom;
    const matchesExpiryTo = !expiryTo || item.expiryDate <= expiryTo;
    return matchesQuery && matchesType && matchesGroup && matchesStorageStatus
      && matchesTestStatus && matchesExpiryStatus && matchesExpiryFrom && matchesExpiryTo;
  }), [items, query, typeFilter, groupFilter, storageStatusFilter, testStatusFilter, expiryStatusFilter, expiryFrom, expiryTo]);

  function openAddForm() {
    setEditingId(null);
    setForm(emptyForm);
    setErrors({});
    setNotice("");
    setFormOpen(true);
  }

  function openEditForm(item) {
    setEditingId(item._id);
    setForm({
      unitCode: item.unitCode,
      productType: item.productType,
      group: item.group,
      quantity: String(item.quantity),
      collectionDate: item.collectionDate,
      expiryDate: item.expiryDate,
      expiryVerified: item.expiryVerified,
      unitOfMeasure: item.unitOfMeasure,
      processingDate: item.processingDate,
      storageLocation: item.storageLocation,
      storageStatus: item.storageStatus,
      testStatus: item.testStatus,
      notes: item.notes,
    });
    setErrors({});
    setNotice("");
    setFormOpen(true);
  }

  function closeForm() {
    setFormOpen(false);
    setEditingId(null);
    setErrors({});
  }

  function updateForm(event) {
    const { name, value, type, checked } = event.target;
    setForm((current) => ({ ...current, [name]: type === "checkbox" ? checked : value }));
    setErrors((current) => ({ ...current, [name]: "" }));
  }

  async function saveUnit(event) {
    event.preventDefault();
    if (saving) return;
    const nextErrors = validateForm(form, items, editingId);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const unit = {
      ...form,
      unitCode: form.unitCode.trim().toUpperCase(),
      quantity: Number(form.quantity),
      storageLocation: form.storageLocation.trim(),
      notes: form.notes.trim(),
    };

    setSaving(true);
    setDataError("");
    try {
      if (editingId) await updateInventoryItem(editingId, unit);
      else await createInventoryItem(unit);
      closeForm();
      setNotice(`${unit.unitCode} ${editingId ? "updated" : "added"} successfully.`);
      await refreshData();
    } catch (error) {
      setDataError(error.message || "The product unit could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setSaving(true);
    setDataError("");
    try {
      await deleteInventoryItem(deleteTarget._id);
      setNotice(`${deleteTarget.unitCode} deleted successfully.`);
      setDeleteTarget(null);
      await refreshData();
    } catch (error) {
      setDataError(error.message || "The product unit could not be deleted.");
    } finally {
      setSaving(false);
    }
  }

  function updateStockSettingForm(event) {
    const { name, value } = event.target;
    setStockSettingForm((current) => ({ ...current, [name]: value }));
    setStockSettingError("");
  }

  function editStockSetting(setting) {
    setEditingSettingId(setting.id);
    setStockSettingForm({
      productType: setting.productType,
      group: setting.group,
      minimumQuantity: String(setting.minimumQuantity),
      warningQuantity: String(setting.warningQuantity),
      unitOfMeasure: setting.unitOfMeasure,
    });
    setStockSettingError("");
  }

  function resetStockSettingForm() {
    setEditingSettingId(null);
    setStockSettingForm(emptyStockSetting);
    setStockSettingError("");
  }

  async function saveStockSetting(event) {
    event.preventDefault();
    if (saving) return;
    const minimumQuantity = Number(stockSettingForm.minimumQuantity);
    const warningQuantity = Number(stockSettingForm.warningQuantity);
    if (!stockSettingForm.productType || !stockSettingForm.group || !stockSettingForm.unitOfMeasure
      || stockSettingForm.minimumQuantity === "" || stockSettingForm.warningQuantity === ""
      || !Number.isFinite(minimumQuantity) || !Number.isFinite(warningQuantity)
      || minimumQuantity < 0 || warningQuantity < minimumQuantity) {
      setStockSettingError("Enter a product type, blood group, unit, and non-negative quantities. Warning quantity must be at least the minimum.");
      return;
    }
    const duplicate = stockSettings.some((setting) => setting.productType === stockSettingForm.productType
      && setting.group === stockSettingForm.group && setting.id !== editingSettingId);
    if (duplicate) {
      setStockSettingError("A setting already exists for this product type and blood group. Edit that setting instead.");
      return;
    }

    setSaving(true);
    setDataError("");
    try {
      await saveProductStockSetting({ ...stockSettingForm, minimumQuantity, warningQuantity });
      setNotice(`${stockSettingForm.productType} · ${stockSettingForm.group} stock thresholds saved.`);
      resetStockSettingForm();
      await refreshData();
    } catch (error) {
      setStockSettingError(error.message || "Stock thresholds could not be saved.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteStockSetting(setting) {
    setSaving(true);
    setDataError("");
    try {
      await deleteProductStockSetting(setting.id);
      if (editingSettingId === setting.id) resetStockSettingForm();
      setNotice(`${setting.productType} · ${setting.group} stock setting deleted.`);
      await refreshData();
    } catch (error) {
      setDataError(error.message || "The stock setting could not be deleted.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="content-page">
      <div className="page-intro-row">
        <div><span className="section-kicker">INVENTORY MANAGEMENT</span><h2>Blood Product Inventory</h2><p>Review and manage product units, label dates, and inventory statuses.</p></div>
        <button type="button" className="button button-primary" onClick={openAddForm} disabled={loading}><Icon name="plus" size={17} /> Add Product Unit</button>
      </div>

      {dataError && <p className="report-date-error" role="alert">{dataError}</p>}
      {notice && <div className="inventory-notice" role="status">{notice}<button type="button" aria-label="Dismiss message" onClick={() => setNotice("")}>×</button></div>}
      <div className="metrics-grid inventory-metrics">
        <DashboardCard label="Inventory records" value={items.length} note="Quantities shown with their unit of measure" icon="drop" tone="red" />
        <DashboardCard label="Product types" value={new Set(items.map((item) => item.productType)).size} note="Types represented in the list" icon="grid" tone="blue" />
        <DashboardCard label="Label dates to review" value={items.filter((item) => !item.expiryVerified).length} note="Authorized staff review required" icon="clock" tone="amber" />
        <DashboardCard label="Available status" value={items.filter((item) => item.storageStatus === "Available").length} note="Records marked available" icon="shield" tone="green" />
      </div>

      <section className="panel inventory-table-panel inventory-main-panel" aria-labelledby="inventory-list-title">
        <div className="inventory-list-heading">
          <div><h3 id="inventory-list-title">Product units</h3><p>Filter and review product units saved to your blood bank inventory.</p></div>
          <span className="inventory-result-count" role="status">{visibleItems.length} of {items.length} records</span>
        </div>
        <div className="inventory-filter-grid" role="group" aria-label="Filter blood product inventory">
          <label className="inventory-filter-field inventory-search-filter" htmlFor="inventory-unit-search">
            <span>Search by unit code</span>
            <span className="inventory-search-control"><Icon name="search" size={17} /><input id="inventory-unit-search" type="search" placeholder="e.g. RBC-2026-0001" value={query} onChange={(event) => setQuery(event.target.value)} /></span>
          </label>
          <label className="inventory-filter-field" htmlFor="inventory-product-filter">
            <span>Product type</span>
            <select id="inventory-product-filter" value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}><option value="all">All product types</option>{productTypes.map((type) => <option key={type}>{type}</option>)}</select>
          </label>
          <label className="inventory-filter-field" htmlFor="inventory-group-filter">
            <span>Blood group</span>
            <select id="inventory-group-filter" value={groupFilter} onChange={(event) => setGroupFilter(event.target.value)}><option value="all">All groups</option>{bloodGroups.map((group) => <option key={group} value={group}>{group}</option>)}</select>
          </label>
          <label className="inventory-filter-field" htmlFor="inventory-storage-filter">
            <span>Storage status</span>
            <select id="inventory-storage-filter" value={storageStatusFilter} onChange={(event) => setStorageStatusFilter(event.target.value)}><option value="all">All statuses</option>{storageStatuses.map((status) => <option key={status}>{status}</option>)}</select>
          </label>
          <label className="inventory-filter-field" htmlFor="inventory-test-filter">
            <span>Test status</span>
            <select id="inventory-test-filter" value={testStatusFilter} onChange={(event) => setTestStatusFilter(event.target.value)}><option value="all">All test statuses</option>{testStatuses.map((status) => <option key={status}>{status}</option>)}</select>
          </label>
          <label className="inventory-filter-field" htmlFor="inventory-expiry-status-filter">
            <span>Expiry status</span>
            <select id="inventory-expiry-status-filter" value={expiryStatusFilter} onChange={(event) => setExpiryStatusFilter(event.target.value)}>
              <option value="all">All expiry statuses</option>{expiryStatuses.map((status) => <option key={status}>{status}</option>)}
            </select>
          </label>
          <label className="inventory-filter-field" htmlFor="inventory-expiry-from">
            <span>Expiry date from</span>
            <input id="inventory-expiry-from" type="date" value={expiryFrom} onChange={(event) => setExpiryFrom(event.target.value)} />
          </label>
          <label className="inventory-filter-field" htmlFor="inventory-expiry-to">
            <span>Expiry date to</span>
            <input id="inventory-expiry-to" type="date" value={expiryTo} onChange={(event) => setExpiryTo(event.target.value)} />
          </label>
          <button type="button" className="button button-outline inventory-filter-reset" onClick={() => {
            setQuery("");
            setTypeFilter("all");
            setGroupFilter("all");
            setStorageStatusFilter("all");
            setTestStatusFilter("all");
            setExpiryStatusFilter("all");
            setExpiryFrom("");
            setExpiryTo("");
          }}>Reset filters</button>
        </div>
        <div className="table-scroll" role="region" aria-label="Scrollable blood product inventory table" tabIndex={0}>
          <table className="data-table inventory-table full-inventory-table" aria-label="Blood product inventory records">
            <thead><tr><th>UNIT CODE</th><th>PRODUCT TYPE</th><th>BLOOD GROUP</th><th>QUANTITY</th><th>UNIT OF MEASURE</th><th>COLLECTION DATE</th><th>EXPIRY DATE</th><th>DAYS REMAINING</th><th>STORAGE LOCATION</th><th>STATUS</th><th>ACTIONS</th></tr></thead>
            <tbody>
              {visibleItems.map((item) => {
                const badge = getProductBadgeStyle(item.productType);
                const daysRemaining = getDaysRemaining(item.expiryDate);
                const testStatusClass = item.testStatus === "Pending Verification" ? "pending" : item.testStatus.toLowerCase();
                return (
                  <tr key={item.unitCode}>
                    <td className="mono-text">{item.unitCode}</td>
                    <td><span className={`product-type-badge ${badge.className}`}><Icon name={badge.icon} size={15} /><span>{item.productType}</span></span></td>
                    <td><span className="blood-chip large">{item.group}</span></td>
                    <td><strong>{item.quantity}</strong></td>
                    <td>{item.unitOfMeasure}</td>
                    <td>{formatDate(item.collectionDate)}</td>
                    <td>{formatDate(item.expiryDate)}</td>
                    <td><span className="days-remaining-value" aria-label={`${daysRemaining} days from today to the label expiry date`}>{daysRemaining}</span></td>
                    <td>{item.storageLocation}</td>
                    <td><div className="inventory-status-stack"><span className={`storage-status-label storage-status-${item.storageStatus.toLowerCase()}`}>{item.storageStatus}</span><span className={`test-status-label test-status-${testStatusClass}`}>Test: {item.testStatus}</span></div></td>
                    <td><div className="inventory-actions"><button type="button" className="edit-action" aria-label={`Edit ${item.unitCode}`} onClick={() => openEditForm(item)}>Edit</button><button type="button" className="delete-action" aria-label={`Delete ${item.unitCode}`} onClick={() => setDeleteTarget(item)}>Delete</button></div></td>
                  </tr>
                );
              })}
              {loading && <tr><td className="empty-row" colSpan="11">Loading inventory…</td></tr>}
              {!loading && visibleItems.length === 0 && <tr><td className="empty-row" colSpan="11">{items.length === 0 ? "No inventory records yet. Add a product unit to get started." : "No blood product records match the selected search and filters."}</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="inventory-reference-note">Days Remaining is a calendar-day difference from the recorded label date for reference only. It does not determine expiry eligibility or product suitability.</p>
        <div className="table-foot"><span>{loading ? "Loading inventory" : `${visibleItems.length} matching records`}</span><span>Changes are saved to the connected database</span></div>
      </section>

      <section className="panel inventory-table-panel stock-settings-panel">
        <div className="table-toolbar">
          <div><h3>Minimum stock alert settings</h3><p>Configure stock alerts by product type and blood group · not clinical guidance</p></div>
        </div>
        {stockSettingError && <p className="report-date-error" role="alert">{stockSettingError}</p>}
        <form className="unit-form-grid stock-settings-form" onSubmit={saveStockSetting} noValidate>
          <div className="unit-form-field">
            <label className="field-label" htmlFor="setting-product-type">Blood product type <i>*</i></label>
            <select className="text-input" id="setting-product-type" name="productType" value={stockSettingForm.productType} onChange={updateStockSettingForm}><option value="">Select product type</option>{productTypes.map((type) => <option key={type}>{type}</option>)}</select>
          </div>
          <div className="unit-form-field">
            <label className="field-label" htmlFor="setting-blood-group">Blood group <i>*</i></label>
            <select className="text-input" id="setting-blood-group" name="group" value={stockSettingForm.group} onChange={updateStockSettingForm}><option value="">Select blood group</option>{bloodGroups.map((group) => <option key={group}>{group}</option>)}</select>
          </div>
          <div className="unit-form-field">
            <label className="field-label" htmlFor="setting-unit">Unit of measure <i>*</i></label>
            <select className="text-input" id="setting-unit" name="unitOfMeasure" value={stockSettingForm.unitOfMeasure} onChange={updateStockSettingForm}>{unitsOfMeasure.map((unit) => <option key={unit}>{unit}</option>)}</select>
          </div>
          <div className="unit-form-field">
            <label className="field-label" htmlFor="setting-minimum">Minimum quantity <i>*</i></label>
            <input className="text-input" id="setting-minimum" name="minimumQuantity" type="number" min="0" step="any" value={stockSettingForm.minimumQuantity} onChange={updateStockSettingForm} />
          </div>
          <div className="unit-form-field">
            <label className="field-label" htmlFor="setting-warning">Warning quantity <i>*</i></label>
            <input className="text-input" id="setting-warning" name="warningQuantity" type="number" min="0" step="any" value={stockSettingForm.warningQuantity} onChange={updateStockSettingForm} />
          </div>
          <div className="unit-form-field stock-settings-actions">
            <button type="submit" className="button button-primary" disabled={saving}>{editingSettingId ? "Save setting" : "Add setting"}</button>
            {editingSettingId && <button type="button" className="button button-outline" onClick={resetStockSettingForm}>Cancel edit</button>}
          </div>
        </form>
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>PRODUCT TYPE</th><th>BLOOD GROUP</th><th>UNIT</th><th>MINIMUM</th><th>WARNING</th><th>AVAILABLE</th><th>ALERT</th><th>ACTIONS</th></tr></thead>
            <tbody>{stockSettings.map((setting) => {
              const alert = getStockAlert(setting, items);
              return <tr key={setting.id}>
                <td>{setting.productType}</td>
                <td><span className="blood-chip">{setting.group}</span></td>
                <td>{setting.unitOfMeasure}</td>
                <td>{setting.minimumQuantity}</td>
                <td>{setting.warningQuantity}</td>
                <td>{alert.availableQuantity} {setting.unitOfMeasure}</td>
                <td><span className={`stock-status ${alert.className}`}><i />{alert.label}</span></td>
                <td><div className="inventory-actions"><button type="button" className="edit-action" onClick={() => editStockSetting(setting)} disabled={saving}>Edit</button><button type="button" className="delete-action" onClick={() => deleteStockSetting(setting)} disabled={saving}>Delete</button></div></td>
              </tr>;
            })}
            {loading && <tr><td className="empty-row" colSpan="8">Loading stock settings…</td></tr>}
            {!loading && stockSettings.length === 0 && <tr><td className="empty-row" colSpan="8">No product stock settings. Add a threshold above to configure alerts.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="table-foot"><span>{stockSettings.length} configured combinations</span><span>Settings are saved to the connected database</span></div>
      </section>

      {formOpen && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) closeForm(); }}>
        <form className="modal-card inventory-modal" onSubmit={saveUnit} noValidate aria-labelledby="unit-form-title">
          <button type="button" className="modal-close" aria-label="Close form" onClick={closeForm}>×</button>
          <span className="section-kicker">{editingId ? "EDIT PRODUCT UNIT" : "NEW PRODUCT UNIT"}</span>
          <h3 id="unit-form-title">{editingId ? "Edit product unit" : "Add Product Unit"}</h3>
          <p id="unit-form-guidance">Record the expiry date exactly as shown on the product label. Authorized staff verify label details.</p>
          <div className="unit-form-grid">
            <div className="unit-form-field">
              <label className="field-label" htmlFor="unit-code">Unit code <i>*</i></label>
              <input className="text-input" id="unit-code" name="unitCode" value={form.unitCode} onChange={updateForm} placeholder="e.g. RBC-2026-0001" maxLength="60" required aria-invalid={Boolean(errors.unitCode)} aria-describedby={errors.unitCode ? "unit-code-error" : undefined} />
              {errors.unitCode && <span className="field-error" id="unit-code-error">{errors.unitCode}</span>}
            </div>
            <div className="unit-form-field">
              <label className="field-label" htmlFor="unit-product-type">Blood product type <i>*</i></label>
              <select className="text-input" id="unit-product-type" name="productType" value={form.productType} onChange={updateForm} required aria-invalid={Boolean(errors.productType)} aria-describedby={errors.productType ? "unit-product-type-error" : undefined}><option value="">Select product type</option>{productTypes.map((type) => <option key={type}>{type}</option>)}</select>
              {errors.productType && <span className="field-error" id="unit-product-type-error">{errors.productType}</span>}
            </div>
            <div className="unit-form-field">
              <label className="field-label" htmlFor="unit-group">Blood group <i>*</i></label>
              <select className="text-input" id="unit-group" name="group" value={form.group} onChange={updateForm} required aria-invalid={Boolean(errors.group)} aria-describedby={errors.group ? "unit-group-error" : undefined}><option value="">Select blood group</option>{bloodGroups.map((group) => <option key={group}>{group}</option>)}</select>
              {errors.group && <span className="field-error" id="unit-group-error">{errors.group}</span>}
            </div>
            <div className="unit-form-field">
              <label className="field-label" htmlFor="unit-quantity">Quantity <i>*</i></label>
              <input className="text-input" id="unit-quantity" name="quantity" type="number" min="1" step="1" value={form.quantity} onChange={updateForm} placeholder="Enter quantity" required aria-invalid={Boolean(errors.quantity)} aria-describedby={errors.quantity ? "unit-quantity-error" : undefined} />
              {errors.quantity && <span className="field-error" id="unit-quantity-error">{errors.quantity}</span>}
            </div>
            <div className="unit-form-field">
              <label className="field-label" htmlFor="unit-measure">Unit of measure <i>*</i></label>
              <select className="text-input" id="unit-measure" name="unitOfMeasure" value={form.unitOfMeasure} onChange={updateForm} required aria-invalid={Boolean(errors.unitOfMeasure)} aria-describedby={errors.unitOfMeasure ? "unit-measure-error" : undefined}><option value="">Select unit</option>{unitsOfMeasure.map((unit) => <option key={unit}>{unit}</option>)}</select>
              {errors.unitOfMeasure && <span className="field-error" id="unit-measure-error">{errors.unitOfMeasure}</span>}
            </div>
            <div className="unit-form-field">
              <label className="field-label" htmlFor="collection-date">Collection date <i>*</i></label>
              <input className="text-input" id="collection-date" name="collectionDate" type="date" value={form.collectionDate} onChange={updateForm} required aria-invalid={Boolean(errors.collectionDate)} aria-describedby={errors.collectionDate ? "collection-date-error" : undefined} />
              {errors.collectionDate && <span className="field-error" id="collection-date-error">{errors.collectionDate}</span>}
            </div>
            <div className="unit-form-field">
              <label className="field-label" htmlFor="processing-date">Processing date <small>(optional)</small></label>
              <input className="text-input" id="processing-date" name="processingDate" type="date" value={form.processingDate} onChange={updateForm} />
            </div>
            <div className="unit-form-field">
              <label className="field-label" htmlFor="expiry-date">Expiry date on label <i>*</i></label>
              <input className="text-input" id="expiry-date" name="expiryDate" type="date" value={form.expiryDate} onChange={updateForm} required aria-invalid={Boolean(errors.expiryDate)} aria-describedby={errors.expiryDate ? "expiry-date-error" : undefined} />
              {errors.expiryDate && <span className="field-error" id="expiry-date-error">{errors.expiryDate}</span>}
            </div>
            <div className="unit-form-field">
              <label className="field-label" htmlFor="storage-location">Storage location <i>*</i></label>
              <input className="text-input" id="storage-location" name="storageLocation" value={form.storageLocation} onChange={updateForm} placeholder="Enter assigned storage location" required aria-invalid={Boolean(errors.storageLocation)} aria-describedby={errors.storageLocation ? "storage-location-error" : undefined} />
              {errors.storageLocation && <span className="field-error" id="storage-location-error">{errors.storageLocation}</span>}
            </div>
            <div className="unit-form-field">
              <label className="field-label" htmlFor="unit-storage-status">Storage status</label>
              <select className="text-input" id="unit-storage-status" name="storageStatus" value={form.storageStatus} onChange={updateForm}>{storageStatuses.map((status) => <option key={status}>{status}</option>)}</select>
            </div>
            <div className="unit-form-field">
              <label className="field-label" htmlFor="unit-test-status">Test status <i>*</i></label>
              <select className="text-input" id="unit-test-status" name="testStatus" value={form.testStatus} onChange={updateForm} required>{testStatuses.map((status) => <option key={status}>{status}</option>)}</select>
            </div>
            <div className="unit-form-field unit-notes-field">
              <label className="field-label" htmlFor="unit-notes">Notes</label>
              <textarea className="text-input" id="unit-notes" name="notes" rows="3" value={form.notes} onChange={updateForm} placeholder="Optional operational notes" />
            </div>
            <label className="unit-form-field unit-notes-field expiry-verification-field">
              <input type="checkbox" name="expiryVerified" checked={form.expiryVerified} onChange={updateForm} />
              <span className="field-label">Authorized staff verified the expiry date against the product label</span>
            </label>
          </div>
          <div className="unit-form-required">* Required fields</div>
          <div className="unit-form-buttons"><button type="button" className="button button-outline" onClick={closeForm} disabled={saving}>Cancel</button><button type="submit" className="button button-primary" disabled={saving}>{saving ? "Saving…" : editingId ? "Save changes" : "Add Product Unit"}</button></div>
          <small className="modal-disclaimer">No product-specific storage or expiry rules are provided. Authorized healthcare professionals verify label details and suitability.</small>
        </form>
      </div>}

      {deleteTarget && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDeleteTarget(null); }}>
        <section className="modal-card delete-modal" role="alertdialog" aria-modal="true" aria-labelledby="delete-title" aria-describedby="delete-description">
          <button type="button" className="modal-close" aria-label="Close confirmation" onClick={() => setDeleteTarget(null)}>×</button>
          <span className="delete-warning-icon"><Icon name="shield" size={21} /></span>
          <h3 id="delete-title">Delete blood product unit?</h3>
          <p id="delete-description">Remove <strong>{deleteTarget.unitCode}</strong> ({deleteTarget.productType}, {deleteTarget.group}, {deleteTarget.quantity} {deleteTarget.unitOfMeasure}) from this inventory? This action cannot be undone.</p>
          <div className="unit-form-buttons"><button type="button" className="button button-outline" onClick={() => setDeleteTarget(null)} disabled={saving}>Cancel</button><button type="button" className="button button-danger" onClick={confirmDelete} disabled={saving}>{saving ? "Deleting…" : "Delete unit"}</button></div>
        </section>
      </div>}

      <div className="safety-note"><Icon name="shield" size={18} /><p><strong>Professional verification required.</strong> This system manages blood product inventory and requests only. Product issue, compatibility testing, screening, storage, and transfusion decisions require authorized healthcare professionals.</p></div>
    </div>
  );
}
