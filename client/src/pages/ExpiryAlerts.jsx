// FEFO advisory view grouped by operational expiry window.
import { useMemo } from "react";
import DashboardCard from "../components/DashboardCard.jsx";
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

function collectionOffset(expiryDays, shelfDays = 28) {
  const collectionDays = expiryDays - shelfDays;
  return dateOffset(collectionDays);
}

const sampleUnits = [
  { unitId: "BBU-24041", group: "O−", quantity: 4, daysRemaining: 1 },
  { unitId: "BBU-24048", group: "A+", quantity: 3, daysRemaining: 3 },
  { unitId: "BBU-24052", group: "B−", quantity: 2, daysRemaining: 4 },
  { unitId: "BBU-24057", group: "O+", quantity: 3, daysRemaining: 7 },
  { unitId: "BBU-24061", group: "A−", quantity: 6, daysRemaining: 12 },
  { unitId: "BBU-24066", group: "B+", quantity: 5, daysRemaining: 19 },
  { unitId: "BBU-24070", group: "AB+", quantity: 2, daysRemaining: 26 },
];

function formatDate(dateString) {
  return new Intl.DateTimeFormat("en", { month: "short", day: "2-digit", year: "numeric" })
    .format(new Date(`${dateString}T00:00:00`));
}

function daysUntil(dateString) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const expiryDate = new Date(`${dateString}T00:00:00`);
  return Math.ceil((expiryDate.getTime() - today.getTime()) / 86400000);
}

function getCategory(daysRemaining) {
  if (daysRemaining <= 3) return "critical";
  if (daysRemaining <= 7) return "warning";
  return "safe";
}

const categories = [
  {
    key: "critical",
    title: "Critical",
    description: "Units expiring within 3 days",
    action: "Issue first",
    icon: "bell",
  },
  {
    key: "warning",
    title: "Warning",
    description: "Units expiring in 4–7 days",
    action: "Prioritize for issue",
    icon: "clock",
  },
  {
    key: "safe",
    title: "Safe",
    description: "Units with more than 7 days remaining",
    action: "Available",
    icon: "shield",
  },
];

export default function ExpiryAlerts() {
  const units = useMemo(() => sampleUnits.map((unit) => {
    const expiryDate = dateOffset(unit.daysRemaining);
    const collectionDate = collectionOffset(unit.daysRemaining);
    const daysRemaining = daysUntil(expiryDate);
    return {
      ...unit,
      expiryDate,
      collectionDate,
      daysRemaining,
      category: getCategory(daysRemaining),
    };
  }).sort((a, b) => a.daysRemaining - b.daysRemaining), []);

  const totals = units.reduce((summary, unit) => {
    summary[unit.category] += unit.quantity;
    return summary;
  }, { critical: 0, warning: 0, safe: 0 });

  return (
    <div className="content-page expiry-monitoring-page">
      <div className="page-intro-row">
        <div><span className="section-kicker">STOCK ROTATION</span><h2>Expiry monitoring</h2><p>Review units in First Expiry, First Out (FEFO) order.</p></div>
        <div className="fefo-tag"><Icon name="clock" size={16} /> FEFO guidance</div>
      </div>

      <div className="fefo-banner">
        <span className="fefo-banner-icon"><Icon name="clock" size={20} /></span>
        <p><strong>First Expiry, First Out (FEFO)</strong>The system recommends issuing suitable blood units with the nearest expiry date first to reduce wastage.</p>
        <span className="fefo-banner-note">Recommendation only</span>
      </div>

      <div className="metrics-grid expiry-summary">
        <DashboardCard label="Critical · within 3 days" value={totals.critical} note="Units to review first" icon="bell" tone="red" />
        <DashboardCard label="Warning · within 7 days" value={totals.warning} note="Units to prioritize" icon="clock" tone="amber" />
        <DashboardCard label="Safe · more than 7 days" value={totals.safe} note="Units currently in date" icon="shield" tone="green" />
      </div>

      <div className="expiry-category-list">
        {categories.map((category) => {
          const categoryUnits = units.filter((unit) => unit.category === category.key);
          const categoryTotal = categoryUnits.reduce((total, unit) => total + unit.quantity, 0);
          return (
            <section className={`panel expiry-category-panel ${category.key}`} key={category.key}>
              <div className="expiry-category-heading">
                <span className={`expiry-category-icon ${category.key}`}><Icon name={category.icon} size={19} /></span>
                <div><h3>{category.title}</h3><p>{category.description}</p></div>
                <span className={`expiry-count ${category.key}`}>{categoryTotal} units · {categoryUnits.length} records</span>
              </div>
              <div className="table-scroll">
                <table className="data-table expiry-monitor-table">
                  <thead><tr><th>UNIT ID</th><th>BLOOD GROUP</th><th>QUANTITY</th><th>COLLECTION DATE</th><th>EXPIRY DATE</th><th>DAYS REMAINING</th><th>RECOMMENDED ACTION</th></tr></thead>
                  <tbody>
                    {categoryUnits.map((unit) => (
                      <tr key={unit.unitId}>
                        <td className="mono-text">{unit.unitId}</td>
                        <td><span className="blood-chip">{unit.group}</span></td>
                        <td><strong>{unit.quantity}</strong> units</td>
                        <td>{formatDate(unit.collectionDate)}</td>
                        <td>{formatDate(unit.expiryDate)}</td>
                        <td><span className={`expiry-days-value ${category.key}`}>{unit.daysRemaining} {unit.daysRemaining === 1 ? "day" : "days"}</span></td>
                        <td><span className={`recommended-action ${category.key}`}><i />{category.action}</span></td>
                      </tr>
                    ))}
                    {categoryUnits.length === 0 && <tr><td className="empty-row" colSpan="7">No units currently fall within this expiry window.</td></tr>}
                  </tbody>
                </table>
              </div>
              <div className="expiry-category-foot">Sorted by nearest expiry date first</div>
            </section>
          );
        })}
      </div>

      <div className="expiry-approval-note"><Icon name="shield" size={18} /><p><strong>Admin approval required.</strong> FEFO guidance is advisory only. The system does not automatically issue blood; an authorized admin must review and approve every issue. Blood compatibility, screening, and issue must be verified by authorized healthcare professionals.</p></div>
    </div>
  );
}
