// Displays a labelled operational metric with a lightweight trend indicator.
import Icon from "./Icons.jsx";

export default function DashboardCard({ label, value, note, icon, tone = "red", trend }) {
  return (
    <article className="metric-card">
      <div className={`metric-icon ${tone}`}><Icon name={icon} size={21} /></div>
      <div className="metric-label">{label}</div>
      <div className="metric-value">{value}</div>
      <div className="metric-note">{trend && <span className="metric-trend">{trend}</span>}{note}</div>
    </article>
  );
}
