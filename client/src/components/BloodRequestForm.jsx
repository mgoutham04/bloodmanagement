// Collects operational requester details without collecting patient names.
import { useState } from "react";

const initialValues = {
  requesterName: "",
  city: "",
  patientReferenceId: "",
  phone: "",
  productType: "",
  group: "",
  units: "",
  unitOfMeasure: "",
  requiredAt: "",
  emergencyLevel: "Normal",
  address: "",
  hospitalReferenceNumber: "",
  notes: "",
};

function validate(values) {
  const nextErrors = {};
  if (!values.requesterName.trim()) nextErrors.requesterName = "Enter the hospital or requester name.";
  if (!values.city.trim()) nextErrors.city = "Enter the city where the hospital is located.";
  if (values.patientReferenceId.length > 60) nextErrors.patientReferenceId = "Reference ID must be 60 characters or fewer.";
  if (!values.phone.trim()) nextErrors.phone = "Enter a contact phone number.";
  else if (!/^\+?[0-9\s().-]{7,20}$/.test(values.phone.trim())) nextErrors.phone = "Enter a valid phone number.";
  if (!values.productType) nextErrors.productType = "Select a blood product type.";
  if (!values.group) nextErrors.group = "Select a blood group.";
  if (!values.units || !Number.isInteger(Number(values.units)) || Number(values.units) <= 0) {
    nextErrors.units = "Enter a whole number greater than zero.";
  }
  if (!values.unitOfMeasure) nextErrors.unitOfMeasure = "Select a unit of measure.";
  if (!values.requiredAt) nextErrors.requiredAt = "Choose the required date and time.";
  else if (new Date(values.requiredAt).getTime() <= Date.now()) nextErrors.requiredAt = "Choose a future date and time.";
  if (!values.address.trim()) nextErrors.address = "Enter the hospital address.";
  return nextErrors;
}

export default function BloodRequestForm({ onSubmit }) {
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  function updateField(event) {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: "" }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (isSubmitting) return;
    const nextErrors = validate(values);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setIsSubmitting(true);
    try {
      await onSubmit?.({
        ...values,
        requesterName: values.requesterName.trim(),
        city: values.city.trim(),
        patientReferenceId: values.patientReferenceId.trim(),
        phone: values.phone.trim(),
        units: Number(values.units),
        unitOfMeasure: values.unitOfMeasure,
        address: values.address.trim(),
        hospitalReferenceNumber: values.hospitalReferenceNumber.trim(),
        notes: values.notes.trim(),
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  function fieldError(name) {
    return errors[name] ? <span className="field-error" id={`request-${name}-error`}>{errors[name]}</span> : null;
  }

  return (
    <form className="request-form" onSubmit={handleSubmit} noValidate>
      <div className="form-section-heading"><span>01</span><div><strong>Blood product request details</strong><small>Provide the information the blood bank needs to review this request.</small></div></div>
      <div className="form-fields">
        <label>
          <span>Hospital or requester name <i>*</i></span>
          <input name="requesterName" value={values.requesterName} onChange={updateField} autoComplete="organization" placeholder="Hospital or organization name" required aria-invalid={Boolean(errors.requesterName)} aria-describedby={errors.requesterName ? "request-requesterName-error" : undefined} />
          {fieldError("requesterName")}
        </label>
        <label>
          <span>Hospital city <i>*</i></span>
          <input name="city" autoComplete="address-level2" value={values.city} onChange={updateField} placeholder="City for request distribution" required aria-invalid={Boolean(errors.city)} aria-describedby={errors.city ? "request-city-error" : undefined} />
          {fieldError("city")}
        </label>
        <label>
          <span>Patient reference ID <small>(no patient name)</small></span>
          <input name="patientReferenceId" value={values.patientReferenceId} onChange={updateField} maxLength={60} placeholder="Internal reference only" aria-invalid={Boolean(errors.patientReferenceId)} aria-describedby={errors.patientReferenceId ? "request-patientReferenceId-error" : undefined} />
          {fieldError("patientReferenceId")}
        </label>
        <label>
          <span>Contact phone number <i>*</i></span>
          <input name="phone" type="tel" autoComplete="tel" value={values.phone} onChange={updateField} placeholder="+1 (555) 000-0000" required aria-invalid={Boolean(errors.phone)} aria-describedby={errors.phone ? "request-phone-error" : undefined} />
          {fieldError("phone")}
        </label>
        <label>
          <span>Blood product type <i>*</i></span>
          <select name="productType" value={values.productType} onChange={updateField} required aria-invalid={Boolean(errors.productType)} aria-describedby={errors.productType ? "request-productType-error" : undefined}>
            <option value="">Select product type</option>{["Whole Blood", "Red Blood Cells", "Platelets", "Plasma", "Cryoprecipitate"].map((type) => <option key={type}>{type}</option>)}
          </select>
          {fieldError("productType")}
        </label>
        <label>
          <span>Blood group <i>*</i></span>
          <select name="group" value={values.group} onChange={updateField} required aria-invalid={Boolean(errors.group)} aria-describedby={errors.group ? "request-group-error" : undefined}>
            <option value="">Select group</option>{["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"].map((group) => <option key={group}>{group}</option>)}
          </select>
          {fieldError("group")}
        </label>
        <label>
          <span>Quantity <i>*</i></span>
          <input name="units" type="number" min="1" step="1" value={values.units} onChange={updateField} placeholder="Enter quantity" required aria-invalid={Boolean(errors.units)} aria-describedby={errors.units ? "request-units-error" : undefined} />
          {fieldError("units")}
        </label>
        <label>
          <span>Unit of measure <i>*</i></span>
          <select name="unitOfMeasure" value={values.unitOfMeasure} onChange={updateField} required aria-invalid={Boolean(errors.unitOfMeasure)} aria-describedby={errors.unitOfMeasure ? "request-unitOfMeasure-error" : undefined}>
            <option value="">Select unit</option><option>Unit</option><option>Bag</option><option>Pack</option>
          </select>
          {fieldError("unitOfMeasure")}
        </label>
        <label>
          <span>Required date and time <i>*</i></span>
          <input name="requiredAt" type="datetime-local" value={values.requiredAt} onChange={updateField} required aria-invalid={Boolean(errors.requiredAt)} aria-describedby={errors.requiredAt ? "request-requiredAt-error" : undefined} />
          {fieldError("requiredAt")}
        </label>
        <label>
          <span>Priority level <i>*</i></span>
          <select name="emergencyLevel" value={values.emergencyLevel} onChange={updateField} required>
            <option>Normal</option><option>Urgent</option><option>Critical</option>
          </select>
        </label>
        <label>
          <span>Hospital address <i>*</i></span>
          <input name="address" autoComplete="street-address" value={values.address} onChange={updateField} placeholder="Street, city, postal code" required aria-invalid={Boolean(errors.address)} aria-describedby={errors.address ? "request-address-error" : undefined} />
          {fieldError("address")}
        </label>
        <label>
          <span>Doctor or hospital reference number <small>(optional for prototype)</small></span>
          <input name="hospitalReferenceNumber" value={values.hospitalReferenceNumber} onChange={updateField} maxLength={100} placeholder="Optional reference number" />
        </label>
        <label className="form-full">
          <span>Additional notes <small>(optional, operational details only)</small></span>
          <textarea name="notes" rows="3" maxLength={500} value={values.notes} onChange={updateField} placeholder="Add coordination details. Do not include patient names or medical advice." />
        </label>
      </div>
      <div className="request-safety-notice" role="note">The request does not confirm availability, compatibility, or medical suitability. The blood bank and authorized professionals must verify the request.</div>
      <div className="form-footnote">Enter a patient reference ID only, not the patient’s full name. Avoid unnecessary personal or medical details. This system manages inventory and requests only.</div>
      <button className="button button-primary form-submit" type="submit" disabled={isSubmitting}>{isSubmitting ? "Submitting request…" : "Submit blood product request"} <span>→</span></button>
    </form>
  );
}
