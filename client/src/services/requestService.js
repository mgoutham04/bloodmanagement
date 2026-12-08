import { apiRequest } from "./apiClient.js";

export async function createBloodRequest(request) {
  return apiRequest("/requests", { method: "POST", body: request });
}

export async function getRequests(filters = {}, signal) {
  const query = new URLSearchParams(
    Object.entries(filters).filter(([, value]) => value !== "" && value !== undefined),
  );
  const queryString = query.toString();
  return apiRequest(`/requests${queryString ? `?${queryString}` : ""}`, { signal });
}

export async function getMyRequests(signal) {
  return apiRequest("/requests/my-requests", { signal });
}

export async function cancelMyRequest(requestId, cancellationReason) {
  const body = cancellationReason ? { cancellationReason } : {};
  return apiRequest(`/requests/${encodeURIComponent(requestId)}/cancel`, {
    method: "PATCH",
    body,
  });
}

export async function getRequest(requestId, signal) {
  return apiRequest(`/requests/${encodeURIComponent(requestId)}`, { signal });
}

export async function updateRequestStatus(requestId, update) {
  return apiRequest(`/requests/${encodeURIComponent(requestId)}/status`, {
    method: "PUT",
    body: update,
  });
}

export async function getRequestOffers(signal) {
  return apiRequest("/requests/offers", { signal });
}

export async function selectRequestOffer(requestId, offerId) {
  return apiRequest(
    `/requests/${encodeURIComponent(requestId)}/offers/${encodeURIComponent(offerId)}/select`,
    { method: "POST" },
  );
}

export async function getIncomingRequests(filters = {}, signal) {
  const query = new URLSearchParams(
    Object.entries(filters).filter(([, value]) => value !== "" && value !== undefined),
  );
  const queryString = query.toString();
  return apiRequest(`/requests/incoming${queryString ? `?${queryString}` : ""}`, { signal });
}

export async function getIncomingRequest(recipientId, signal) {
  return apiRequest(`/requests/incoming/${encodeURIComponent(recipientId)}`, { signal });
}

export async function respondToIncomingRequest(recipientId, response) {
  return apiRequest(`/requests/incoming/${encodeURIComponent(recipientId)}/response`, {
    method: "PATCH",
    body: response,
  });
}
