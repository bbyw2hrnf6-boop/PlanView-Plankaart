// Firestore TTL needs a timestamp, not an ISO string. Use the original creation
// time (or reset boundary) so retries, edits and refunds cannot extend retention.
const HOUR = 3_600_000, DAY = 24 * HOUR;
const lifetime = Object.freeze({
  feedback: 90 * DAY, reference: 90 * DAY, rate: HOUR,
  event: 14 * DAY, rollup: 90 * DAY, quota: 2 * DAY, budget: 14 * DAY,
});
export function expiresAt(kind, timestamp) {
  const date = new Date(timestamp + lifetime[kind]);
  if (!Number.isFinite(date.getTime())) throw Error('invalid_retention_date');
  return date;
}
