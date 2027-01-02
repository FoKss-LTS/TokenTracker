import { clearLocalApiAuthToken, getLocalApiAuthHeaders } from "./local-api-auth";

async function request(method, retry = true) {
  const headers = {
    Accept: "application/json",
    ...(await getLocalApiAuthHeaders()),
  };
  const response = await fetch("/functions/tokentracker-pricing", {
    method,
    cache: "no-store",
    headers,
  });
  if (response.status === 401 && retry) {
    clearLocalApiAuthToken();
    return request(method, false);
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(data.code || data.error || "pricing_refresh_failed");
    err.code = data.code || "pricing_refresh_failed";
    err.pricing = data.known_models != null ? data : null;
    throw err;
  }
  return data;
}

export function readLocalPricingStatus() {
  return request("GET");
}

export function refreshLocalPricing() {
  return request("POST");
}
