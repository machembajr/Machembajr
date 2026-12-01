import { daysBetween } from "./format";

export type ExpiryState = "none" | "valid" | "soon" | "expired";
/** soon = within 30 days */
export function expiryState(expiry: string | null, today: string): { state: ExpiryState; days: number | null } {
  if (!expiry) return { state: "none", days: null };
  const d = daysBetween(today, expiry);
  return { state: d < 0 ? "expired" : d <= 30 ? "soon" : "valid", days: d };
}
