// Provides administrative label-date groups and same-group FEFO suggestions.
import { useEffect, useMemo, useState } from "react";
import DashboardCard from "../components/DashboardCard.jsx";
import Icon from "../components/Icons.jsx";
import { getExpiryReview } from "../services/inventoryService.js";

function getDaysRemaining(expiryDate) {
  const [year, month, day] = expiryDate.split("-").map(Number);
  const expiry = Date.UTC(year, month - 1, day);
  const today = new Date();
  const todayDate = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((expiry - todayDate) / 86400000);
}

function formatDate(value) {
  return new Intl.DateTimeFormat("en", { month: "short", day: "2-digit", year: "numeric" })
    .format(new Date(`${value}T00:00:00`));
}

function compareProducts(a, b) {
  return a.productType.localeCompare(b.productType)
    || a.group.localeCompare(b.group)
    || a.expiryDate.localeCompare(b.expiryDate)
    || a.unitCode.localeCompare(b.unitCode);
}

function groupProducts(products) {
  const groups = new Map();
  [...products].sort(compareProducts).forEach((product) => {
    const key = `${product.productType}|${product.group}`;
    if (!groups.has(key)) groups.set(key, { key, productType: product.productType, group: product.group, products: [] });
    groups.get(key).products.push(product);
  });
  return [...groups.values()];
}

function getStorageStatusClass(status) {
  if (status === "Available") return "approved";
  if (status === "Reserved") return "pending";
  return "neutral";
}

function getTestStatusClass(status) {
  if (status === "Verified") return "approved";
  if (status === "Hold") return "rejected";
  return "pending";
}

function getDaysLabel(days) {
  return days < 0
    ? `${Math.abs(days)} calendar days after the recorded label expiry date`
    : `${days} calendar days until the recorded label expiry date`;
}

function ExpiryProductTable({ id, title, description, tone, products, emptyMessage, loading }) {
  const groups = groupProducts(products);

  return (
    <section id={id} className="panel expiry-category-panel" aria-labelledby={`${id}-title`}>
      <div className="expiry-category-heading">
        <span className={`expiry-category-icon ${tone}`}><Icon name="clock" size={19} /></span>
        <div><h3 id={`${id}-title`}>{title}</h3><p>{description}</p></div>
        <span className={`expiry-count ${tone}`}>{products.length} records</span>
      </div>
      <div className="table-scroll" role="region" aria-label={`Scrollable ${title.toLowerCase()} table`} tabIndex={0}>
        <table className="data-table expiry-monitor-table" aria-label={title}>
          <thead>
            <tr>
              <th scope="col">UNIT CODE</th>
              <th scope="col">PRODUCT TYPE</th>
              <th scope="col">BLOOD GROUP</th>
              <th scope="col">QUANTITY</th>
              <th scope="col">EXPIRY DATE</th>
              <th scope="col">DAYS REMAINING</th>
              <th scope="col">CURRENT STATUS</th>
              <th scope="col">RECOMMENDED ACTION</th>
            </tr>
          </thead>
          <tbody>
            {groups.map((group) => (
              <FragmentGroup key={group.key} group={group} />
            ))}
            {loading && <tr><td className="empty-row" colSpan="8">Loading inventory records…</td></tr>}
            {!loading && products.length === 0 && <tr><td className="empty-row" colSpan="8">{emptyMessage}</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="expiry-category-foot">Records are grouped by product type and blood group. Recommendations do not change inventory status.</div>
    </section>
  );
}

function FragmentGroup({ group }) {
  return (
    <>
      <tr className="expiry-group-row"><th scope="rowgroup" colSpan="8">{group.productType} · {group.group}</th></tr>
      {group.products.map((product) => {
        const daysRemaining = getDaysRemaining(product.expiryDate);
        const labelStatus = product.expiryVerified ? "Label date verified" : "Label review needed";
        const labelClass = product.expiryVerified ? "approved" : "pending";
        return (
          <tr key={product.unitCode}>
            <td className="mono-text">{product.unitCode}</td>
            <td>{product.productType}</td>
            <td><span className="blood-chip">{product.group}</span></td>
            <td><strong>{product.quantity}</strong> {product.unitOfMeasure}</td>
            <td>{formatDate(product.expiryDate)}</td>
            <td><span className="expiry-days-value" aria-label={getDaysLabel(daysRemaining)}>{daysRemaining}</span></td>
            <td>
              <div className="expiry-current-status">
                <span className={`status-pill ${getStorageStatusClass(product.storageStatus)}`}>{product.storageStatus}</span>
                <span className={`status-pill ${getTestStatusClass(product.testStatus)}`}>Test: {product.testStatus}</span>
                <span className={`status-pill ${labelClass}`}>{labelStatus}</span>
              </div>
            </td>
            <td><span className="expiry-recommendation">{product.recommendedAction}</span></td>
          </tr>
        );
      })}
    </>
  );
}

export default function ExpiryAlerts() {
  const [products, setProducts] = useState([]);
  const [fefoData, setFefoData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    getExpiryReview(controller.signal)
      .then((result) => {
        setProducts(result.inventory);
        setFefoData(result.fefoRecommendations);
      })
      .catch((requestError) => {
        if (requestError.name !== "AbortError") setError(requestError.message || "Expiry review data could not be loaded.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  const datedProducts = useMemo(() => products.map((product) => ({
    ...product,
    daysRemaining: getDaysRemaining(product.expiryDate),
  })), [products]);

  const expiringWithinThreeDays = datedProducts
    .filter((product) => product.daysRemaining >= 0 && product.daysRemaining <= 3)
    .map((product) => ({ ...product, recommendedAction: "Verify label and review with authorized staff" }));
  const expiringWithinSevenDays = datedProducts
    .filter((product) => product.daysRemaining >= 0 && product.daysRemaining <= 7)
    .map((product) => ({ ...product, recommendedAction: "Plan label review with authorized staff" }));
  const expiredProducts = datedProducts
    .filter((product) => product.daysRemaining < 0)
    .map((product) => ({ ...product, recommendedAction: "Verify label date and status with authorized staff" }));

  const fefoRecommendations = useMemo(() => fefoData.map((product) => ({
    ...product,
    daysRemaining: getDaysRemaining(product.expiryDate),
  })), [fefoData]);

  const productTypes = new Set(products.map((product) => product.productType)).size;

  return (
    <div className="content-page expiry-monitoring-page">
      <div className="page-intro-row">
        <div><span className="section-kicker">INVENTORY DATE REVIEW</span><h2>Expiry Monitoring</h2><p>Review recorded label dates and same-product, same-group FEFO recommendations.</p></div>
        <div className="label-review-tag"><Icon name="shield" size={16} /> Authorized review</div>
      </div>

      <div className="expiry-warning" role="note">
        <span className="expiry-warning-icon"><Icon name="shield" size={20} /></span>
        <p><strong>Expiry information must be verified against the physical label and blood-bank procedure before issue.</strong></p>
      </div>
      <div className="expiry-process-note">
        <Icon name="inbox" size={18} />
        <p>FEFO rows are recommendations only. The system never automatically reserves or issues a product; an authorized admin must confirm every reservation and issue.</p>
      </div>

      {error && <p className="report-date-error" role="alert">{error}</p>}
      <div className="metrics-grid expiry-summary">
        <DashboardCard label="Expiring within 3 days" value={expiringWithinThreeDays.length} note="Based on recorded label dates" icon="clock" tone="amber" />
        <DashboardCard label="Expiring within 7 days" value={expiringWithinSevenDays.length} note="Includes the 3-day window" icon="clock" tone="red" />
        <DashboardCard label="Expired by recorded date" value={expiredProducts.length} note="Staff review required" icon="shield" tone="purple" />
        <DashboardCard label="FEFO recommendations" value={fefoRecommendations.length} note="Available and verified records" icon="chart" tone="blue" />
      </div>

      <div className="expiry-category-list">
        <ExpiryProductTable
          id="expiry-three-days"
          title="Expiring within 3 days"
          description="Recorded label dates from today through the next 3 calendar days."
          tone="critical"
          products={expiringWithinThreeDays}
          emptyMessage="No records fall within this date range."
          loading={loading}
        />
        <ExpiryProductTable
          id="expiry-seven-days"
          title="Expiring within 7 days"
          description="Cumulative 7-day window; records in the 3-day table also appear here."
          tone="warning"
          products={expiringWithinSevenDays}
          emptyMessage="No records fall within this date range."
          loading={loading}
        />
        <ExpiryProductTable
          id="expired-products"
          title="Expired products"
          description="Recorded label expiry dates before today's date; status is not changed automatically."
          tone="safe"
          products={expiredProducts}
          emptyMessage="No records have a label date before today."
          loading={loading}
        />
        <ExpiryProductTable
          id="fefo-recommendations"
          title="FEFO recommendations"
          description="Sorted by label expiry date within each product type and blood group. Only available, test-verified, label-verified records are listed."
          tone="warning"
          products={fefoRecommendations}
          emptyMessage="No available records meet the verification requirements for a FEFO recommendation."
          loading={loading}
        />
      </div>
      <div className="expiry-approval-note"><Icon name="shield" size={18} /><p><strong>Administrative aid only.</strong> FEFO suggestions do not establish clinical suitability, compatibility, screening, storage conditions, expiry eligibility, reservation, or issue. Authorized healthcare professionals follow blood-bank procedures.</p></div>
      <div className="expiry-demo-note">{productTypes} product types · {loading ? "Loading inventory" : `${products.length} saved inventory records`}</div>
    </div>
  );
}
