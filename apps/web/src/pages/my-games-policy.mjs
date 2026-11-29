export const SUBSCRIPTION_GRACE_MS = 7 * 24 * 60 * 60 * 1000;

export function statusAt(item, now) {
  if (item.status !== "cancelled" && item.endsAt !== null && item.endsAt <= now &&
      ["active", "exhausted", "paused"].includes(item.status)) return "expired";
  return item.status;
}

export function isVisibleSubscription(item, now) {
  if (statusAt(item, now) !== "expired" || item.endsAt === null) return true;
  return now < item.endsAt + SUBSCRIPTION_GRACE_MS;
}

export function nextLocalSubscriptionChange(items, now) {
  const deadlines = [];
  for (const item of items) {
    if (["active", "exhausted", "paused"].includes(item.status) && item.endsAt !== null && item.endsAt > now) {
      deadlines.push(item.endsAt);
    }
    if (statusAt(item, now) === "expired" && item.endsAt !== null) {
      const hideAt = item.endsAt + SUBSCRIPTION_GRACE_MS;
      if (hideAt > now) deadlines.push(hideAt);
    }
  }
  return deadlines.length ? Math.min(...deadlines) : null;
}
