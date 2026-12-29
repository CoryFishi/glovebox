import { driveOf, type Kind } from './looks.ts';

/** What an electric car has none of, although the picture has. */
const OF_THE_ENGINE = [
  // Engine
  'engine', 'coil-1', 'coil-2', 'coil-3', 'coil-4', 'coil-5', 'coil-6', 'coil-7', 'coil-8',
  'sensor-crank', 'sensor-cam', 'sensor-knock', 'sensor-oil', 'valve-timing', 'oil-cap', 'oil-filter', 'belt',
  // Air
  'airbox', 'sensor-airflow', 'intake-pipe', 'throttle', 'intake-manifold', 'sensor-pressure',
  // Fuel
  'fuel-tank', 'fuel-pump', 'fuel-cap', 'fuel-line', 'fuel-rail', 'vapor-canister', 'vapor-line', 'valve-purge',
  // Exhaust
  'exhaust-manifold', 'o2-front-1', 'o2-front-2', 'catalyst', 'o2-rear-1', 'o2-rear-2', 'exhaust-pipe', 'silencer',
  'valve-recirculation', 'air-pump',
  // Cooling
  'radiator', 'fan', 'coolant-hoses', 'expansion-tank', 'thermostat', 'sensor-coolant',
] as const;

/** Everything in the 3D cars that can light up on its own. tools/cars writes the models with these names. */
export const PARTS = [
  ...OF_THE_ENGINE,
  // Electrical
  'battery', 'alternator', 'starter', 'main-fuses', 'fuse-box', 'ground', 'wiring', 'engine-computer', 'diagnostic-plug',
  // Transmission
  'gearbox', 'sensor-speed', 'axle-shafts', 'prop-shaft', 'rear-axle',
  // Hybrid
  'motor', 'inverter', 'hybrid-battery', 'hybrid-cable',
  // Wheels and brakes
  'tires', 'brakes-front', 'brakes-rear', 'brake-fluid', 'suspension-front', 'suspension-rear', 'steering',
  // Body
  'headlights', 'taillights', 'wipers', 'washer-tank', 'cabin-filter', 'ac-compressor',
] as const;

export type Part = (typeof PARTS)[number];

/** A diesel lights its fuel without sparks, and its fuel hardly gives off any vapor. */
const OF_GASOLINE = /^(?:coil-|vapor-|valve-purge$)/;

const CYLINDERS = { four: 4, six: 6, eight: 8, hybrid: 4 };

/** The parts of this car that the picture can show. */
export function partsOf(car: Kind): Set<Part> {
  const { body, engine, electric } = car;
  const drive = driveOf(car);
  const twoBanks = engine === 'six' || engine === 'eight';
  const has: Partial<Record<Part, boolean>> = {
    'o2-front-2': twoBanks,
    'o2-rear-2': twoBanks,
    alternator: drive !== 'hybrid' && !electric,
    starter: drive !== 'hybrid' && !electric,
    belt: drive !== 'hybrid',
    'engine-computer': !electric,
    gearbox: !electric,
    'axle-shafts': body !== 'pickup',
    'prop-shaft': body === 'pickup' && !electric,
    'rear-axle': body === 'pickup' && !electric,
  };
  return new Set(
    PARTS.filter((part) => {
      if (electric && (OF_THE_ENGINE as readonly Part[]).includes(part)) return false;
      if (drive === 'diesel' && OF_GASOLINE.test(part)) return false;
      if (part.startsWith('coil-')) return Number(part.slice(5)) <= CYLINDERS[engine];
      if (part === 'motor' || part === 'inverter' || part.startsWith('hybrid-')) return engine === 'hybrid';
      return has[part] ?? true;
    }),
  );
}
