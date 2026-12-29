import { useEffect, useMemo, useRef, type PointerEvent } from 'react';
import type { Looks } from '../core/looks.ts';
import type { Part } from '../core/parts.ts';
import { placesOf } from '../core/places.ts';

/** Where the number comes from, if the reading says something about many parts. One label is found at once, and six are a puzzle. */
export const SOURCES: Record<string, Part> = {
  rpm: 'engine',
  load: 'engine',
  oil_temperature: 'engine',
  timing: 'coil-1',
  coolant: 'sensor-coolant',
  speed: 'sensor-speed',
  air_flow: 'sensor-airflow',
  manifold_pressure: 'sensor-pressure',
  fuel_rail_pressure: 'fuel-rail',
  rear_oxygen_1: 'o2-rear-1',
  rear_oxygen_2: 'o2-rear-1',
  purge: 'valve-purge',
  voltage: 'battery',
  plug_voltage: 'diagnostic-plug',
  hybrid_battery: 'hybrid-battery',
};

/** What a reading is about in the 3D car. */
export function partsOf(id: string, looks: Looks): Part[] {
  // Both trims are about the same mixture.
  const about = placesOf(looks).filter(({ readings }) => readings.includes(id.replace('short_', 'long_')));
  const source = about.filter(({ parts }) => parts.includes(SOURCES[id]!));
  return (source.length > 0 ? source : about).flatMap(({ parts }) => parts);
}

export function usePartsOf(looks: Looks): (id: string) => Part[] {
  return useMemo(() => {
    const known = new Map<string, Part[]>();
    return (id) => {
      const parts = known.get(id) ?? partsOf(id, looks);
      known.set(id, parts);
      return parts;
    };
  }, [looks]);
}

/**
 * Lights up what the mouse is on, or else what has the focus. So a row that
 * was clicked stays lit when the mouse moves away to look at the car.
 */
export function usePointing(onPoint: (parts: Part[] | null) => void) {
  const over = useRef<Part[] | null>(null);
  const on = useRef<Part[] | null>(null);
  const tell = useRef(onPoint);
  tell.current = onPoint;
  useEffect(() => () => tell.current(null), []);

  const point = (at: typeof over, parts: Part[] | null) => {
    at.current = parts?.length ? parts : null;
    tell.current(over.current ?? on.current);
  };
  return (parts: Part[]) => ({
    onPointerMove: ({ pointerType }: PointerEvent) => pointerType === 'mouse' && point(over, parts),
    onPointerLeave: () => point(over, null),
    onFocus: () => point(on, parts),
    onBlur: () => point(on, null),
  });
}
