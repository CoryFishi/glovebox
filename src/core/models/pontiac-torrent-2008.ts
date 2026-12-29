import type { Fact, Model } from './model.ts';

const [V6_34, V6_36] = ['3.4', '3.6'];
const oil: Fact = { name: 'Oil', value: 'SAE 5W-30 that meets GM6094M', supply: 'engine-oil' };
const coolant: Fact = { name: 'Coolant', value: 'DEX-COOL, mixed 50/50 with clean water', supply: 'coolant' };
const wheelNuts: Fact = { name: 'Wheel nuts', value: '100 lb ft (140 N·m)' };
const tireSensors: Fact = { name: 'Afterwards', value: 'Teach the car where each tire sensor is now, see page 5-66' };

/** Checked against pages 5-15 to 5-31, 5-37, 5-47 to 5-50, 5-66, 5-67, 5-105, 5-106 and 6-2 to 6-14 of the manual. */
export const torrent: Model = {
  name: '2008 Pontiac Torrent',
  words: ['torrent'],
  years: [2008],
  manual: {
    name: '2008 Pontiac Torrent Owner Manual',
    url: 'https://contentdelivery.ext.gm.com/content/dam/cope/en_us/public/pdf_assets/active/owners_manuals_browse/2008/2k08torrent.pdf',
  },
  engines: [
    { id: V6_34, name: '3.4-liter V6', tell: 'The 8th character of the VIN is F.' },
    { id: V6_36, name: '3.6-liter V6 (GXP)', tell: 'The 8th character of the VIN is 7.' },
  ],
  display: {
    name: 'Change engine oil light',
    what: 'The car works out from the engine’s turns and temperature when the oil is worn out, and then turns this light on. Change the oil within the next 600 miles.',
    codes: [
      { id: 'oil', name: 'Change engine oil', means: 'Change the oil and filter and do the checks that go with it.', jobs: ['oil', 'tire-rotation', 'brake-check'] },
    ],
    reset: [
      'Turn the key to ON/RUN with the engine off.',
      'Press the gas pedal all the way down and let it go three times within five seconds. The oil light flashes while the system resets.',
      'When the light stops flashing, turn the key to LOCK/OFF. If it stays on after the next start, do it again.',
    ],
  },
  hard: 'heavy city traffic in hot weather, hills or mountains, frequent towing, or taxi and delivery work',
  care: [
    {
      job: 'oil', codes: ['oil'], every: { months: 12 }, page: '6-5',
      note: 'The light decides, but do it at least once a year. If somebody reset it by accident, change the oil 3,000 miles after the last change.',
    },
    { job: 'tire-rotation', codes: ['oil'], withOil: 1, every: { km: 12_875 }, page: '5-67', note: 'Every 5,000 to 8,000 miles.' },
    { job: 'brake-check', codes: ['oil'], withOil: 1, every: { months: 12 }, page: '6-5' },
    { job: 'cabin-filter', withOil: 2, every: { months: 12 }, page: '6-5', note: 'More often on dusty roads.' },
    { job: 'chassis-check', withOil: 2, every: { months: 12 }, page: '6-5' },
    { job: 'cooling-check', withOil: 2, every: { months: 12 }, page: '6-5' },
    { job: 'seat-belts', withOil: 2, every: { months: 12 }, page: '6-5' },
    { job: 'hinges', withOil: 2, every: { months: 12 }, page: '6-5' },
    { job: 'exhaust-check', every: { km: 40_234 }, page: '6-6' },
    { job: 'air-filter', every: { km: 80_467 }, page: '6-6', note: 'Take a look at it at every second oil change, and more often on dusty roads.' },
    { job: 'transmission-fluid', every: { km: 160_934 }, hard: { km: 80_467 }, page: '6-6' },
    { job: 'spark-plugs', every: { km: 160_934 }, page: '6-6', note: 'Have the plug wires checked at the same time.' },
    { job: 'coolant', every: { km: 241_402, months: 60 }, page: '6-6', note: 'The manual says that this can be complex and that a dealer should do it.' },
    { job: 'belt-check', every: { km: 241_402 }, page: '6-6', note: 'The manual asks for the first look at 150,000 miles. Rubber ages too, so on an old car it is worth a look now.' },
    { job: 'look-over', every: { months: 1 }, page: '6-8', note: 'Oil, coolant and washer fluid at every fill-up, the tires once a month.' },
    { job: 'underbody', every: { months: 12 }, page: '6-11', note: 'In spring, after the last salt on the roads.' },
    { job: 'wipers', every: { months: 12 }, page: null, note: 'The manual asks for a look at every second oil change.' },
    { job: 'brake-fluid', every: { months: 36 }, page: null, note: 'The manual names no interval. Brake fluid draws water over the years, so three years is a common rule.' },
    { job: 'battery-check', every: { months: 12 }, page: null },
  ],
  facts: {
    oil: [
      oil,
      { name: 'Amount with a new filter', value: '4.0 qt (3.8 L)', engine: V6_34, supply: 'engine-oil', tells: 'amount' },
      { name: 'Amount with a new filter', value: '5.5 qt (5.2 L)', engine: V6_36, supply: 'engine-oil', tells: 'amount' },
      { name: 'Filter', value: 'ACDelco PF47', engine: V6_34, supply: 'oil-filter' },
      { name: 'Filter', value: 'ACDelco PF48', engine: V6_36, supply: 'oil-filter' },
    ],
    'oil-top-up': [oil],
    coolant: [
      coolant,
      { name: 'Amount', value: '10.5 qt (9.9 L)', engine: V6_34, supply: 'coolant', tells: 'amount' },
      { name: 'Amount', value: '12.5 qt', engine: V6_36, supply: 'coolant', tells: 'amount' },
      { name: 'Filling', value: 'Only as on pages 5-30 and 5-31. The engine warms up with the cap off.' },
    ],
    'coolant-top-up': [coolant],
    'transmission-fluid': [
      { name: 'Fluid', value: 'T-IV (GM 88900925)', engine: V6_34, supply: 'transmission-fluid' },
      { name: 'Fluid', value: 'DEXRON-VI', engine: V6_36, supply: 'transmission-fluid' },
      { name: 'Amount', value: '4.1 qt (3.9 L)', engine: V6_34, supply: 'transmission-fluid', tells: 'amount' },
      { name: 'Amount', value: '9.5 qt (9.0 L)', engine: V6_36, supply: 'transmission-fluid', tells: 'amount' },
    ],
    'brake-fluid': [{ name: 'Fluid', value: 'DOT 3', supply: 'brake-fluid' }],
    'steering-fluid': [
      { name: 'Fluid', value: 'None. This one has electric steering.', engine: V6_34, supply: 'steering-fluid', tells: 'none' },
      { name: 'Fluid', value: 'GM power steering fluid', engine: V6_36, supply: 'steering-fluid' },
    ],
    'axle-fluid': [
      { name: 'Rear axle', value: 'GM 89021677', drive: 'four-wheel', supply: 'axle-fluid' },
      { name: 'Transfer case', value: 'VERSATRAK fluid, GM 12378514', engine: V6_34, drive: 'four-wheel', supply: 'transfer-fluid' },
      { name: 'Transfer case', value: 'SAE 75W-90 synthetic', engine: V6_36, drive: 'four-wheel', supply: 'transfer-fluid' },
    ],
    'air-filter': [
      { name: 'Filter', value: 'ACDelco A1627C', supply: 'air-filter' },
      { name: 'First', value: 'Unplug the air flow sensor and take off the air hose, see page 5-20' },
    ],
    'cabin-filter': [
      { name: 'Filter', value: 'ACDelco CF137', supply: 'cabin-filter' },
      { name: 'Where', value: 'Outside, under the panel below the passenger’s wiper' },
    ],
    'spark-plugs': [
      { name: 'Plugs', value: 'ACDelco 41-101', engine: V6_34, supply: 'spark-plugs' },
      { name: 'Plugs', value: 'ACDelco 41-990', engine: V6_36, supply: 'spark-plugs' },
      { name: 'How many', value: '6', supply: 'spark-plugs', tells: 'amount' },
      { name: 'Gap', value: '0.060 in (1.52 mm)', engine: V6_34 },
      { name: 'Gap', value: '0.040 in (1.01 mm)', engine: V6_36 },
    ],
    battery: [
      { name: 'Battery', value: 'ACDelco 75-6YR', supply: 'battery' },
      { name: 'Before you connect it', value: 'Close all doors and the liftgate' },
      { name: 'Afterwards', value: 'Press unlock on the remote, or the alarm can go off' },
    ],
    bulb: [
      { name: 'Headlights', value: 'H13', supply: 'headlight-bulb' },
      { name: 'Front turn signals', value: '5702A', supply: 'front-signal-bulb' },
      { name: 'Brake, tail, rear turn and back-up lights', value: '3157', supply: 'taillight-bulb' },
      { name: 'Side markers', value: '194', supply: 'side-marker-bulb' },
      { name: 'License plate', value: '9421330', supply: 'plate-bulb' },
      { name: 'At the front, first', value: 'Take out the whole headlight, which three screws hold, see page 5-47' },
    ],
    wipers: [
      { name: 'Driver', value: '24 in', supply: 'wiper-blades' },
      { name: 'Passenger', value: '19 in', supply: 'wiper-blades' },
      { name: 'Rear', value: '15.2 in', supply: 'rear-wiper' },
    ],
    'tire-pressure': [
      { name: 'Pressure', value: 'On the label at the driver’s door' },
      { name: 'Small spare', value: '60 psi (420 kPa)' },
    ],
    'tire-rotation': [wheelNuts, tireSensors],
    'tire-swap': [wheelNuts, tireSensors],
    'new-tires': [{ name: 'Size', value: 'On the label at the driver’s door', supply: 'tires', tells: 'where' }, wheelNuts],
    'front-pads': [wheelNuts],
    'rear-pads': [wheelNuts],
    'air-conditioning': [{ name: 'Refrigerant', value: 'R-134a, the amount is on the label under the hood' }],
    recall: [{ name: 'Where', value: 'At any GM dealer, such as Chevrolet, Buick or GMC' }],
  },
  tips: ['The tank holds 20.5 gallons with front-wheel drive and 16.6 gallons with all-wheel drive.'],
};
