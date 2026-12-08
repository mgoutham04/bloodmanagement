// Lists city-matched blood-bank responses for the authenticated requester.
import { useCallback, useEffect, useState } from "react";
import Icon from "../components/Icons.jsx";
import { getRequestOffers, selectRequestOffer } from "../services/requestService.js";

function formatDateTime(value) {
  if (!value) return "Not provided";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Not provided"
    : new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function statusClass(status) {
  return status.toLowerCase().replace(/\s+/g, "-");
}

export default function BloodBankOffers() {
  const [requests, setRequests] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadingError, setLoadingError] = useState("");
  const [actionError, setActionError] = useState("");
  const [selectionMessage, setSelectionMessage] = useState("");
  const [selectingOffer, setSelectingOffer] = useState("");

  const refreshOffers = useCallback(async (signal) => {
    setLoadingError("");
    try {
      const result = await getRequestOffers(signal);
      setRequests(result.requests);
    } catch (error) {
      if (error.name !== "AbortError") setLoadingError(error.message || "Could not load blood bank offers.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    refreshOffers(controller.signal);
    return () => controller.abort();
  }, [refreshOffers]);

  async function chooseOffer(request, offer) {
    const accepted = window.confirm(
      `Select ${offer.bloodBankName}'s offer for ${request.displayRequestId}? Other offers for this request will be closed. This does not reserve blood.`,
    );
    if (!accepted) return;

    const actionId = `${request.requestId}:${offer.offerId}`;
    setSelectingOffer(actionId);
    setActionError("");
    setSelectionMessage("");
    try {
      await selectRequestOffer(request.requestId, offer.offerId);
      setSelectionMessage(`Offer selected for ${request.displayRequestId}. The blood bank must verify availability before issue.`);
      await refreshOffers();
    } catch (error) {
      setActionError(error.message || "Could not select this offer. Refresh and try again.");
      await refreshOffers();
    } finally {
      setSelectingOffer("");
    }
  }

  return (
    <div className="content-page">
      <div className="page-intro-row">
        <div>
          <span className="section-kicker">REQUESTER WORKSPACE</span>
          <h2>Blood Bank Offers</h2>
          <p>Compare responses from blood banks serving each request city.</p>
        </div>
        <button type="button" className="button button-outline" onClick={() => { setIsLoading(true); refreshOffers(); }}>
          <Icon name="clock" size={16} /> Refresh offers
        </button>
      </div>

      <div className="safety-note offers-safety-note">
        <Icon name="shield" size={18} />
        <p><strong>Selection is not a reservation.</strong> The selected blood bank must verify current availability and authorize any product issue.</p>
      </div>
      {selectionMessage && <p className="offers-feedback success" role="status">{selectionMessage}</p>}
      {actionError && <p className="offers-feedback error" role="alert">{actionError}</p>}
      {loadingError && <p className="offers-feedback error" role="alert">{loadingError}</p>}
      {isLoading && <div className="offers-empty panel" role="status">Loading your requests and offers…</div>}
      {!isLoading && !loadingError && requests.length === 0 && (
        <div className="offers-empty panel">
          <span className="empty-icon"><Icon name="inbox" size={22} /></span>
          <h3>No requests yet</h3>
          <p>Submit a blood-product request to receive responses from eligible banks in your city.</p>
        </div>
      )}

      {!isLoading && requests.map((request) => {
        const requestClosed = request.broadcastStatus !== "Broadcasted";
        const hasSelection = Boolean(request.selectedOfferId);
        return (
          <section className="panel offers-request-panel" key={request.requestId}>
            <div className="offers-request-heading">
              <div>
                <span className="section-kicker">REQUEST · {request.displayRequestId}</span>
                <h3>{request.productType} · {request.bloodGroup}</h3>
                <p>{request.city} · {request.quantityRequested} {request.unitOfMeasure} requested · {request.priorityLevel} · Required {formatDateTime(request.requiredDateTime)}</p>
              </div>
              <span className={`status-pill ${statusClass(hasSelection ? "Offer Selected" : request.broadcastStatus)}`}>
                {hasSelection ? "Offer Selected" : request.broadcastStatus}
              </span>
            </div>

            {request.offers.length === 0 ? (
              <div className="offers-empty-state">
                {request.broadcastStatus === "Not Broadcast"
                  ? "No active, verified blood banks were found in this request city."
                  : "No blood-bank responses have been received for this city request yet."}
              </div>
            ) : (
              <div className="table-scroll">
                <table className="data-table offers-table">
                  <thead>
                    <tr>
                      <th>BLOOD BANK</th>
                      <th>CITY</th>
                      <th>PRODUCT TYPE</th>
                      <th>BLOOD GROUP</th>
                      <th>QUANTITY OFFERED</th>
                      <th>RESPONSE STATUS</th>
                      <th>EXPECTED COLLECTION</th>
                      <th>ADMIN REMARKS</th>
                      <th>ACTION</th>
                    </tr>
                  </thead>
                  <tbody>
                    {request.offers.map((offer) => {
                      const canSelect = ["Available", "Partially Available"].includes(offer.recipientStatus)
                        && offer.isEligible
                        && !requestClosed
                        && !hasSelection;
                      const actionId = `${request.requestId}:${offer.offerId}`;
                      return (
                        <tr key={offer.offerId}>
                          <td><strong>{offer.bloodBankName}</strong></td>
                          <td>{offer.city || request.city}</td>
                          <td>{request.productType}</td>
                          <td><span className="blood-chip">{request.bloodGroup}</span></td>
                          <td>{offer.offeredQuantity} {offer.unitOfMeasure}</td>
                          <td><span className={`status-pill ${statusClass(offer.recipientStatus)}`}>{offer.recipientStatus}</span></td>
                          <td>{formatDateTime(offer.expectedCollectionTime)}</td>
                          <td className="offers-remarks">{offer.adminRemarks || "No remarks"}</td>
                          <td>
                            {offer.isSelected
                              ? <span className="status-pill offer-selected">Selected</span>
                              : canSelect
                                ? <button type="button" className="request-open-button" disabled={selectingOffer === actionId} onClick={() => chooseOffer(request, offer)}>
                                  {selectingOffer === actionId ? "Selecting…" : "Select offer"}
                                </button>
                                : ["Available", "Partially Available"].includes(offer.recipientStatus) && !offer.isEligible
                                  ? <span className="offers-action-muted">Bank no longer eligible</span>
                                : <span className="offers-action-muted">—</span>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
