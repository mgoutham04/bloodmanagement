// Admin inventory workspace with searchable, filterable demo records and CRUD.
import { useMemo, useState } from "react";
import DashboardCard from "../components/DashboardCard.jsx";
import Icon from "../components/Icons.jsx";

const initialItems = [
  { unitId: "BBU-24018", group: "O+", quantity: 12, collectionDate: "2026-11-18", expiryDate: "2026-12-16", storageLocation: "Cold room A · Shelf 02", bloodBank: "Lifeline Blood Center", availability: "Available", notes: "" },
  { unitId: "BBU-24022", group: "A+", quantity: 8, collectionDate: "2026-11-19", expiryDate: "2026-12-17", storageLocation: "Cold room A · Shelf 04", bloodBank: "Lifeline Blood Center", availability: "Available", notes: "" },
  { unitId: "BBU-24031", group: "B+", quantity: 6, collectionDate: "2026-11-20", expiryDate: "2026-12-18", storageLocation: "Cold room B · Shelf 01", bloodBank: "Lifeline Blood Center", availability: "Reserved", notes: "Reserved for confirmed request" },
  { unitId: "BBU-24034", group: "AB+", quantity: 5, collectionDate: "2026-11-21", expiryDate: "2026-12-19", storageLocation: "Cold room B · Shelf 03", bloodBank: "Lifeline Blood Center", availability: "Available", notes: "" },
  { unitId: "BBU-24041", group: "O−", quantity: 4, collectionDate: "2026-10-30", expiryDate: "2026-11-28", storageLocation: "Cold room A · Shelf 01", bloodBank: "Lifeline Blood Center", availability: "Available", notes: "Prioritize review" },
  { unitId: "BBU-24043", group: "A−", quantity: 7, collectionDate: "2026-11-17", expiryDate: "2026-12-15", storageLocation: "Cold room C · Shelf 02", bloodBank: "Lifeline Blood Center", availability: "Reserved", notes: "" },
  { unitId: "BBU-24045", group: "B−", quantity: 6, collectionDate: "2026-11-16", expiryDate: "2026-12-14", storageLocation: "Cold room C · Shelf 04", bloodBank: "Lifeline Blood Center", availability: "Available", notes: "" },
];

const bloodGroups = ["O+", "O−", "A+", "A−", "B+", "B−", "AB+", "AB−"];
const emptyForm = {
  group: "",
  quantity: "",
  collectionDate: "",
  expiryDate: "",
  storageLocation: "",
  bloodBank: "",
  notes: "",
  availability: "Available",
};

function formatDate(dateString) {
  if (!dateString) return "—";
  return new Intl.DateTimeFormat("en", { month: "short", day: "2-digit", year: "numeric" })
    .format(new Date(`${dateString}T00:00:00`));
}

function getExpiryState(expiryDate) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const expiry = new Date(`${expiryDate}T00:00:00`);
  const days = Math.ceil((expiry.getTime() - today.getTime()) / 86400000);
  if (days < 0) return { label: "Expired", days, filterKey: "expired" };
  if (days <= 7) return { label: "Expiring soon", days, filterKey: "expiring" };
  return { label: "In date", days, filterKey: "in-date" };
}

function validateForm(form) {
  const errors = {};
  if (!form.group) errors.group = "Select a blood group.";
  if (!form.quantity || !Number.isInteger(Number(form.quantity)) || Number(form.quantity) <= 0) {
    errors.quantity = "Quantity must be a whole number greater than zero.";
  }
  if (!form.collectionDate) errors.collectionDate = "Enter the collection date.";
  if (!form.expiryDate) errors.expiryDate = "Enter the expiry date.";
  else if (form.collectionDate && form.expiryDate <= form.collectionDate) {
    errors.expiryDate = "Expiry date must be after the collection date.";
  }
  if (!form.storageLocation.trim()) errors.storageLocation = "Enter the storage location.";
  if (!form.bloodBank.trim()) errors.bloodBank = "Enter the blood bank name.";
  return errors;
}

export default function Inventory() {
  const [items, setItems] = useState(initialItems);
  const [query, setQuery] = useState("");
  const [groupFilter, setGroupFilter] = useState("all");
  const [expiryFilter, setExpiryFilter] = useState("all");
  const [availabilityFilter, setAvailabilityFilter] = useState("all");
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [errors, setErrors] = useState({});
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [notice, setNotice] = useState("");

  const visibleItems = useMemo(() => items.filter((item) => {
    const matchesQuery = `${item.group} ${item.unitId}`.toLowerCase().includes(query.trim().toLowerCase());
    const matchesGroup = groupFilter === "all" || item.group === groupFilter;
    const matchesExpiry = expiryFilter === "all" || getExpiryState(item.expiryDate).filterKey === expiryFilter;
    const matchesAvailability = availabilityFilter === "all" || item.availability.toLowerCase() === availabilityFilter;
    return matchesQuery && matchesGroup && matchesExpiry && matchesAvailability;
  }), [items, query, groupFilter, expiryFilter, availabilityFilter]);

  const totalUnits = items.reduce((total, item) => total + item.quantity, 0);
  const expiringUnits = items.filter((item) => getExpiryState(item.expiryDate).filterKey === "expiring")
    .reduce((total, item) => total + item.quantity, 0);

  function openAddForm() {
    setEditingId(null);
    setForm({ ...emptyForm, bloodBank: "Lifeline Blood Center" });
    setErrors({});
    setNotice("");
    setFormOpen(true);
  }

  function openEditForm(item) {
    setEditingId(item.unitId);
    setForm({
      group: item.group,
      quantity: String(item.quantity),
      collectionDate: item.collectionDate,
      expiryDate: item.expiryDate,
      storageLocation: item.storageLocation,
      bloodBank: item.bloodBank,
      notes: item.notes,
      availability: item.availability,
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
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: "" }));
  }

  function saveUnit(event) {
    event.preventDefault();
    const nextErrors = validateForm(form);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const unit = {
      ...form,
      quantity: Number(form.quantity),
      storageLocation: form.storageLocation.trim(),
      bloodBank: form.bloodBank.trim(),
      notes: form.notes.trim(),
    };

    if (editingId) {
      setItems((current) => current.map((item) => item.unitId === editingId ? { ...item, ...unit } : item));
      setNotice(`${editingId} updated in this demo.`);
    } else {
      const newId = `BBU-${Date.now().toString().slice(-6)}`;
      setItems((current) => [{ ...unit, unitId: newId }, ...current]);
      setNotice(`${newId} added to this demo inventory.`);
    }

    closeForm();
  }

  function confirmDelete() {
    if (!deleteTarget) return;
    setItems((current) => current.filter((item) => item.unitId !== deleteTarget.unitId));
    setNotice(`${deleteTarget.unitId} removed from this demo inventory.`);
    setDeleteTarget(null);
  }

  return (
    <div className="content-page">
      <div className="page-intro-row">
        <div><span className="section-kicker">INVENTORY MANAGEMENT</span><h2>Blood inventory</h2><p>Search, review, and update blood unit records.</p></div>
        <button type="button" className="button button-primary" onClick={openAddForm}><Icon name="plus" size={17} /> Add Blood Unit</button>
      </div>

      <div className="metrics-grid inventory-metrics">
        <DashboardCard label="Total blood units" value={totalUnits} note="Across all inventory records" icon="drop" tone="red" />
        <DashboardCard label="Blood groups" value={new Set(items.map((item) => item.group)).size} note="Groups currently in inventory" icon="grid" tone="blue" />
        <DashboardCard label="Expiring within 7 days" value={expiringUnits} note="Units requiring review" icon="clock" tone="amber" />
        <DashboardCard label="Available records" value={items.filter((item) => item.availability === "Available").length} note="Not marked as reserved" icon="shield" tone="green" />
      </div>

      <section className="panel inventory-table-panel">
        <div className="table-toolbar inventory-toolbar">
          <div><h3>Inventory units</h3><p>Sample records · changes remain in this browser session</p></div>
          <div className="inventory-filters">
            <label className="search-field"><Icon name="search" size={17} /><input aria-label="Search by blood group or unit ID" placeholder="Search group or unit ID..." value={query} onChange={(event) => setQuery(event.target.value)} /></label>
            <select aria-label="Filter by blood group" value={groupFilter} onChange={(event) => setGroupFilter(event.target.value)}><option value="all">All groups</option>{bloodGroups.map((group) => <option key={group} value={group}>{group}</option>)}</select>
            <select aria-label="Filter by expiry status" value={expiryFilter} onChange={(event) => setExpiryFilter(event.target.value)}><option value="all">All expiry statuses</option><option value="expiring">Expiring within 7 days</option><option value="in-date">In date</option><option value="expired">Expired</option></select>
            <select aria-label="Filter by availability" value={availabilityFilter} onChange={(event) => setAvailabilityFilter(event.target.value)}><option value="all">All availability</option><option value="available">Available</option><option value="reserved">Reserved</option></select>
          </div>
        </div>
        {notice && <div className="inventory-notice" role="status">{notice}<button type="button" aria-label="Dismiss message" onClick={() => setNotice("")}>×</button></div>}
        <div className="table-scroll">
          <table className="data-table inventory-table full-inventory-table">
            <thead><tr><th>UNIT ID</th><th>BLOOD GROUP</th><th>QUANTITY</th><th>COLLECTION DATE</th><th>EXPIRY DATE</th><th>STORAGE STATUS</th><th>AVAILABILITY</th><th>ACTIONS</th></tr></thead>
            <tbody>
              {visibleItems.map((item) => {
                const expiry = getExpiryState(item.expiryDate);
                return <tr key={item.unitId}>
                  <td className="mono-text">{item.unitId}</td>
                  <td><span className="blood-chip large">{item.group}</span></td>
                  <td><strong>{item.quantity}</strong> units</td>
                  <td>{formatDate(item.collectionDate)}</td>
                  <td><span className={expiry.filterKey === "expired" ? "expiry-critical-days" : ""}>{formatDate(item.expiryDate)}</span></td>
                  <td><span className="storage-label"><i />{item.storageLocation}</span></td>
                  <td><span className={`status-pill ${item.availability === "Available" ? "approved" : "pending"}`}>{item.availability}</span></td>
                  <td><div className="inventory-actions"><button type="button" className="edit-action" onClick={() => openEditForm(item)}>Edit</button><button type="button" className="delete-action" onClick={() => setDeleteTarget(item)}>Delete</button></div></td>
                </tr>;
              })}
              {visibleItems.length === 0 && <tr><td className="empty-row" colSpan="8">No inventory records match the selected search and filters.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="table-foot"><span>Showing {visibleItems.length} of {items.length} units</span><span>Academic prototype · sample records</span></div>
      </section>

      {formOpen && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) closeForm(); }}>
        <form className="modal-card inventory-modal" onSubmit={saveUnit} noValidate aria-labelledby="unit-form-title">
          <button type="button" className="modal-close" aria-label="Close form" onClick={closeForm}>×</button>
          <span className="section-kicker">{editingId ? "EDIT INVENTORY RECORD" : "INVENTORY UPDATE"}</span>
          <h3 id="unit-form-title">{editingId ? "Edit blood unit" : "Add Blood Unit"}</h3>
          <p>Enter operational inventory details. No patient information is collected.</p>
          <div className="unit-form-grid">
            <div className="unit-form-field">
              <label className="field-label" htmlFor="unit-group">Blood group <i>*</i></label>
              <select className="text-input" id="unit-group" name="group" value={form.group} onChange={updateForm} aria-invalid={Boolean(errors.group)}><option value="">Select blood group</option>{bloodGroups.map((group) => <option key={group}>{group}</option>)}</select>
              {errors.group && <span className="field-error">{errors.group}</span>}
            </div>
            <div className="unit-form-field">
              <label className="field-label" htmlFor="unit-quantity">Quantity / number of units <i>*</i></label>
              <input className="text-input" id="unit-quantity" name="quantity" type="number" min="1" step="1" value={form.quantity} onChange={updateForm} placeholder="Enter unit count" aria-invalid={Boolean(errors.quantity)} />
              {errors.quantity && <span className="field-error">{errors.quantity}</span>}
            </div>
            <div className="unit-form-field">
              <label className="field-label" htmlFor="collection-date">Collection date <i>*</i></label>
              <input className="text-input" id="collection-date" name="collectionDate" type="date" value={form.collectionDate} onChange={updateForm} aria-invalid={Boolean(errors.collectionDate)} />
              {errors.collectionDate && <span className="field-error">{errors.collectionDate}</span>}
            </div>
            <div className="unit-form-field">
              <label className="field-label" htmlFor="expiry-date">Expiry date <i>*</i></label>
              <input className="text-input" id="expiry-date" name="expiryDate" type="date" value={form.expiryDate} onChange={updateForm} aria-invalid={Boolean(errors.expiryDate)} />
              {errors.expiryDate && <span className="field-error">{errors.expiryDate}</span>}
            </div>
            <div className="unit-form-field">
              <label className="field-label" htmlFor="storage-location">Storage location <i>*</i></label>
              <input className="text-input" id="storage-location" name="storageLocation" value={form.storageLocation} onChange={updateForm} placeholder="e.g. Cold room A · Shelf 02" aria-invalid={Boolean(errors.storageLocation)} />
              {errors.storageLocation && <span className="field-error">{errors.storageLocation}</span>}
            </div>
            <div className="unit-form-field">
              <label className="field-label" htmlFor="blood-bank">Blood bank name <i>*</i></label>
              <input className="text-input" id="blood-bank" name="bloodBank" value={form.bloodBank} onChange={updateForm} placeholder="Enter blood bank name" aria-invalid={Boolean(errors.bloodBank)} />
              {errors.bloodBank && <span className="field-error">{errors.bloodBank}</span>}
            </div>
            <div className="unit-form-field">
              <label className="field-label" htmlFor="unit-availability">Availability</label>
              <select className="text-input" id="unit-availability" name="availability" value={form.availability} onChange={updateForm}><option>Available</option><option>Reserved</option></select>
            </div>
            <div className="unit-form-field unit-notes-field">
              <label className="field-label" htmlFor="unit-notes">Notes</label>
              <textarea className="text-input" id="unit-notes" name="notes" rows="3" value={form.notes} onChange={updateForm} placeholder="Optional operational notes" />
            </div>
          </div>
          <div className="unit-form-required">* Required fields</div>
          <div className="unit-form-buttons"><button type="button" className="button button-outline" onClick={closeForm}>Cancel</button><button type="submit" className="button button-primary">{editingId ? "Save changes" : "Add Blood Unit"}</button></div>
          <small className="modal-disclaimer">Demo only. Changes are held in this page session.</small>
        </form>
      </div>}

      {deleteTarget && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setDeleteTarget(null); }}>
        <section className="modal-card delete-modal" role="alertdialog" aria-modal="true" aria-labelledby="delete-title" aria-describedby="delete-description">
          <button type="button" className="modal-close" aria-label="Close confirmation" onClick={() => setDeleteTarget(null)}>×</button>
          <span className="delete-warning-icon"><Icon name="shield" size={21} /></span>
          <h3 id="delete-title">Delete blood unit?</h3>
          <p id="delete-description">Remove <strong>{deleteTarget.unitId}</strong> ({deleteTarget.group}, {deleteTarget.quantity} units) from this demo inventory? This action cannot be undone.</p>
          <div className="unit-form-buttons"><button type="button" className="button button-outline" onClick={() => setDeleteTarget(null)}>Cancel</button><button type="button" className="button button-danger" onClick={confirmDelete}>Delete unit</button></div>
          <small className="modal-disclaimer">This only changes the local demo data.</small>
        </section>
      </div>}

      <div className="safety-note"><Icon name="shield" size={18} /><p><strong>Operational note:</strong> Inventory records support coordination only. Blood compatibility, screening, and issue must be verified by authorized healthcare professionals.</p></div>
    </div>
  );
}
