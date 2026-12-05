export type Store = {
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  base_fee_cents: number;
  fee_per_km_cents: number;
  max_distance_km: number;
};

export type Product = {
  id: string;
  name: string;
  description: string;
  price_cents: number;
  image_path: string | null;
  is_available: boolean;
};

export type OrderStatus = 'pending_payment' | 'paid' | 'cancelled' | 'expired';
export type RefundStatus = 'none' | 'pending' | 'succeeded' | 'failed';
export type DeliveryStatus = 'unassigned' | 'assigned' | 'picked_up' | 'delivered' | 'cancelled';

export type OrderPayment = {
  status: string;
  refund_status: RefundStatus;
  refund_amount_cents: number | null;
  refunded_at: string | null;
  last_payment_failed_at: string | null;
};

export type OrderDelivery = {
  status: DeliveryStatus;
  driver_id: string | null;
  driver_first_name: string | null;
  assigned_at: string | null;
  picked_up_at: string | null;
  delivered_at: string | null;
};

export type Order = {
  id: string;
  status: OrderStatus;
  created_at: string;
  payment_due_at: string;
  paid_at: string | null;
  cancelled_at: string | null;
  expired_at: string | null;
  item_count: number;
  items_subtotal_cents: number;
  delivery_distance_km: number;
  delivery_fee_cents: number;
  total_cents: number;
  dropoff_latitude: number;
  dropoff_longitude: number;
  dropoff_note: string;
  payment: OrderPayment | null;
  delivery: OrderDelivery | null;
};

export type OrderItem = {
  product_id: string;
  product_name: string;
  unit_price_cents: number;
  quantity: number;
  line_total_cents: number;
};

export type DropoffSource = 'current' | 'pin';

export type Dropoff = { latitude: number; longitude: number; source: DropoffSource };
