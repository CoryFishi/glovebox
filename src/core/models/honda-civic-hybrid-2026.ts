import type { Fact, Model } from './model.ts';

const oil: Fact = { name: 'Oil', value: '0W-20, from Honda or API SN or higher', supply: 'engine-oil' };
const coolant: Fact = { name: 'Coolant', value: 'Honda Type 2, already mixed 50/50', supply: 'coolant' };
const wheelNuts: Fact = { name: 'Wheel nuts', value: '80 lb ft (108 N·m)' };
const tpms: Fact = { name: 'Afterwards', value: 'Calibrate the tire pressure system in the car’s menu' };

/** Checked against the web manual of the sedan, US models: Maintenance Minder, Specifications and the pages about each job. */
export const civicHybrid: Model = {
  name: '2026 Honda Civic Hybrid',
  words: ['civic', 'hybrid'],
  years: [2026],
  manual: {
    name: '2026 Honda Civic Sedan Hybrid Owner’s Manual',
    url: 'https://techinfo.honda.com/rjanisis/pubs/OM/AH/AT542626IOM/enu/details/131266047-12935.html',
  },
  engines: [],
  display: {
    name: 'Maintenance Minder',
    what: 'The car works out how worn the oil is, and from 15% oil life on it shows a letter and numbers for the work that is due. It names no fixed mileages.',
    codes: [
      { id: 'A', name: 'A', means: 'Change the engine oil.', jobs: ['oil'] },
      {
        id: 'B', name: 'B', means: 'Change the engine oil and the filter. Check brakes, steering, suspension, exhaust, fuel lines, all fluids, and the date on the tire repair kit.',
        jobs: ['oil', 'brake-check', 'chassis-check', 'exhaust-check', 'cooling-check'],
      },
      { id: '1', name: '1', means: 'Rotate the tires.', jobs: ['tire-rotation'] },
      { id: '2', name: '2', means: 'Replace the engine air filter and the dust and pollen filter.', jobs: ['air-filter', 'cabin-filter'] },
      { id: '3', name: '3', means: 'Replace the transmission fluid.', jobs: ['transmission-fluid'] },
      { id: '4', name: '4', means: 'Replace the spark plugs.', jobs: ['spark-plugs'] },
      { id: '5', name: '5', means: 'Replace the engine coolant.', jobs: ['coolant'] },
      { id: '7', name: '7', means: 'Replace the brake fluid.', jobs: ['brake-fluid'] },
    ],
    reset: [
      'Set the power mode to ON and go to the Maintenance Minder screen.',
      'Hold the selector wheel for about 10 seconds until the reset menu shows up.',
      'Choose the work that was done, or all of it, and press the wheel.',
    ],
  },
  hard: 'dusty roads, city air full of soot, or slow driving in the mountains',
  care: [
    { job: 'oil', codes: ['A', 'B'], every: { months: 12 }, page: 'Maintenance Minder', note: 'Code A is for the oil alone, code B also for the filter. Do it at least once a year, even if the car doesn’t ask.' },
    { job: 'tire-rotation', codes: ['1'], page: 'Maintenance Minder' },
    { job: 'air-filter', codes: ['2'], hard: { km: 24_140 }, page: 'Maintenance Minder' },
    { job: 'cabin-filter', codes: ['2'], hard: { km: 24_140 }, page: 'Maintenance Minder' },
    { job: 'transmission-fluid', codes: ['3'], hard: { km: 76_444, months: 36 }, page: 'Maintenance Minder', note: 'Honda asks owners to leave this one to a dealer.' },
    { job: 'spark-plugs', codes: ['4'], page: 'Maintenance Minder' },
    { job: 'coolant', codes: ['5'], page: 'Maintenance Minder' },
    { job: 'brake-fluid', codes: ['7'], every: { months: 36 }, page: 'Maintenance Minder' },
    { job: 'brake-check', codes: ['B'], page: 'Maintenance Minder' },
    { job: 'chassis-check', codes: ['B'], page: 'Maintenance Minder' },
    { job: 'exhaust-check', codes: ['B'], page: 'Maintenance Minder' },
    { job: 'cooling-check', codes: ['B'], page: 'Maintenance Minder' },
    { job: 'look-over', every: { months: 1 }, page: 'Checking Tires', note: 'Oil and coolant at every fill-up, the tires and the battery terminals once a month.' },
    { job: 'wipers', every: { months: 12 }, page: null },
    { job: 'battery-check', every: { months: 12 }, page: null },
  ],
  facts: {
    oil: [
      oil,
      { name: 'Amount with a new filter', value: '4.2 qt (4.0 L)', supply: 'engine-oil', tells: 'amount' },
      { name: 'Amount without', value: '3.9 qt (3.7 L)' },
      { name: 'Drain bolt', value: '30 lb ft (40 N·m)' },
      { name: 'Drain bolt washer', value: 'A new one every time', supply: 'drain-washer', tells: 'new' },
      { name: 'First', value: 'The cover under the engine has to come off' },
      { name: 'Tool', value: 'The filter needs a special wrench, which dealers sell' },
    ],
    'oil-top-up': [
      oil,
      { name: 'Dipstick', value: 'Orange. Wait three minutes after the engine ran.' },
    ],
    coolant: [
      coolant,
      { name: 'Amount', value: '1.46 gal (5.5 L)', supply: 'coolant', tells: 'amount' },
      { name: 'Where', value: 'Into the radiator, under its own cap. The tank holds only 0.16 gal (0.6 L) of it.' },
    ],
    'coolant-top-up': [coolant],
    'hybrid-coolant': [{ name: 'Level', value: 'Above MIN. Below it, only a dealer may refill it.' }],
    'transmission-fluid': [
      { name: 'Fluid', value: 'Honda HEVF-Type 1, no other', supply: 'transmission-fluid' },
      { name: 'Amount', value: '2.3 qt (2.2 L)', supply: 'transmission-fluid', tells: 'amount' },
    ],
    'brake-fluid': [{ name: 'Fluid', value: 'Honda Heavy Duty DOT 3, never DOT 5', supply: 'brake-fluid' }],
    'spark-plugs': [{ name: 'Plugs', value: 'NGK DILZKAR7G11Y', supply: 'spark-plugs' }],
    wipers: [{ name: 'Before you lift them', value: 'Switch the car on and off. Within ten seconds, hold the wiper switch at MIST for more than two seconds.' }],
    'tire-pressure': [
      { name: 'Front', value: '35 psi (240 kPa), cold' },
      { name: 'Rear', value: '33 psi (230 kPa), cold' },
      tpms,
    ],
    'tire-rotation': [wheelNuts, tpms],
    'tire-swap': [wheelNuts, tpms],
    'new-tires': [{ name: 'Size', value: '235/40R18 91W', supply: 'tires' }, wheelNuts, tpms],
    'front-pads': [wheelNuts],
    'rear-pads': [wheelNuts],
    'washer-fluid': [{ name: 'The tank holds', value: '1.6 qt (1.5 L)', supply: 'washer-fluid', tells: 'amount' }],
    'key-battery': [{ name: 'Battery', value: 'CR2032', supply: 'key-battery' }],
    bulb: [
      { name: 'Rear turn signals', value: '21 W, amber', supply: 'taillight-bulb' },
      { name: 'Back-up lights', value: '16 W', supply: 'taillight-bulb' },
      { name: 'Trunk light', value: '5 W' },
      { name: 'Almost all other lights', value: 'LED, which a dealer replaces', supply: ['headlight-bulb', 'front-signal-bulb', 'side-marker-bulb', 'plate-bulb'], tells: 'none' },
    ],
    'air-conditioning': [{ name: 'Refrigerant', value: 'R-1234yf, 15.3 to 17.1 oz (435 to 485 g)' }],
  },
  tips: [
    'If the car stands for long, drive it for more than 30 minutes at least every three months. That keeps the high-voltage battery healthy.',
    'It takes regular gasoline, 87 octane or higher, and the tank holds 10.6 gallons (40 L).',
  ],
};
