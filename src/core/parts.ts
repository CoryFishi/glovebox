import { core } from './core.ts';
import type { Kind } from './looks.ts';

/** Everything in the 3D cars that can light up on its own. tools/cars writes the models with these names. */
export const PARTS: readonly ["engine", "coil-1", "coil-2", "coil-3", "coil-4", "coil-5", "coil-6", "coil-7", "coil-8", "sensor-crank", "sensor-cam", "sensor-knock", "sensor-oil", "valve-timing", "oil-cap", "oil-filter", "belt", "airbox", "sensor-airflow", "intake-pipe", "throttle", "intake-manifold", "sensor-pressure", "fuel-tank", "fuel-pump", "fuel-cap", "fuel-line", "fuel-rail", "vapor-canister", "vapor-line", "valve-purge", "exhaust-manifold", "o2-front-1", "o2-front-2", "catalyst", "o2-rear-1", "o2-rear-2", "exhaust-pipe", "silencer", "valve-recirculation", "air-pump", "radiator", "fan", "coolant-hoses", "expansion-tank", "thermostat", "sensor-coolant", "battery", "alternator", "starter", "main-fuses", "fuse-box", "ground", "wiring", "engine-computer", "diagnostic-plug", "gearbox", "sensor-speed", "axle-shafts", "prop-shaft", "rear-axle", "motor", "inverter", "hybrid-battery", "hybrid-cable", "tires", "brakes-front", "brakes-rear", "brake-fluid", "suspension-front", "suspension-rear", "steering", "headlights", "taillights", "wipers", "washer-tank", "cabin-filter", "ac-compressor"] = core.constant('parts', 'PARTS');
export type Part = (typeof PARTS)[number];
/** The parts of this car that the picture can show. */
export const partsOf: (car: Kind) => Set<Part> = core.of('parts', 'partsOf');
