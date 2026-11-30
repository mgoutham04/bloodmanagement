// Keeps requester demo history available across pages in the current browser tab.
const STORAGE_KEY = "smart-blood-bank-request-history";

export function readRequestHistory() {
  const stored = sessionStorage.getItem(STORAGE_KEY);
  if (!stored) return [];
  const requests = JSON.parse(stored);
  if (!Array.isArray(requests)) throw new Error("The saved demo request history is not a valid list.");
  return requests;
}

export function addRequestToHistory(request) {
  const history = readRequestHistory();
  const nextHistory = [request, ...history.filter((entry) => entry.requestId !== request.requestId)];
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(nextHistory));
}
