import { useEffect, useState } from 'react';

import { supabase } from '@/lib/supabase';

export type DriverLocation = { latitude: number; longitude: number; recorded_at: string };

/**
 * The driver's latest position, live through Realtime. RLS returns it only while the customer's own
 * order is picked up and not yet delivered (PLAN.md Section 5.4).
 */
export function useDriverLocation(driverId: string | null | undefined, enabled: boolean) {
  const [location, setLocation] = useState<DriverLocation | null>(null);

  useEffect(() => {
    if (!enabled || !driverId) return;
    let cancelled = false;
    const load = async () => {
      const { data } = await supabase
        .from('driver_locations')
        .select('latitude, longitude, recorded_at')
        .eq('driver_id', driverId)
        .maybeSingle();
      if (!cancelled && data) setLocation(data as DriverLocation);
    };
    void load();
    const channel = supabase
      .channel(`driver-location:${driverId}:${Date.now()}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'driver_locations', filter: `driver_id=eq.${driverId}` },
        (payload) => {
          const row = payload.new as Partial<DriverLocation>;
          if (row.latitude != null && row.longitude != null && row.recorded_at) {
            setLocation({ latitude: row.latitude, longitude: row.longitude, recorded_at: row.recorded_at });
          }
        },
      )
      .subscribe((status) => {
        // Catch up on anything missed while the live connection was down.
        if (status === 'SUBSCRIBED') void load();
      });
    return () => {
      cancelled = true;
      setLocation(null);
      void supabase.removeChannel(channel);
    };
  }, [driverId, enabled]);

  return enabled ? location : null;
}
