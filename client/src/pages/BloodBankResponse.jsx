// Shows an assigned city request and records the bank's manual response.
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { respondToIncomingRequest, getIncomingRequest } from "../services/requestService.js";

const unitsOfMeasure = ["Unit", "Bag", "Pack"];
const responseOptions = [
  { value: "Available", label: "Available" },
  { value: "Partially Available", label: "Partially Available" },
  { value: "Not Available", label: "Not Available" },
];

function formatDateTime(value) {
  return new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function toDateTimeLocal(value) {
  if (!value) return "";
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export default function BloodBankResponse() {
  const { recipientId } = useParams();
  const [data, setData] = useState(null);
  const [form, setForm] = useState({
    recipientStatus: "",
    offeredQuantity: "",
    unitOfMeasure: "",
    adminRemarks: "",
    expectedCollectionTime: "",
  });
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    getIncomingRequest(recipientId, controller.signal)
      .then((result) => {
        setData(result);
        setForm({
          recipientStatus: ["Available", "Partially Available", "Not Available"].includes(result.recipient.recipientStatus)
            ? result.recipient.recipientStatus
            : "",
          offeredQuantity: result.recipient.offeredQuantity ? String(result.recipient.offeredQuantity) : "",
          unitOfMeasure: result.recipient.unitOfMeasure || result.request.unitOfMeasure,
          adminRemarks: result.recipient.adminRemarks || "",
          expectedCollectionTime: toDateTimeLocal(result.recipient.expectedCollectionTime),
        });
      })
      .catch((requestError) => {
        if (requestError.name !== "AbortError") setError(requestError.message || "Could not load this request.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [recipientId]);

  function updateField(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
    setSuccess("");
  }

  async function submitResponse(event) {
    event.preventDefault();
    if (!data || !form.recipientStatus) return;
    const needsOffer = form.recipientStatus !== "Not Available";
    setSubmitting(true);
    setError("");
    setSuccess("");
    try {
      const response = {
        recipientStatus: form.recipientStatus,
        adminRemarks: form.adminRemarks,
      };
      if (needsOffer) {
        response.offeredQuantity = Number(form.offeredQuantity);
        response.unitOfMeasure = form.unitOfMeasure;
        if (form.expectedCollectionTime) {
          response.expectedCollectionTime = new Date(form.expectedCollectionTime).toISOString();
        }
      }
      const result = await respondToIncomingRequest(recipientId, response);
      setData((current) => ({ ...current, recipient: result.recipient }));
      setSuccess("Response saved. Inventory has not been reduced or reserved.");
      try {
        setData(await getIncomingRequest(recipientId));
      } catch (refreshError) {
        setError(`Response saved, but the latest request details could not be refreshed: ${refreshError.message}`);
      }
    } catch (requestError) {
      setError(requestError.message || "Could not save your response.");
    } finally {
      setSubmitting(false);
    }
  }

  const needsOffer = form.recipientStatus !== "" && form.recipientStatus !== "Not Available";

  return (
    <div className="content-page blood-bank-response-page">
      <div className="page-intro-row">
        <div>
          <span className="section-kicker">HOSPITAL COORDINATION</span>
          <h2>Blood Bank Response</h2>
          <p>Review the request and record your bank's response.</p>
        </div>
        <Link className="button button-outline" to="/incoming-city-requests">Back to incoming requests</Link>
      </div>

      {loading && <section className="panel response-loading">Loading request details…</section>}
      {error && !data && <div className="incoming-error" role="alert">{error}</div>}

      {data && (
        <>
          <section className="panel response-request-panel">
            <div className="panel-heading">
              <div><h3>{data.request.hospitalName}</h3><p>Request ID <span className="mono-text">{data.request.requestId}</span></p></div>
              <span className="status-pill">{data.recipient.recipientStatus}</span>
            </div>
            <div className="response-request-grid">
              <div><span>City</span><strong>{data.request.city}</strong></div>
              <div><span>Product type</span><strong>{data.request.productType}</strong></div>
              <div><span>Blood group</span><strong>{data.request.bloodGroup}</strong></div>
              <div><span>Quantity requested</span><strong>{data.request.quantityRequested} {data.request.unitOfMeasure}</strong></div>
              <div><span>Priority level</span><strong>{data.request.priorityLevel}</strong></div>
              <div><span>Required time</span><strong>{formatDateTime(data.request.requiredDateTime)}</strong></div>
              <div><span>Patient reference ID</span><strong>{data.request.patientReferenceId || "Not provided"}</strong></div>
              <div><span>Current matching inventory</span><strong>{data.stockAvailable} {data.request.unitOfMeasure}</strong></div>
            </div>
          </section>

          <section className="panel response-form-panel">
            <div className="panel-heading">
              <div><h3>Respond to request</h3><p>Select one response after reviewing current inventory.</p></div>
            </div>
            {success && <div className="response-success" role="status">{success}</div>}
            {error && <div className="incoming-error" role="alert">{error}</div>}
            <form className="blood-bank-response-form" onSubmit={submitResponse}>
              <fieldset className="response-options">
                <legend>Bank response <i>*</i></legend>
                {responseOptions.map((option) => (
                  <label key={option.value} className={`response-option${form.recipientStatus === option.value ? " selected" : ""}`}>
                    <input
                      type="radio"
                      name="recipientStatus"
                      value={option.value}
                      required
                      checked={form.recipientStatus === option.value}
                      onChange={updateField}
                    />
                    <span>{option.label}</span>
                  </label>
                ))}
              </fieldset>

              {needsOffer && (
                <div className="response-offer-fields">
                  <label>
                    <span>Offered quantity <i>*</i></span>
                    <input
                      type="number"
                      name="offeredQuantity"
                      min="1"
                      step="1"
                      required
                      value={form.offeredQuantity}
                      onChange={updateField}
                    />
                  </label>
                  <label>
                    <span>Unit of measure <i>*</i></span>
                    <select name="unitOfMeasure" required value={form.unitOfMeasure} onChange={updateField}>
                      {unitsOfMeasure.map((unit) => <option key={unit}>{unit}</option>)}
                    </select>
                  </label>
                  <label>
                    <span>Expected collection time <small>(optional)</small></span>
                    <input
                      type="datetime-local"
                      name="expectedCollectionTime"
                      value={form.expectedCollectionTime}
                      onChange={updateField}
                    />
                  </label>
                  <label className="response-remarks-field">
                    <span>Admin remarks <i>*</i></span>
                    <textarea
                      name="adminRemarks"
                      rows="3"
                      maxLength="1000"
                      required
                      value={form.adminRemarks}
                      onChange={updateField}
                    />
                  </label>
                </div>
              )}

              {!needsOffer && form.recipientStatus === "Not Available" && (
                <label className="response-not-available-remarks">
                  <span>Admin remarks <small>(optional)</small></span>
                  <textarea name="adminRemarks" rows="3" maxLength="1000" value={form.adminRemarks} onChange={updateField} />
                </label>
              )}

              <p className="response-inventory-note">This response is a manual coordination update. It does not reserve inventory or reduce stock.</p>
              <div className="response-submit-row">
                <button type="submit" className="button button-primary" disabled={submitting || loading}>
                  {submitting ? "Saving response..." : "Submit response"}
                </button>
              </div>
            </form>
          </section>
        </>
      )}
    </div>
  );
}
