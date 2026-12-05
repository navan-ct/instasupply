import { formatClock, formatDate, formatMoney } from '@/lib/format';
import type { Order } from './types';

/** The customer's single label for an order (UX.md Section 4.7). */
export type CustomerStatus =
  | 'awaiting_payment'
  | 'confirming'
  | 'under_review'
  | 'finding_driver'
  | 'driver_assigned'
  | 'on_the_way'
  | 'delivered'
  | 'cancelled'
  | 'expired';

export type StatusTone = 'neutral' | 'progress' | 'success' | 'warning' | 'danger';

export const STATUS_LABEL: Record<CustomerStatus, string> = {
  awaiting_payment: 'Awaiting payment',
  confirming: 'Confirming payment',
  under_review: 'Payment under review',
  finding_driver: 'Finding a driver',
  driver_assigned: 'Driver assigned',
  on_the_way: 'On the way',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  expired: 'Expired',
};

export const STATUS_TONE: Record<CustomerStatus, StatusTone> = {
  awaiting_payment: 'warning',
  confirming: 'progress',
  under_review: 'warning',
  finding_driver: 'progress',
  driver_assigned: 'progress',
  on_the_way: 'progress',
  delivered: 'success',
  cancelled: 'neutral',
  expired: 'neutral',
};

/**
 * Combines the order, payment and delivery statuses. `paidOnDevice` is true after PaymentSheet
 * completed on this device and before the server confirmed the payment.
 */
export function customerStatus(order: Order, paidOnDevice = false): CustomerStatus {
  if (order.status === 'cancelled') return 'cancelled';
  if (order.status === 'expired') return 'expired';
  if (order.status === 'pending_payment') {
    if (order.payment?.status === 'succeeded') return 'under_review';
    if (paidOnDevice || order.payment?.status === 'processing') return 'confirming';
    return 'awaiting_payment';
  }
  switch (order.delivery?.status) {
    case 'assigned':
      return 'driver_assigned';
    case 'picked_up':
      return 'on_the_way';
    case 'delivered':
      return 'delivered';
    default:
      return 'finding_driver';
  }
}

export function isActive(status: CustomerStatus): boolean {
  return status !== 'delivered' && status !== 'cancelled' && status !== 'expired';
}

const driverName = (order: Order) => order.delivery?.driver_first_name ?? 'Your driver';

/** The explanation shown under the label. */
export function statusExplanation(status: CustomerStatus, order: Order): string {
  switch (status) {
    case 'awaiting_payment':
      return 'Your order is ready for payment.';
    case 'confirming':
      return 'Confirming your payment…';
    case 'under_review':
      return 'We received your payment, but there was a problem confirming your order.';
    case 'finding_driver':
      return 'Your order is confirmed.';
    case 'driver_assigned':
      return `${driverName(order)} will pick up your order from the store.`;
    case 'on_the_way':
      return `${driverName(order)} is on the way.`;
    case 'delivered':
      return order.delivery?.delivered_at ? `Delivered at ${formatClock(order.delivery.delivered_at)}.` : 'Delivered.';
    case 'cancelled':
      return order.cancelled_at ? `Cancelled at ${formatClock(order.cancelled_at)}.` : 'Cancelled.';
    case 'expired':
      return "This order was cancelled because it wasn't paid for.";
  }
}

/** The refund line shown on cancelled and expired orders. */
export function refundLine(order: Order): string {
  const payment = order.payment;
  const amount = formatMoney(payment?.refund_amount_cents ?? order.total_cents);
  switch (payment?.refund_status ?? 'none') {
    case 'pending':
      return `Your refund of ${amount} is on its way. It usually appears on your statement within 5 to 10 business days.`;
    case 'succeeded':
      return payment?.refunded_at ? `Refunded ${amount} on ${formatDate(payment.refunded_at)}.` : `Refunded ${amount}.`;
    case 'failed':
      return "We couldn't process your refund. Our team is looking into it.";
    default:
      return "You haven't been charged.";
  }
}

/** Short refund status for the order list: "Cancelled · Refunded". */
export function refundShort(order: Order): string | null {
  switch (order.payment?.refund_status ?? 'none') {
    case 'pending':
      return 'Refund in progress';
    case 'succeeded':
      return 'Refunded';
    case 'failed':
      return 'Refund failed';
    default:
      return 'Not charged';
  }
}

/** True while the customer can still pay: unpaid and less than 30 minutes old. */
export function canPayNow(order: Order, now = Date.now()): boolean {
  return (
    order.status === 'pending_payment' &&
    order.payment?.status !== 'succeeded' &&
    order.payment?.status !== 'processing' &&
    now < new Date(order.payment_due_at).getTime()
  );
}

/** Cancellation is possible until the driver picks up the order. */
export function canCancel(order: Order): boolean {
  if (order.status === 'pending_payment') return true;
  if (order.status !== 'paid') return false;
  return order.delivery == null || order.delivery.status === 'unassigned' || order.delivery.status === 'assigned';
}
