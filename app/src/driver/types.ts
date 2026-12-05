export type DeliveryStatus = 'unassigned' | 'assigned' | 'picked_up' | 'delivered' | 'cancelled';

/** A delivery as the driver sees it: only what is needed to complete it (PLAN.md Section 3.2). */
export type Delivery = {
  id: string;
  order_id: string;
  driver_id: string | null;
  status: DeliveryStatus;
  customer_first_name: string;
  item_count: number;
  distance_km: number;
  dropoff_latitude: number;
  dropoff_longitude: number;
  dropoff_note: string;
  created_at: string;
  assigned_at: string | null;
  picked_up_at: string | null;
  delivered_at: string | null;
  cancelled_at: string | null;
  updated_at: string;
};

export type DeliveryItem = {
  product_id: string;
  product_name: string;
  quantity: number;
};

export type DriverStore = {
  name: string;
  address: string;
  latitude: number;
  longitude: number;
};

export type DeliveryEvent = 'assigned' | 'cancelled';
