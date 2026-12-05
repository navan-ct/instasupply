import type { BadgeTone } from '@/components';
import { formatItemCount, formatKm } from '@/lib/format';
import type { Delivery, DeliveryStatus } from './types';

/** The driver's status labels (UX.md Section 4.7). Drivers never see unassigned deliveries. */
export const DELIVERY_LABEL: Record<DeliveryStatus, string> = {
  unassigned: 'To pick up',
  assigned: 'To pick up',
  picked_up: 'Picked up',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

export const DELIVERY_TONE: Record<DeliveryStatus, BadgeTone> = {
  unassigned: 'warning',
  assigned: 'warning',
  picked_up: 'progress',
  delivered: 'success',
  cancelled: 'neutral',
};

export const isActiveDelivery = (d: Delivery) => d.status === 'assigned' || d.status === 'picked_up';

/** Picked-up deliveries first, then deliveries to pick up; oldest first within each. */
export function sortActive(a: Delivery, b: Delivery): number {
  if (a.status !== b.status) return a.status === 'picked_up' ? -1 : 1;
  return (a.assigned_at ?? a.created_at).localeCompare(b.assigned_at ?? b.created_at);
}

/** When a finished delivery ended. */
export const endedAt = (d: Delivery) => d.delivered_at ?? d.cancelled_at ?? d.updated_at;

/** Newest first. */
export function sortRecent(a: Delivery, b: Delivery): number {
  return endedAt(b).localeCompare(endedAt(a));
}

/** "3 items · 4.2 km" */
export function deliverySummary(d: Delivery): string {
  return `${formatItemCount(d.item_count)} · ${formatKm(d.distance_km)}`;
}
