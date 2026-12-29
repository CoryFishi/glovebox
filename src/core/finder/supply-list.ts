import type { About } from './supplies.ts';

const EACH_WHEEL = 'Say which wheel it is for. Left and right can be different.';
const BOTH_SIDES = 'Buy two, so that both sides are new.';
const ALIGN = 'Afterwards the wheels have to be aligned.';
const SAME_PLUG = 'Compare the plug and the shape with the old one.';
const SAME_BULB = 'Compare the bottom with the old one before you leave the store.';
const CORE = 'Bring the old one along. Stores charge a deposit for it and give it back.';
const IN_MANUAL = 'The owner’s manual names it.';
const ON_BULB = 'The number is on the old bulb, and in the owner’s manual.';
/** Nobody has to look up which one fits. */
export const ANY_BRAND = 'Any brand will do.';
const GEAR_NAME = 'Look for the exact name of the fluid on the bottle. “Fits all cars” is not enough.';

/** What gets bought for a car, in the words of a store. The ids are in people's shopping lists, so they stay as they are. */
export const SUPPLIES = {
  'engine-oil': {
    name: 'Engine oil', words: ['motor oil', 'synthetic oil'], jobs: ['oil', 'oil-top-up'], places: ['oil'],
    tell: 'The owner’s manual names the grade. It is often on the oil cap too.',
    check: ['The grade is on the front of the bottle, and what it is approved for on the back.', 'A jug with 5 quarts usually costs less than single ones.'],
  },
  'oil-filter': {
    name: 'Oil filter', jobs: ['oil'], places: ['oil-filter'],
    check: ['The rubber ring has to be as wide as the one on the old filter.', 'A filter without a metal can comes with new rings. Use them all.'],
  },
  'drain-washer': {
    name: 'Drain plug washer', words: ['crush washer', 'drain bolt gasket', 'sealing ring'], jobs: [], maybe: { oil: 'If your drain plug has one' }, places: ['oil'],
    what: 'Seals the plug where the old oil runs out.',
    check: ['The hole has to be as wide as in the old one.'],
  },
  coolant: {
    name: 'Coolant', words: ['antifreeze', 'radiator fluid', 'dexcool'], jobs: ['coolant', 'coolant-top-up'], places: ['coolant-tank'],
    what: 'Carries the heat out of the engine, and doesn’t freeze in winter.',
    tell: 'The owner’s manual names the type.',
    check: ['Go by the type, not by the color. Two different types can look the same.', '“50/50” is ready to pour. Concentrate needs the same amount of clean water.'],
  },
  'brake-fluid': {
    name: 'Brake fluid', words: ['dot 3', 'dot 4'], jobs: ['brake-fluid'], places: ['brake-fluid'],
    tell: 'The cap of its tank says which one: DOT 3 or DOT 4.',
    check: ['Never take DOT 5 in place of DOT 3 or DOT 4.', 'Buy a small, sealed bottle. Once it is open, the fluid draws water from the air.'],
  },
  'transmission-fluid': {
    name: 'Transmission fluid', words: ['atf', 'gearbox oil', 'cvt fluid'], jobs: ['transmission-fluid'], places: ['transmission'],
    what: 'Lets the transmission shift, and keeps its gears from wearing.',
    tell: IN_MANUAL,
    check: [GEAR_NAME],
  },
  'steering-fluid': {
    name: 'Power steering fluid', words: ['steering oil'], jobs: ['steering-fluid'], places: ['steering'],
    what: 'Helps you turn the wheel. Cars with electric steering have none.',
    tell: 'The cap of its tank or the owner’s manual names it.',
    check: ['Some cars take transmission fluid, others must not get any. So the name on the bottle has to be the right one.'],
  },
  'axle-fluid': {
    name: 'Rear axle fluid', words: ['differential fluid', 'gear oil'], jobs: [], maybe: { 'axle-fluid': 'If the engine drives the rear wheels' }, places: ['drive-shafts'],
    what: 'Keeps the gears between the rear wheels from wearing.',
    tell: IN_MANUAL,
    check: [GEAR_NAME],
  },
  'transfer-fluid': {
    name: 'Transfer case fluid', words: ['transfer case oil', 'gear oil'], jobs: [], maybe: { 'axle-fluid': 'If all four wheels are driven' }, places: ['transmission'],
    what: 'Keeps the gears from wearing that share the power out between front and rear.',
    tell: IN_MANUAL,
    check: [GEAR_NAME],
  },
  'washer-fluid': {
    name: 'Washer fluid', words: ['wiper fluid', 'windshield cleaner'], jobs: ['washer-fluid'], maybe: { 'look-over': 'If it is low' }, places: ['washer-fluid'],
    tell: ANY_BRAND,
    check: ['In winter, take one that doesn’t freeze where you live. The label says down to how many degrees.'],
  },
  'throttle-cleaner': {
    name: 'Throttle cleaner', words: ['throttle body cleaner'], jobs: ['throttle-cleaning'], places: ['throttle'],
    what: 'Takes the soot out of the throttle.',
    tell: ANY_BRAND,
    check: ['“Throttle body” has to be on the can. Carburetor cleaner can harm the coating inside.'],
  },
  grease: {
    name: 'White lithium grease', words: ['hinge grease', 'spray grease', 'lubricant'], jobs: ['hinges'], places: [],
    what: 'Keeps the hinges of doors and hood from squeaking and rusting.',
    tell: ANY_BRAND,
    check: ['A can with a thin tube gets into the hinges best.'],
  },

  'air-filter': {
    name: 'Engine air filter', words: ['air cleaner element'], jobs: ['air-filter'], places: ['air-filter'],
    check: ['Compare the shape and the height with the old one. The same model can have another filter with another engine.'],
  },
  'cabin-filter': {
    name: 'Cabin air filter', words: ['pollen filter', 'dust filter', 'ac filter', 'hvac filter', 'interior'], jobs: ['cabin-filter'], places: ['cabin-filter'],
    check: ['Compare the length, the width and the height with the old one.', 'One with charcoal also holds back smells.'],
  },
  'fuel-filter': {
    name: 'Fuel filter', words: ['gas filter', 'diesel filter'], jobs: ['fuel-filter'], places: ['fuel-line'],
    what: 'Catches dirt in the fuel before it gets to the engine.',
    check: ['In many cars it sits in the tank together with the pump. Then stores don’t sell it alone.'],
  },

  'spark-plugs': {
    name: 'Spark plugs', words: ['sparkplug', 'ignition plugs'], jobs: ['spark-plugs'], places: ['coils'],
    what: 'Make the sparks that light the fuel.',
    tell: 'The owner’s manual names the type.',
    check: ['Buy one for each cylinder, all of the same kind.', 'Measure the gap before you put them in, even if the box says that it is set.'],
  },
  'ignition-coil': {
    name: 'Ignition coil', words: ['coil pack', 'misfire'], jobs: [], places: ['coils'],
    what: 'Makes the high voltage for the sparks.',
    check: ['Some engines have one for each spark plug, others one block for all. Compare it with the old one.'],
  },
  'drive-belt': {
    name: 'Drive belt', words: ['serpentine belt', 'fan belt', 'alternator belt', 'v belt', 'accessory belt'], jobs: ['drive-belt'], places: ['drive-belt'],
    tell: 'Its number is often printed on the back of the old one.',
    check: ['Count the ribs and compare the length with the old one.'],
  },
  'belt-tensioner': {
    name: 'Belt tensioner', words: ['tensioner pulley'], jobs: [], maybe: { 'drive-belt': 'If the old one is loose or noisy' }, places: ['drive-belt'],
    what: 'Keeps the drive belt tight.',
    check: ['Compare it with the old one. The same model can have another one with another engine.'],
  },
  'timing-belt': {
    name: 'Timing belt', words: ['cam belt', 'timing kit'], jobs: ['timing-belt'], places: ['engine'],
    what: 'Keeps the valves in step with the pistons.',
    check: ['Many engines have a chain instead, which isn’t changed on a schedule.', 'Water pump and tensioner are best changed with it. Many kits have all of them.'],
  },
  'crank-sensor': { name: 'Crankshaft sensor', words: ['crankshaft position sensor', 'crank sensor', 'ckp'], jobs: [], places: ['crank-sensor'], check: [SAME_PLUG] },
  'cam-sensor': {
    name: 'Camshaft sensor', words: ['camshaft position sensor', 'cam sensor', 'cmp'], jobs: [], places: ['cam-sensor'],
    check: ['Some engines have several. The code says which one it means.', SAME_PLUG],
  },
  'valve-timing-solenoid': {
    name: 'Valve timing solenoid', words: ['vvt solenoid', 'oil control valve', 'variable valve timing'], jobs: [], places: ['valve-timing'],
    check: ['There can be one for the intake side and one for the exhaust side. The code says which one it means.'],
  },
  'knock-sensor': { name: 'Knock sensor', words: ['ping sensor'], jobs: [], places: ['knock-sensor'], check: ['Some engines have two. The code says which one it means.', SAME_PLUG] },
  'oil-sensor': {
    name: 'Oil pressure sensor', words: ['oil pressure switch', 'oil sending unit', 'oil sender'], jobs: [], places: ['oil-sensor'],
    check: ['Some cars have a switch for the warning light, others a sensor for a gauge. Compare the plug.'],
  },

  'air-flow-sensor': {
    name: 'Air flow sensor', words: ['mass air flow sensor', 'maf sensor', 'airflow meter'], jobs: [], places: ['air-flow-sensor'],
    check: ['Cleaning the old one with air flow sensor cleaner often helps, and costs much less.', 'It comes alone or in its piece of pipe. Compare it with the old one.'],
  },
  'intake-hose': {
    name: 'Air intake hose', words: ['intake boot', 'intake pipe', 'air duct', 'air tube'], jobs: [], places: ['intake-hose'],
    check: ['It has to fit the engine as well. Count the small hoses that plug into the old one.'],
  },
  'throttle-body': {
    name: 'Throttle body', words: ['throttle valve', 'electronic throttle'], jobs: [], places: ['throttle'],
    check: ['Try cleaning the old one first.', 'Many cars have to learn the new one before they idle well. Ask how that goes on this one.'],
  },
  'intake-gasket': {
    name: 'Intake manifold gasket', words: ['intake seal', 'manifold gasket set'], jobs: [], places: ['intake-manifold'],
    what: 'Seals the intake manifold, so that the engine breathes no extra air.',
    check: ['Some engines have an upper and a lower one. Ask which ones are in the set.'],
  },
  'pressure-sensor': { name: 'Intake pressure sensor', words: ['map sensor', 'manifold pressure sensor'], jobs: [], places: ['pressure-sensor'], check: [SAME_PLUG] },
  'gas-cap': {
    name: 'Gas cap', words: ['fuel cap', 'filler cap', 'tank cap'], jobs: [], places: ['fuel-cap'],
    check: ['It has to lock like the old one. One that almost fits brings the light back.'],
  },
  'fuel-pump': {
    name: 'Fuel pump', words: ['gas pump', 'fuel pump module'], jobs: [], places: ['fuel-pump'],
    check: ['It comes alone, or as a unit with the fuel gauge. Compare it with the old one, and ask for the seal of the tank.'],
  },
  'fuel-injector': {
    name: 'Fuel injector', words: ['injection nozzle'], jobs: [], places: ['injectors'],
    what: 'Sprays just the right amount of fuel into one cylinder.',
    check: ['New seals have to go in with it. See if they are in the box.', SAME_PLUG],
  },
  'purge-valve': {
    name: 'Purge valve', words: ['purge solenoid', 'evap valve', 'canister valve'], jobs: [], places: ['purge-valve'],
    check: ['Compare the plug and the ends for the hoses with the old one.'],
  },
  'vapor-canister': { name: 'Vapor canister', words: ['charcoal canister', 'evap canister'], jobs: [], places: ['vapor-canister'], check: ['Compare the ends for the hoses with the old one.'] },

  'front-oxygen-sensor': {
    name: 'Front oxygen sensor', words: ['upstream o2 sensor', 'air fuel ratio sensor', 'lambda'], jobs: [], places: ['front-oxygen'],
    check: ['Stores call it “upstream”, because it sits before the catalytic converter.', 'A V6 or V8 can have one on each side. The code says which side it means: bank 1 or bank 2.'],
  },
  'rear-oxygen-sensor': {
    name: 'Rear oxygen sensor', words: ['downstream o2 sensor', 'lambda'], jobs: [], places: ['rear-oxygen'],
    check: ['Stores call it “downstream”, because it sits after the catalytic converter.', 'A V6 or V8 can have one on each side. The code says which side it means: bank 1 or bank 2.'],
  },
  'catalytic-converter': {
    name: 'Catalytic converter', words: ['cat', 'catalyst'], jobs: [], places: ['catalyst'],
    check: [
      'It costs a lot, and a leak or a sensor can set the same code. Have it tested first.',
      'In the US, the carmaker has to cover it for 8 years or 80,000 miles.',
      'California and a few other states only allow some of them. Ask which ones yours does.',
    ],
  },
  muffler: {
    name: 'Muffler', words: ['silencer', 'exhaust', 'tailpipe'], jobs: [], places: ['exhaust-pipe'],
    what: 'Keeps the exhaust quiet.',
    check: ['Some are bolted on, others have to be welded. Look at the old one first.'],
  },
  'recirculation-valve': {
    name: 'EGR valve', words: ['exhaust gas recirculation valve'], jobs: [], places: ['recirculation'],
    check: ['It needs a new gasket. See if there is one in the box.'],
  },

  thermostat: {
    name: 'Thermostat', jobs: [], places: ['thermostat'],
    check: ['The temperature on it has to be the same as on the old one.', 'It needs a new gasket. See if there is one in the box.', 'Some coolant runs out, so buy that too.'],
  },
  'coolant-sensor': {
    name: 'Coolant temperature sensor', words: ['engine temperature sensor', 'temp sensor', 'ect'], jobs: [], places: ['coolant-sensor'],
    check: ['Some cars have a second one for the gauge. Compare the plug.'],
  },
  'water-pump': {
    name: 'Water pump', words: ['coolant pump'], jobs: [], places: ['engine'],
    what: 'Pushes the coolant through the engine and the radiator.',
    check: ['It needs a new gasket and new coolant. See if the gasket is in the box.'],
  },
  radiator: {
    name: 'Radiator', jobs: [], places: ['radiator'],
    check: ['Compare the size and the ends for the hoses. Cars with an automatic transmission often have two more.'],
  },
  'radiator-hose': {
    name: 'Radiator hose', words: ['coolant hose', 'upper hose', 'lower hose'], jobs: [], places: ['coolant-hoses'],
    what: 'Carries coolant between the engine and the radiator.',
    check: ['The upper and the lower one have different shapes. Say which one you need.'],
  },
  'coolant-tank': {
    name: 'Coolant tank', words: ['coolant reservoir', 'expansion tank', 'overflow bottle'], jobs: [], places: ['coolant-tank'],
    check: ['Ask if the cap comes with it.'],
  },
  'cooling-fan': {
    name: 'Cooling fan', words: ['radiator fan', 'fan motor'], jobs: [], places: ['fan'],
    check: ['It comes as a motor alone, or with blades and frame. Some cars have two.'],
  },

  battery: {
    name: '12-volt battery', words: ['car battery', 'starter battery', 'agm'], jobs: ['battery'], places: ['battery'],
    tell: 'The label on the old one names the size.',
    check: ['The size on the label has to be the same, such as 75 or H6, and the plus pole on the same side.', 'If the old one says AGM, the new one has to say it too.', CORE],
  },
  'battery-terminals': {
    name: 'Battery terminals', words: ['battery clamp', 'battery connector', 'battery cable end'], jobs: [], places: ['battery'],
    what: 'Hold the cables on the battery.',
    check: ['Batteries with posts on top and with screws on the side need different ones.'],
  },
  alternator: { name: 'Alternator', words: ['generator'], jobs: [], places: ['alternator'], check: ['It has to make at least as many amps as the old one.', CORE] },
  starter: { name: 'Starter', words: ['starter motor'], jobs: [], places: ['starter'], check: ['Have the battery tested first. A weak one looks just like a bad starter.', CORE] },
  fuses: {
    name: 'Fuses', words: ['blade fuse'], jobs: [], places: ['fuses'],
    what: 'Cut the power when too much of it flows.',
    tell: 'The number on the old one says how strong it has to be.',
    check: ['The number on it has to be the same. A stronger one can start a fire.', 'They come in several sizes, so take the old one along.'],
  },
  'key-battery': {
    name: 'Key battery', words: ['key fob battery', 'remote battery', 'coin cell', 'cr2032'], jobs: ['key-battery'], places: [],
    what: 'Powers the remote in your key.',
    tell: 'The number is on the old one, often CR2032.',
    check: ['The number has to be the same. CR2032 and CR2025 look alike, but one is thicker.', 'Keep it away from small children. Swallowing one is dangerous.'],
  },
  'headlight-bulb': {
    name: 'Headlight bulb', words: ['headlamp', 'low beam', 'high beam'], jobs: [], maybe: { bulb: 'If a headlight is out' }, places: ['headlights'],
    what: 'Lights the road.',
    tell: ON_BULB,
    check: [SAME_BULB, 'Change both sides, or one will be brighter than the other.'],
  },
  'front-signal-bulb': {
    name: 'Front turn signal bulb', words: ['blinker', 'indicator'], jobs: [], maybe: { bulb: 'If a front turn signal is out' }, places: ['headlights'],
    what: 'Shows others that you’re about to turn.',
    tell: ON_BULB,
    check: [SAME_BULB],
  },
  'taillight-bulb': {
    name: 'Taillight bulb', words: ['brake light bulb', 'stop light', 'tail lamp', 'rear light', 'reverse light', 'back-up light', 'rear blinker'],
    jobs: [], maybe: { bulb: 'If a light at the back is out' }, places: ['taillights'],
    what: 'Shows others where you are, and when you brake.',
    tell: ON_BULB,
    check: [SAME_BULB],
  },
  'side-marker-bulb': {
    name: 'Side marker bulb', words: ['side light'], jobs: [], maybe: { bulb: 'If a side marker is out' }, places: ['headlights'],
    what: 'Shows others the side of your car in the dark.',
    tell: ON_BULB,
    check: [SAME_BULB],
  },
  'plate-bulb': {
    name: 'License plate bulb', words: ['number plate light', 'tag light'], jobs: [], maybe: { bulb: 'If the license plate is dark' }, places: ['taillights'],
    what: 'Lights the license plate at night.',
    tell: ON_BULB,
    check: [SAME_BULB],
  },

  'front-pads': {
    name: 'Front brake pads', words: ['disc pads', 'brake linings'], jobs: ['front-pads'], places: ['front-brakes'],
    what: 'Press against the rotors to slow the front wheels.',
    check: ['One box is for both front wheels.', 'The same model can have brakes of different sizes. Compare the shape with the old ones.'],
  },
  'front-rotors': {
    name: 'Front brake rotors', words: ['brake discs', 'disks'], jobs: [], maybe: { 'front-pads': 'If the old ones are worn' }, places: ['front-brakes'],
    what: 'Turn with the front wheels. The pads squeeze them to slow the car.',
    check: [BOTH_SIDES, 'Measure how wide the old one is. The same model can have brakes of different sizes.'],
  },
  'rear-pads': {
    name: 'Rear brake pads', words: ['brake shoes', 'disc pads', 'back brakes', 'brake linings'], jobs: ['rear-pads'], places: ['rear-brakes'],
    what: 'Press against the rotors to slow the rear wheels.',
    check: ['One box is for both rear wheels.', 'Some cars have drums at the back. Those take shoes instead of pads.'],
  },
  'rear-rotors': {
    name: 'Rear brake rotors', words: ['brake discs', 'disks', 'brake drums'], jobs: [], maybe: { 'rear-pads': 'If the old ones are worn' }, places: ['rear-brakes'],
    what: 'Turn with the rear wheels. The pads squeeze them to slow the car.',
    check: [BOTH_SIDES, 'Measure how wide the old one is. The same model can have brakes of different sizes.'],
  },
  'brake-caliper': {
    name: 'Brake caliper', jobs: [], places: ['front-brakes'],
    what: 'Squeezes the brake pads against the rotor.',
    check: [EACH_WHEEL, CORE],
  },
  tires: {
    name: 'Tires', words: ['tyres', 'winter tires', 'snow tires', 'summer tires', 'all season tires'], jobs: ['new-tires'], places: ['tires'],
    tell: 'The size is on the label at the driver’s door.',
    check: [
      'The whole size has to match the label at the driver’s door, such as 235/65R17.',
      'The number and the letter after it, such as 103T, may be higher but not lower.',
      'Buy at least two, and all four if every wheel is driven.',
    ],
  },
  'tire-sensor': {
    name: 'Tire pressure sensor', words: ['tpms sensor', 'valve sensor'], jobs: [], places: ['tires'],
    what: 'Measures the pressure in one tire and warns when it is low.',
    check: ['It has to send on the frequency of your car, and the car has to learn it. Ask if the shop does that.'],
  },
  'wheel-nuts': {
    name: 'Wheel nuts', words: ['lug nuts', 'wheel bolts', 'wheel lock'], jobs: [], places: ['tires'],
    what: 'Hold the wheels on.',
    check: ['The thread and the side that touches the wheel have to be the same. Take an old one along.'],
  },
  'wheel-speed-sensor': {
    name: 'Wheel speed sensor', words: ['abs sensor'], jobs: [], places: ['speed-sensor'],
    what: 'Measures how fast one wheel turns, so that the brakes don’t lock.',
    check: [EACH_WHEEL, 'In many cars it is part of the wheel bearing.'],
  },
  'wheel-bearing': {
    name: 'Wheel bearing', words: ['wheel hub', 'hub assembly'], jobs: [], places: ['front-suspension'],
    what: 'Lets a wheel turn freely.',
    check: ['Say if it is for the front or the rear.', 'Many come as one piece with the hub and the speed sensor.'],
  },
  'front-struts': {
    name: 'Front struts', words: ['shock absorber', 'strut assembly', 'front shocks'], jobs: [], places: ['front-suspension'],
    what: 'Springs and shock absorbers in one. They keep the front wheels on the road.',
    check: [BOTH_SIDES, 'Take complete ones with the spring on them. Taking a spring off is dangerous.', ALIGN],
  },
  'rear-shocks': {
    name: 'Rear shocks', words: ['shock absorber', 'damper', 'rear struts'], jobs: [], places: ['rear-suspension'],
    what: 'Keep the rear of the car from bouncing.',
    check: [BOTH_SIDES],
  },
  'stabilizer-links': {
    name: 'Stabilizer bar links', words: ['sway bar link', 'end link', 'anti roll bar'], jobs: [], places: ['front-suspension'],
    what: 'Tie the wheels to the bar that keeps the car level in turns.',
    check: ['Say if they are for the front or the rear.', BOTH_SIDES],
  },
  'control-arm': {
    name: 'Control arm', words: ['ball joint', 'bushing', 'wishbone'], jobs: [], places: ['front-suspension'],
    what: 'Holds a front wheel in its place.',
    check: [EACH_WHEEL, 'Take one with the ball joint and the bushings in it.', ALIGN],
  },
  'tie-rod-end': {
    name: 'Tie rod end', words: ['outer tie rod', 'inner tie rod', 'track rod'], jobs: [], places: ['steering'],
    what: 'Turns a front wheel when you turn the steering wheel.',
    check: ['There is an inner and an outer one. Say which one you need.', ALIGN],
  },
  'cv-axle': {
    name: 'CV axle', words: ['half shaft', 'drive shaft', 'cv joint', 'cv boot'], jobs: [], places: ['drive-shafts'],
    what: 'Carries the power from the transmission to one wheel.',
    check: [EACH_WHEEL, CORE],
  },

  'wiper-blades': {
    name: 'Wiper blades', words: ['windshield wipers', 'wiper refill'], jobs: ['wipers'], places: ['wipers'],
    tell: 'Measure the old ones, or let the store look up the lengths.',
    check: ['The driver’s side often needs a longer one than the passenger’s.', 'Compare how they clip on. Most boxes have parts for several kinds of arms.'],
  },
  'rear-wiper': {
    name: 'Rear wiper blade', words: ['back wiper'], jobs: [], maybe: { wipers: 'If the one at the back streaks too' }, places: [], bodies: ['suv', 'hatchback', 'wagon', 'minivan'],
    what: 'Keeps the rear window clear.',
    tell: 'Measure the old one, or let the store look up the length.',
    check: ['It often clips on in its own way. Compare it with the old one.'],
  },
  'washer-pump': {
    name: 'Washer pump', words: ['windshield washer pump', 'wiper fluid pump'], jobs: [], places: ['washer-fluid'],
    what: 'Pumps the washer fluid up to the windshield.',
    check: ['Compare the plug and the ends for the hoses with the old one.'],
  },
} satisfies Record<string, About>;
