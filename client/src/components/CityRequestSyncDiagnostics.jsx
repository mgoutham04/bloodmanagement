export default function CityRequestSyncDiagnostics({ diagnostics, error }) {
  if (!import.meta.env.DEV) return null;

  return (
    <section className="panel blood-bank-debug-panel" aria-label="Development city request synchronization">
      <h3>Development diagnostics</h3>
      <dl>
        <div><dt>BloodBank ID</dt><dd>{diagnostics?.bloodBankId || "Not available"}</dd></div>
        <div><dt>Normalized blood bank city</dt><dd>{diagnostics?.normalizedCity || "Not available"}</dd></div>
        <div><dt>isActive</dt><dd>{diagnostics ? String(diagnostics.isActive) : "Not available"}</dd></div>
        <div><dt>isVerified</dt><dd>{diagnostics ? String(diagnostics.isVerified) : "Not available"}</dd></div>
        <div><dt>Matching pending request count</dt><dd>{diagnostics?.matchingPendingRequestCount ?? "Not available"}</dd></div>
        <div><dt>RequestRecipient count</dt><dd>{diagnostics?.requestRecipientCount ?? "Not available"}</dd></div>
        <div className="city-sync-debug-error"><dt>Synchronization error</dt><dd>{error || "None"}</dd></div>
      </dl>
    </section>
  );
}
