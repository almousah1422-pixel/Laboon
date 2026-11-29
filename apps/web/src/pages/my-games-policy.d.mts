import type {SubscriptionView} from '../../../../packages/shared-types/subscriptions.js';
export const SUBSCRIPTION_GRACE_MS: number;
export function statusAt(item: SubscriptionView, now: number): SubscriptionView['status'];
export function isVisibleSubscription(item: SubscriptionView, now: number): boolean;
export function nextLocalSubscriptionChange(items: SubscriptionView[], now: number): number|null;
