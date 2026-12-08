import { apiRequest } from "./apiClient.js";

export const BLOOD_BANK_PROFILE_UPDATED_EVENT = "blood-bank-profile-updated";

export function getMyBloodBankProfile(signal) {
  return apiRequest("/blood-banks/profile", { signal });
}

export function syncCityRequests(signal) {
  return apiRequest("/blood-banks/me/sync-city-requests", {
    method: "POST",
    body: {},
    signal,
  });
}

function notifyProfileUpdated() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(BLOOD_BANK_PROFILE_UPDATED_EVENT));
  }
}

export async function updateMyBloodBankProfile(profile) {
  const savedProfile = await apiRequest("/blood-banks/profile", { method: "PUT", body: profile });
  const synchronization = await syncCityRequests();
  notifyProfileUpdated();
  return { ...savedProfile, ...synchronization, profile: savedProfile.profile };
}

export async function verifyMyBloodBankForDemo() {
  const verification = await apiRequest("/blood-banks/profile/demo-verify", { method: "POST", body: {} });
  const synchronization = await syncCityRequests();
  notifyProfileUpdated();
  return { ...verification, ...synchronization, profile: verification.profile };
}

