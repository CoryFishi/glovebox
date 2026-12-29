import { WITH_ENGINE, WITH_SPARKS } from './looks.ts';
import type { About, Cause } from './symptoms.ts';

// Causes that several symptoms share. One wording each, so the same trouble doesn't go by two names.
const LOW_OIL: Cause = {
  text: 'Low engine oil', place: 'oil', job: 'oil-top-up',
  check: 'Switch the car off on level ground and wait five minutes. Wipe the dipstick, push it all the way in and pull it out again. Cars without one show the level in the display.',
};
const LOOSE_OIL_FILTER: Cause = { text: 'Oil filter or drain plug that isn’t tight', place: 'oil-filter', check: 'It started soon after an oil change.' };
const TOP_GASKET: Cause = {
  text: 'Leaking gasket on top of the engine', place: 'engine', check: 'Once the engine is cold, look for dark, wet spots around its upper edge.',
};
const HEAD_GASKET: Cause = {
  text: 'Leaking head gasket, deep inside the engine', place: 'engine',
  check: 'The coolant gets low without a puddle, and thick white smoke from the tailpipe smells sweet.',
};
const LOW_COOLANT: Cause = {
  text: 'Low coolant', place: 'coolant-tank', job: 'coolant-top-up',
  check: 'Wait until the engine is cold, then look at the level through the side of the coolant tank. It belongs between the two marks, or at the line if there is only one.',
};
const COOLANT_HOSE: Cause = {
  text: 'Leaking or loose coolant hose', place: 'coolant-hoses', check: 'Once the engine is cold, look for wet spots and dried crust along the hoses.',
};
const RADIATOR: Cause = { text: 'Leaking radiator', place: 'radiator', check: 'The puddle is right behind the front bumper.' };
const FAN: Cause = { text: 'Cooling fan that doesn’t start', place: 'fan', check: 'It happens in slow traffic and gets better on the highway.' };
const WATER_PUMP: Cause = { text: 'Worn water pump', place: 'engine' };
const HEATER_CORE: Cause = {
  text: 'Leaking heater core behind the dashboard', place: null,
  check: 'It smells sweet inside, the windshield gets a greasy film or the carpet below the dashboard is wet.',
};
const SPARK_PLUGS: Cause = {
  text: 'Worn spark plugs', place: 'coils', job: 'spark-plugs',
  check: 'Look up when they were last changed. Most last 60,000 to 100,000 miles (100,000 to 160,000 km), in turbo engines often less.',
};
const COIL: Cause = { text: 'Weak ignition coil', place: 'coils', check: 'A check-up often shows which cylinder misfires.' };
const AIR_FILTER: Cause = {
  text: 'Clogged engine air filter', place: 'air-filter', job: 'air-filter',
  check: 'With the car off, open the filter box. It is clogged if the folds are full of dirt or leaves.',
};
const AIR_FLOW_DIRT: Cause = { text: 'Dirt on the air flow sensor', place: 'air-flow-sensor' };
const INTAKE_HOSE: Cause = {
  text: 'Loose or cracked hose between air filter and engine', place: 'intake-hose',
  check: 'With the car off, look for cracks in the big black hose and for loose clamps at its ends.',
};
const VACUUM_HOSE: Cause = {
  text: 'Loose or cracked vacuum hose', place: 'intake-manifold',
  check: 'Outdoors, in Park with the parking brake set, listen for a hiss while the engine idles. Keep hands, hair and sleeves away from everything that turns. In a hybrid, leave this to a shop, because the engine starts and stops by itself.',
};
const THROTTLE_DIRT: Cause = { text: 'Dirt in the throttle', place: 'throttle', job: 'throttle-cleaning', drives: WITH_SPARKS };
const LOW_FUEL: Cause = { text: 'Almost empty tank', place: 'fuel-tank', check: 'The gauge can be wrong. Add at least two gallons (8 liters) and try again.' };
const FUEL_SUPPLY: Cause = { text: 'Weak fuel pump or clogged fuel filter', place: 'fuel-pump', job: 'fuel-filter' };
const FUEL_CAP: Cause = {
  text: 'Loose or cracked fuel cap', place: 'fuel-cap', check: 'Turn it until it clicks, and look for cracks in its rubber ring. Some newer cars only have a flap.',
};
const FUEL_LINE: Cause = { text: 'Leaking fuel line or hose', place: 'fuel-line' };
const INJECTOR: Cause = { text: 'Leaking fuel injector', place: 'injectors' };
const CRANK_SENSOR: Cause = {
  text: 'Faulty crankshaft sensor', place: 'crank-sensor', check: 'It often fails when the engine is hot, and works again once it has cooled down.',
};
const PCV_VALVE: Cause = { text: 'Sticking vent valve of the engine, called PCV valve', place: 'engine' };
const OPEN_THERMOSTAT: Cause = {
  text: 'Thermostat that sticks open', place: 'thermostat',
  check: 'After 20 minutes of driving, the temperature gauge is still low, or a check-up with the engine on shows coolant below about 170°F (75°C). In a hybrid, that can be normal.',
};
const OXYGEN_SENSOR: Cause = { text: 'Aging oxygen sensor', place: 'front-oxygen' };
const MANIFOLD: Cause = {
  text: 'Small leak at the exhaust manifold', place: 'exhaust-manifold',
  check: 'Start the cold engine outdoors and listen for ticking or puffing that gets quieter as the engine warms up.',
};
const WEAK_BATTERY: Cause = {
  text: 'Weak or old 12-volt battery', place: 'battery', job: 'battery',
  check: 'The inside lights are dim or go out when you try to start. A jump start gets it going. Follow the steps in the owner’s manual exactly, because a battery can explode, and never try it with a frozen one.',
};
const TERMINALS: Cause = {
  text: 'Loose or corroded battery terminals', place: 'battery', job: 'battery-check',
  check: 'With the car off, look first. If the battery is swollen, wet or smells like rotten eggs, don’t touch it. If not, look for crust and see if a cable clamp moves by hand.',
};
const ALTERNATOR: Cause = {
  text: 'Alternator that no longer charges', place: 'alternator', check: 'A check-up with the engine on shows whether the battery gets charged.',
};
const CONVERTER: Cause = {
  text: 'Fault in the converter that charges the 12-volt battery', place: 'inverter', check: 'A check-up with the car on shows whether the battery gets charged.',
};
const BELT: Cause = {
  text: 'Worn or loose drive belt', place: 'drive-belt', job: 'drive-belt',
  check: 'With the car off, look for cracks, frayed edges and shiny sides. Newer belts wear without cracks. After 60,000 miles (100,000 km), have it measured.',
};
const FUSE: Cause = {
  text: 'Blown fuse or bad relay', place: 'fuses',
  check: 'With the car off, look up the fuse in the owner’s manual. A blown one has a broken strip inside. A new one needs the same number, never a higher one. A relay takes a shop to test.',
};
const KEY_BATTERY: Cause = {
  text: 'Empty battery in the key', place: null, job: 'key-battery',
  check: 'Hold the key right against the start button and try again. The owner’s manual shows the exact spot.',
};
/** Only hybrids have a motor, so this can't come first. */
const ELECTRIC: Cause = { text: 'Electric driving, which is normal in a hybrid', place: 'motor', check: 'The car moves as always, and no warning comes on.' };
const LUG_NUTS: Cause = {
  text: 'Loose lug nuts', place: 'tires',
  check: 'It often starts after a wheel was changed. Try every nut with the lug wrench. If one turns, tighten all of them crosswise and drive slowly to the nearest shop, because the bolts may be damaged. If a nut is missing, don’t drive.',
};
const TIRE_PRESSURE: Cause = {
  text: 'Soft tires', place: 'tires', job: 'tire-pressure',
  check: 'Measure all four before you drive. The right pressure is on the sticker in the driver’s door frame.',
};
const JOINT: Cause = { text: 'Worn joint in the steering or suspension', place: 'front-suspension' };
const STUCK_BRAKE: Cause = {
  text: 'Brake that doesn’t let go', place: 'front-brakes',
  check: 'After a short drive, one wheel gives off much more heat than the others. Hold your hand near it, but don’t touch it.',
};
const FRONT_PADS: Cause = {
  text: 'Worn front brake pads', place: 'front-brakes', job: 'front-pads', check: 'Look through the wheel at the pad. Less than 1/8 inch (3 mm) is worn out.',
};
const BRAKE_FLUID: Cause = {
  text: 'Low brake fluid', place: 'brake-fluid',
  check: 'Look at the level through the side of the small tank under the hood. It drops when the pads are worn or something leaks, and filling it up doesn’t fix that.',
};
const BRAKE_LEAK: Cause = {
  text: 'Leaking brake hose or line', place: 'front-brakes', check: 'Look for wet spots on the inside of each wheel. Brake fluid is clear to light brown and slippery.',
};
const STEERING_FLUID: Cause = {
  text: 'Low power steering fluid', place: 'steering',
  check: 'With the car off, look for a small tank with a steering wheel on its cap. If your car has one, the level belongs between the marks.',
};
const CABIN_FILTER: Cause = {
  text: 'Clogged cabin air filter', place: 'cabin-filter', job: 'cabin-filter', check: 'It often sits behind the glove box. Look for dust and leaves.',
};
const WET_CARPET: Cause = { text: 'Wet carpet', place: null, check: 'Lift the floor mats and feel the carpet, in the trunk too.' };

const COOLANT: About['driving'] = {
  advice: 'soon',
  text: 'Check the level when the engine is cold, and top it off. Then drive only to a shop, and watch the temperature. If it drips steadily or a lot is missing, have the car towed. If the temperature climbs, stop and turn the car off.',
};
const JUMP_START: About['driving'] = {
  advice: 'soon',
  text: 'After a jump start, drive straight home or to a shop, and don’t turn the car off on the way. Have the battery tested, which many parts stores do for free.',
};

/** The content of symptoms.ts, group by group, the most common first. */
export const SYMPTOMS = {
  // Noises
  'brake-squeal': {
    group: 'noise', name: 'Squeals when braking',
    words: ['brake noise', 'screech', 'squeak', 'high-pitched', 'cold morning', 'pads', 'rotors'],
    means: 'Many brake pads have a small metal tab that squeals when they are nearly worn out, sometimes only while you roll and not while you brake. Rain or a cold morning can make good brakes squeal too, for the first few stops.',
    causes: [
      { text: 'Moisture or rust after the car stood outside', place: 'front-brakes', check: 'It is gone after a few stops.' },
      FRONT_PADS,
      { text: 'Worn rear brake pads or shoes', place: 'rear-brakes', job: 'rear-pads' },
    ],
    driving: { advice: 'soon', text: 'Have the pads looked at this week. Once it grinds, the discs get damaged and the car needs longer to stop.' },
    checkUp: 'blind',
  },
  'brake-grind': {
    group: 'noise', name: 'Grinds when braking',
    words: ['grinding', 'scraping', 'scratching', 'metal on metal', 'growl', 'crunch', 'brake noise', 'pads', 'rotors'],
    means: 'The brake pads may be worn down to their metal backs, so metal rubs on metal. A light scraping that is gone after a few stops is only rust, from rain or a few days parked.',
    causes: [
      { text: 'Rust on the brake discs after rain or a few days parked', place: 'front-brakes', check: 'It is gone after a few stops.' },
      { text: 'Small stone next to a brake disc', place: 'front-brakes', check: 'It also scrapes when you roll without braking.' },
      { text: 'Anti-lock brakes at work', place: 'front-brakes', check: 'It only grinds when you brake hard or the road is slippery, and the pedal shakes. Keep your foot down then.' },
      {
        text: 'Front brake pads worn down to the metal', place: 'front-brakes', job: 'front-pads',
        check: 'Look through the wheel. There is almost no pad left, or the disc has deep grooves.',
      },
      { text: 'Rear brake pads or shoes worn down to the metal', place: 'rear-brakes', job: 'rear-pads' },
    ],
    driving: { advice: 'stop', text: 'Don’t drive if it grinds at every stop. The car needs longer to stop, and each stop damages the discs.' },
    checkUp: 'blind',
  },
  'bump-clunk': {
    group: 'noise', name: 'Clunks over bumps',
    words: ['clunking', 'knocking', 'thud', 'thump', 'bang', 'creak', 'speed bump', 'pothole', 'rough road', 'suspension', 'shocks', 'struts', 'bouncy', 'sway bar', 'ball joint'],
    means: 'Rubber and metal joints hold the wheels, and some of them wear out with time. Look in the trunk first, because a loose jack sounds just the same.',
    causes: [
      { text: 'Loose things in the trunk, like the jack or the spare tire', place: null, check: 'Take out what is loose, tighten the jack and the spare tire, and drive over the same bump again.' },
      { text: 'Worn sway bar link', place: 'front-suspension', check: 'It knocks on small bumps at low speed.' },
      {
        text: 'Worn shock absorber or strut', place: 'rear-suspension',
        check: 'Push down hard on each corner of the parked car and let go. It should come up once and stay, not keep bouncing.',
      },
      { text: 'Worn ball joint or rubber mount', place: 'front-suspension' },
    ],
    driving: {
      advice: 'soon',
      text: 'Have it looked at this week. If the steering feels loose or a wheel stands at an odd angle, don’t drive, because a worn ball joint can break, and then the wheel folds under the car.',
    },
    checkUp: 'blind',
  },
  'belt-squeal': {
    group: 'noise', name: 'Squeals under the hood',
    words: ['belt', 'serpentine belt', 'fan belt', 'chirp', 'screech', 'squeak', 'startup', 'cold start', 'morning', 'turning the wheel', 'parking', 'high-pitched'],
    means: 'Usually the drive belt, also called serpentine belt, slips right after the start or while you steer. On a damp morning that is harmless if it stops within a minute, but a squeal every day points to a worn or loose belt.',
    causes: [
      { text: 'Damp drive belt', place: 'drive-belt', check: 'It only squeals on cold or wet mornings and stops within a minute.' },
      BELT,
      { text: 'Worn pulley or tensioner of the belt', place: 'drive-belt' },
      { text: 'Alternator or another part on the belt that turns hard', place: 'alternator' },
    ],
    driving: { advice: 'soon', text: 'Have the belt looked at this week. If it breaks, the battery is no longer charged, the steering can get heavy and many engines overheat.' },
    checkUp: 'blind',
    drives: ['four', 'six', 'eight', 'diesel'],
  },
  'wheel-hum': {
    group: 'noise', name: 'Hums louder the faster it goes',
    words: ['humming', 'drone', 'roar', 'growl', 'whir', 'rumble', 'wheel bearing', 'hub', 'road noise', 'loud tires', 'thumping tires', 'helicopter', 'highway', 'whines at speed'],
    means: 'Most often it is the tires, which get louder as they wear and on rough pavement. A growl that changes in a gentle curve can be a worn wheel bearing.',
    causes: [
      {
        text: 'Unevenly worn or coarse tires', place: 'tires', job: 'tire-rotation',
        check: 'The sound changes with the pavement. With the car parked, look across the tread for small steps or bald patches.',
      },
      { text: 'Worn front wheel bearing', place: 'front-suspension', check: 'On an empty road, it gets louder when you steer gently to one side and quieter to the other.' },
      { text: 'Worn rear wheel bearing', place: 'rear-suspension' },
    ],
    driving: { advice: 'soon', text: 'Have it looked at this week, because a worn bearing only gets worse. If it grinds or a wheel wobbles, don’t drive, because the wheel can come loose.' },
    checkUp: 'blind',
  },
  'wind-noise': {
    group: 'noise', name: 'Whistles at highway speed',
    words: ['wind noise', 'whistling', 'whoosh', 'howling', 'flutter', 'crosswind', 'draft', 'door seal', 'window seal', 'weatherstrip', 'sunroof', 'roof rack', 'roof bars', 'mirror', 'trim', 'fast'],
    means: 'Air finds a gap or an edge that wasn’t there before. That is rarely dangerous, and you can often find the spot yourself.',
    causes: [
      { text: 'Window or door that isn’t quite closed', place: null, check: 'Close all windows and the sunroof again, then open each door and shut it firmly.' },
      { text: 'Roof rack or something else on the outside', place: null, check: 'It started after something was put on the car. Take it off and drive the same road again.' },
      { text: 'Wiper that doesn’t lie flat', place: 'wipers', check: 'With the car parked and the wipers off, both should lie flat on the glass.' },
      { text: 'Worn or loose door seal', place: null, check: 'Shut each door on a strip of paper in a few spots and pull. Where the paper slides out easily, the seal no longer presses.' },
      { text: 'Loose trim, mirror cover or panel under the car', place: null, check: 'With the car parked, push gently against the edges. None of them should move.' },
    ],
    driving: { advice: 'soon', text: 'A whistle can wait. But if the hood shakes or stands higher than before, stop where it is safe and close it, because it can fly up.' },
    checkUp: 'blind',
  },
  'engine-tick': {
    group: 'noise', name: 'Engine ticks or taps',
    words: ['ticking', 'tapping', 'clicking engine', 'lifters', 'valves', 'sewing machine', 'follows the engine speed', 'faster with gas', 'idle'],
    means: 'Some ticking is normal, because the fuel injectors click. If it is new or gets louder, check the oil first.',
    causes: [
      LOW_OIL,
      { text: 'Normal click of the fuel injectors', place: 'injectors', check: 'It is light and even, and it has always been there.' },
      MANIFOLD,
      { text: 'Worn parts that move the valves', place: 'engine' },
    ],
    driving: { advice: 'soon', text: 'Check the oil before the next drive. If the oil light comes on or the ticking turns into a deep knock, stop and turn the car off.' },
    checkUp: 'blind',
  },
  'under-rattle': {
    group: 'noise', name: 'Rattles from underneath',
    words: ['rattling', 'tinny', 'metallic', 'heat shield', 'buzz', 'loose metal', 'dragging', 'hanging down', 'exhaust rattle', 'under the car', 'scraping the ground'],
    means: 'Thin metal sheets keep the heat of the exhaust away from the car. When one rusts loose it rattles, and that sounds worse than it is.',
    causes: [
      { text: 'Loose heat shield at the exhaust', place: 'exhaust-pipe', check: 'Once the exhaust is cold, tap the muffler with your hand. A loose shield answers with the same rattle.' },
      { text: 'Loose plastic cover under the car', place: null, check: 'Look below the front bumper for a sheet that hangs down.' },
      { text: 'Broken rubber hanger of the exhaust', place: 'exhaust-pipe', check: 'The tailpipe sits lower than before, or crooked.' },
      { text: 'Broken core of the catalytic converter', place: 'catalyst', check: 'It sounds like gravel in a can, and the car may have lost power.' },
    ],
    driving: { advice: 'soon', text: 'A light rattle can wait until the next visit to the shop. If something hangs down or drags, don’t drive until it is tied up, with wire once the exhaust is cold. If a heat shield is gone, have a new one put on soon, because it prevents fires.' },
    checkUp: 'blind',
  },
  'turn-click': {
    group: 'noise', name: 'Clicks when turning',
    words: ['clicking', 'popping', 'cv joint', 'cv axle', 'cv boot', 'tight turn', 'u-turn', 'corner', 'curve', 'parking lot', 'steering', 'knocks in turns', 'wheel'],
    means: 'A quick clicking in tight turns often comes from a worn joint of a drive shaft, which shops call a CV joint. A stone in the tread or a loose lug nut can sound the same.',
    causes: [
      { text: 'Stone or nail in the tread of a tire', place: 'tires', check: 'It also clicks straight ahead, faster with more speed. Leave a nail in until a shop fixes the tire, because it may hold the air.' },
      LUG_NUTS,
      {
        text: 'Worn joint of a drive shaft', place: 'drive-shafts',
        check: 'On an empty parking lot, drive a slow, tight circle in each direction. Dark grease on the inside of a wheel is another sign.',
      },
      { text: 'Worn upper mount of a front strut', place: 'front-suspension', check: 'It also creaks or pops when you turn the wheel while parked.' },
    ],
    driving: { advice: 'soon', text: 'Have it looked at this week and take turns slowly until then. Always set the parking brake, because if the joint breaks, the car no longer moves and Park no longer holds it.' },
    checkUp: 'blind',
  },
  'loud-exhaust': {
    group: 'noise', name: 'Exhaust is very loud',
    words: ['louder', 'roar', 'rumble', 'muffler fell off', 'motorcycle', 'race car', 'tailpipe', 'stolen catalytic converter', 'cat cut off', 'exhaust leak', 'hole'],
    means: 'Somewhere the exhaust has a hole, or a part is missing. If it roars from one day to the next, thieves may have cut out the catalytic converter.',
    causes: [
      { text: 'Rusted muffler or pipe', place: 'exhaust-pipe', check: 'Once it is cold, look for holes and black soot.' },
      { text: 'Stolen catalytic converter', place: 'catalyst', check: 'Crouch next to the car and look underneath. The pipe ends in a clean cut.' },
      MANIFOLD,
    ],
    driving: {
      advice: 'soon',
      text: 'Exhaust gas can get into the car, so keep the windows open and drive only as far as a shop. If you smell fumes or get a headache, stop and get out.',
    },
    checkUp: 'helps',
  },
  'engine-knock': {
    group: 'noise', name: 'Engine knocks',
    words: ['knocking', 'pinging when accelerating', 'ping', 'rod knock', 'hammering', 'banging', 'thumping', 'detonation', 'octane', 'deep', 'sounds like a diesel'],
    means: 'A deep knock that speeds up with the engine can be a worn bearing inside it, or a lack of oil. In a gasoline engine, a light rattle that only comes when you accelerate is often the wrong gas.',
    causes: [
      LOW_OIL,
      {
        text: 'Gas with too little octane', place: 'fuel-tank', drives: WITH_SPARKS,
        check: 'It only rattles when you accelerate hard or drive uphill. The owner’s manual says which gas the engine needs.',
      },
      { text: 'Worn bearing inside the engine', place: 'engine', check: 'It is deep, and it speeds up with the engine even when the car is parked.' },
    ],
    driving: {
      advice: 'stop',
      text: 'Don’t drive with a deep knock. Turn the car off and check the oil before you start it again. If it still knocks with enough oil, have it towed, because the engine can break and catch fire. A light rattle when you accelerate can wait, but fill up with the right fuel soon.',
    },
    checkUp: 'blind',
  },
  'hood-hiss': {
    group: 'noise', name: 'Hisses under the hood',
    words: ['hissing', 'whistle', 'sizzle', 'air leak', 'vacuum leak', 'sucking', 'after turning it off'],
    means: 'A short hiss after you turn the car off is normal, because the pressure in the air conditioning evens out. While the engine runs, it can be air that gets in where it shouldn’t.',
    causes: [
      { text: 'Air conditioning that evens out its pressure', place: 'air-conditioning', check: 'It lasts less than a minute after you turn the car off.' },
      VACUUM_HOSE,
      INTAKE_HOSE,
      { text: 'Coolant that drips on the hot engine', place: 'coolant-hoses', check: 'It sizzles and smells sweet. Keep the hood closed until everything is cold.' },
    ],
    driving: { advice: 'soon', text: 'If you see steam or the temperature climbs, stop, turn the car off and keep the hood closed. Otherwise have it looked at this week.' },
    checkUp: 'helps',
  },
  'steering-whine': {
    group: 'noise', name: 'Whines when turning the wheel',
    words: ['whining', 'groan', 'moan', 'hum', 'buzz', 'squeal', 'squeak', 'power steering', 'steering pump', 'steering noise', 'parking'],
    means: 'Many older cars have a pump that helps you steer, and it whines when its fluid is low. Most newer cars steer with an electric motor and have no such fluid.',
    causes: [
      { text: 'Steering wheel turned as far as it goes', place: 'steering', check: 'It only whines at the very end. Turn the wheel back a little, and it stops.' },
      STEERING_FLUID,
      BELT,
      { text: 'Worn steering pump or motor', place: 'steering' },
    ],
    driving: { advice: 'soon', text: 'If your car has steering fluid, check it before the next drive. A pump that runs dry soon breaks, and then the wheel is very hard to turn.' },
    checkUp: 'blind',
  },

  // It drives differently
  'speed-shake': {
    group: 'feel', name: 'Shakes at higher speed',
    words: ['vibration', 'vibrates', 'wobble', 'shimmy', 'shudder', 'steering wheel shakes', 'seat shakes', '60 mph', '70 mph', 'highway', 'freeway', 'wheel balance', 'unbalanced', 'tire bulge'],
    means: 'Most often a wheel is out of balance. If the steering wheel shakes it is usually a front wheel, and if the seat shakes, a rear one.',
    causes: [
      { text: 'Snow, ice or mud stuck in a wheel', place: 'tires', check: 'Look inside the rims and wash it out.' },
      LUG_NUTS,
      { text: 'Damaged or worn tire', place: 'tires', job: 'new-tires', check: 'Look at the tread and both sides for a bulge, a cut or a bald patch. With a bulge or a deep cut, don’t drive on that tire, because it can burst.' },
      { text: 'Wheel out of balance', place: 'tires', job: 'wheel-balance', check: 'It is strongest at one speed, often around 55 to 65 mph (90 to 105 km/h).' },
      JOINT,
    ],
    driving: { advice: 'soon', text: 'If it started suddenly, stop where it is safe and look at the tires and lug nuts before you go on. If it came slowly, have it looked at this week.' },
    checkUp: 'blind',
  },
  'brake-shake': {
    group: 'feel', name: 'Shakes when braking',
    words: ['vibration', 'vibrates', 'pulsating pedal', 'pulsing', 'steering wheel shakes', 'wobble', 'shudder', 'judder', 'warped rotors', 'discs', 'abs'],
    means: 'Usually the brake discs, which shops call rotors, have worn unevenly, so the pads grab and let go. On snow or gravel, a pulsing pedal is only the anti-lock system at work.',
    causes: [
      { text: 'Anti-lock brakes at work', place: 'front-brakes', check: 'It only happens when you brake hard or the road is slippery. Keep your foot down, and don’t pump.' },
      { text: 'Uneven front brake discs', place: 'front-brakes', check: 'The steering wheel shakes too.' },
      { text: 'Uneven rear brake discs or drums', place: 'rear-brakes', check: 'You feel it in the seat and the pedal, but not in the steering wheel.' },
      JOINT,
    ],
    driving: { advice: 'soon', text: 'Keep more distance and have the brakes looked at this week. If the pedal also feels soft or the car pulls to one side, don’t drive.' },
    checkUp: 'blind',
  },
  'rough-idle': {
    group: 'feel', name: 'Shakes or runs rough at a stop',
    words: ['rough idle', 'idling', 'vibration', 'vibrates', 'lumpy', 'sputter', 'stutter', 'rpm goes up and down', 'idles too high', 'surging', 'red light', 'in park', 'misfire', 'engine shakes'],
    means: 'The engine gets the wrong mix of air and fuel, or one of its cylinders skips a beat. A check-up often shows which of the two it is.',
    causes: [
      SPARK_PLUGS,
      VACUUM_HOSE,
      THROTTLE_DIRT,
      COIL,
      { text: 'Worn rubber mount of the engine', place: 'engine', check: 'The whole car shakes, but the engine itself sounds even.' },
    ],
    driving: {
      advice: 'soon',
      text: 'If the check engine light flashes, stop where it is safe, because misfires can ruin the catalytic converter. Otherwise have it looked at this week.',
    },
    checkUp: 'helps',
  },
  'pulls-aside': {
    group: 'feel', name: 'Pulls to one side',
    words: ['drifts', 'veers', 'left', 'right', 'alignment', 'crooked steering wheel', 'loose steering', 'wanders', 'straight', 'pulls when braking', 'stuck caliper'],
    means: 'A soft tire is the most common reason and the easiest to check. Many roads also slope a little to the right, so try it on another road.',
    causes: [
      TIRE_PRESSURE,
      { text: 'Road that slopes to one side', place: null, check: 'On an empty, flat parking lot it goes straight.' },
      {
        text: 'Wheels out of alignment', place: 'front-suspension', job: 'alignment',
        check: 'The steering wheel is crooked on a straight road, or a tire wears on one edge. It often starts after a pothole or a curb.',
      },
      STUCK_BRAKE,
      JOINT,
    ],
    driving: { advice: 'soon', text: 'Check the tires before the next drive. If it only pulls when you brake or the steering feels loose, don’t drive until a shop has checked it. If one wheel gets very hot or smells burnt, stop and don’t drive on, because its brake may be stuck.' },
    checkUp: 'blind',
  },
  hesitates: {
    group: 'feel', name: 'Hesitates or jerks when accelerating',
    words: ['stumble', 'buck', 'lurch', 'surge', 'sputter', 'stutter', 'delay', 'flat spot', 'misfire', 'shakes when accelerating', 'gas pedal', 'step on the gas', 'hiccup', 'chokes'],
    means: 'For a moment the engine gets too little spark, fuel or air. In a gasoline engine, worn spark plugs are a common reason.',
    causes: [SPARK_PLUGS, INTAKE_HOSE, AIR_FLOW_DIRT, COIL, FUEL_SUPPLY],
    driving: {
      advice: 'soon',
      text: 'Leave extra room when you merge or pass. If the check engine light flashes, stop where it is safe, because misfires can ruin the catalytic converter.',
    },
    checkUp: 'helps',
  },
  'no-power': {
    group: 'feel', name: 'Has hardly any power',
    words: ['no power', 'loses power', 'lost power', 'slow', 'sluggish', 'weak engine', 'accelerate', 'limp mode', 'reduced power', 'uphill', 'hill', 'bogs down', 'won’t go over 40 mph', 'top speed', 'gutless'],
    means: 'The engine gets too little air or fuel, or the car’s computer holds it back to protect it. A check-up often shows a code for it.',
    causes: [
      { text: 'Parking brake still on', place: 'rear-brakes', check: 'Release it all the way, and the red brake light goes out.' },
      { text: 'Power held back by the car’s computer', place: 'engine-computer', check: 'The check engine light or a message about reduced power is on.' },
      AIR_FILTER,
      FUEL_SUPPLY,
      { text: 'Clogged catalytic converter', place: 'catalyst', check: 'It gets worse the longer you drive, often with a smell of rotten eggs.' },
    ],
    driving: { advice: 'soon', text: 'If the temperature is high, stop and turn the car off, because many cars cut their power when they get too hot. If the car can’t keep up with traffic, leave the road at the next safe place. Have it looked at before the next longer drive.' },
    checkUp: 'helps',
  },
  'more-fuel': {
    group: 'feel', name: 'Uses more gas than before',
    words: ['bad gas mileage', 'mpg', 'miles per gallon', 'fuel economy', 'fuel consumption', 'burns gas', 'thirsty', 'more fuel', 'gas guzzler'],
    means: 'Cold weather, short trips and a box on the roof cost gas in every car. If nothing like that has changed, start with the tires.',
    causes: [
      { text: 'Winter, short trips or a roof box', place: null, check: 'Compare with the same months of last year.' },
      TIRE_PRESSURE,
      STUCK_BRAKE,
      OPEN_THERMOSTAT,
      OXYGEN_SENSOR,
    ],
    driving: { advice: 'soon', text: 'There is no hurry. But if one wheel gets very hot or it smells of gas, don’t drive until it is checked.' },
    checkUp: 'helps',
    drives: WITH_ENGINE,
  },
  'rough-shifts': {
    group: 'feel', name: 'Transmission slips or shifts hard',
    words: ['gears', 'slipping', 'jerks between gears', 'clunks into drive', 'reverse', 'delayed', 'revs but doesn’t go faster', 'won’t move', 'shudder', 'cvt', 'trans', 'automatic', 'shifting'],
    means: 'Most automatic transmissions shift with the pressure of their fluid. If it is low or old, they can shift hard, shudder or let the engine rev without getting faster.',
    causes: [
      {
        text: 'Low or old transmission fluid', place: 'transmission', job: 'transmission-fluid',
        check: 'Look for red or brown drops under the front of the car, or farther back in most pickups. Without a leak it is hardly low, but it can be old, so look up when it was last changed.',
      },
      { text: 'Old software in the transmission computer', place: 'transmission', job: 'software', check: 'Ask a dealer if there is an update for your car.' },
      { text: 'Sticking shift valve', place: 'transmission' },
      { text: 'Worn clutches inside the transmission', place: 'transmission', check: 'The engine revs up, but the car hardly gets faster.' },
    ],
    driving: { advice: 'soon', text: 'Drive gently and have it looked at this week. If it slips or you find drops of fluid, don’t drive, because without enough fluid the transmission can be ruined.' },
    checkUp: 'helps',
  },
  'soft-pedal': {
    group: 'feel', name: 'Brake pedal feels soft',
    words: ['spongy', 'mushy', 'squishy', 'sinks', 'goes to the floor', 'low pedal', 'brakes don’t work', 'brake failure', 'brakes failed', 'brakes went out', 'pump the brakes', 'no brakes', 'car won’t stop', 'air in the brakes'],
    means: 'The push of your foot doesn’t fully reach the brakes, often because fluid leaks out or air got in. The brakes can fail without another warning.',
    causes: [
      BRAKE_FLUID,
      BRAKE_LEAK,
      { text: 'Air in the brake lines', place: 'brake-fluid', job: 'brake-fluid', check: 'It started after work on the brakes.' },
      { text: 'Worn master cylinder, the pump behind the pedal', place: 'brake-fluid', check: 'With the car parked, the pedal slowly sinks while you keep your foot on it.' },
    ],
    driving: {
      advice: 'stop',
      text: 'Don’t drive, and have the car towed. On the road, pump the pedal hard and fast, and shift to a lower gear. If that isn’t enough, put on the parking brake little by little, or pull its switch and hold it until you stop.',
    },
    checkUp: 'blind',
  },
  'heavy-steering': {
    group: 'feel', name: 'Steering wheel is hard to turn',
    words: ['heavy steering', 'stiff', 'power steering', 'hard to steer', 'eps', 'steering assist', 'steering light', 'steering failure'],
    means: 'A motor or a pump helps you steer. Without that help you can still steer the car, but it takes a lot of strength, most of all when you park.',
    causes: [
      TIRE_PRESSURE,
      { text: 'Electric steering that switched itself off', place: 'steering', check: 'A steering light is on, or you turned the wheel many times while parking. Turn the car off for a few minutes, then on again, and see if it goes away.' },
      STEERING_FLUID,
      { ...BELT, text: 'Worn or broken drive belt', check: 'The battery light is on too.' },
      { text: 'Known fault with an open recall', place: null, job: 'recall', check: 'The wheel sticks for a moment while you drive straight. Look up your car at nhtsa.gov/recalls. The repair is free.' },
    ],
    driving: { advice: 'soon', text: 'Stop where it is safe and restart the car. If the battery or temperature light is on too, don’t drive on, because the belt may be broken. If the wheel only stays heavy, drive slowly to the nearest shop, or have the car towed.' },
    checkUp: 'blind',
  },
  'hard-pedal': {
    group: 'feel', name: 'Brake pedal is hard to push',
    words: ['stiff', 'hard brakes', 'brake booster', 'power brakes', 'rock hard', 'press', 'brakes don’t work', 'car won’t stop', 'won’t slow down'],
    means: 'A helper called the brake booster multiplies the push of your foot. Without it the brakes still work, but you have to push very hard.',
    causes: [
      { text: 'Pedal pushed while the car was off', place: 'brake-fluid', check: 'Most brake pedals get hard then after a few pushes. That is normal, and it sinks a little when you start the car.' },
      { text: 'Loose or cracked hose to the brake booster', place: 'intake-manifold', check: 'You hear a hiss when you push the pedal.' },
      { text: 'Worn brake booster', place: 'brake-fluid', check: 'With the car off, push the pedal five times. Keep your foot on it and start the car, and it should sink a little. Many hybrids have another kind of helper, so there this test says nothing.' },
    ],
    driving: {
      advice: 'stop',
      text: 'Don’t drive if the pedal is hard while the car is on. On the road, push with both feet and all your strength, but don’t pump, because that makes it even harder. Stop where it is safe and have the car towed.',
    },
    checkUp: 'blind',
  },
  'gas-pedal-sticks': {
    group: 'feel', name: 'Gas pedal sticks',
    words: ['stuck', 'accelerator', 'throttle', 'floor mat', 'speeds up by itself', 'accelerates by itself', 'doesn’t slow down', 'doesn’t come back up', 'runaway'],
    means: 'Often it is only a floor mat that has slid onto the pedal. It is still dangerous, because the car doesn’t slow down when you lift your foot.',
    causes: [
      { text: 'Floor mat that catches the pedal', place: null, check: 'Switch the car off, take the mat out and press the pedal a few times. It has to come back up by itself. Put the mat back only if its clips hold it, and never lay two on top of each other.' },
      { text: 'Worn or dirty gas pedal', place: null, job: 'recall', check: 'Look up your car at nhtsa.gov/recalls. Some cars were recalled because their pedal can stick.' },
      THROTTLE_DIRT,
    ],
    driving: {
      advice: 'stop',
      text: 'On the road, press the brake hard with both feet, don’t pump, and shift to neutral, even if the engine roars. Stop where it is safe and turn it off. If neutral doesn’t work, hold the start button for three seconds or turn the key back one step, but leave it in. If it wasn’t the mat, have the car towed.',
    },
    checkUp: 'blind',
  },

  // It won't start or stalls
  'no-start-click': {
    group: 'start', name: 'Clicks but doesn’t start',
    words: ['clicking', 'rapid clicking', 'one click', 'turn over', 'crank', 'no crank', 'dead battery', 'jump start', 'starter', 'solenoid'],
    means: 'Usually the battery is too weak to turn the engine. Fast clicking points to the battery, one loud click more to the starter.',
    causes: [
      WEAK_BATTERY,
      TERMINALS,
      { text: 'Loose or rusty ground cable', place: 'ground' },
      { text: 'Worn starter', place: 'starter', check: 'You hear one loud click, and the lights stay bright.' },
    ],
    driving: JUMP_START,
    checkUp: 'helps',
    drives: WITH_ENGINE,
  },
  'no-start-silent': {
    group: 'start', name: 'Nothing happens when I start it',
    words: ['dead', 'no click', 'silent', 'no lights', 'completely dead', 'push button', 'start button', 'key won’t turn', 'key stuck in the ignition', 'no response', 'turn on', 'steering wheel locked'],
    means: 'Often it is something small, such as the gear selector, the brake pedal or the battery in the key. If the dashboard stays dark too, the car battery is probably empty.',
    causes: [
      { text: 'Gear selector not quite in Park, or brake pedal not pressed', place: null, check: 'Push the brake pedal down hard and try again, then once more in Neutral with your foot on the brake.' },
      KEY_BATTERY,
      { text: 'Locked steering wheel', place: 'steering', check: 'If the key doesn’t turn, move the steering wheel left and right while you try.' },
      { text: 'Nothing wrong, because hybrid and electric cars start without a sound', place: 'motor', check: 'If READY or a green car lights up in the dashboard, it is on and can drive.' },
      { text: 'Empty battery or loose terminals', place: 'battery', job: 'battery-check', check: 'The dashboard and the inside lights stay dark. A jump start gets it going. Follow the steps in the owner’s manual exactly, because a battery can explode, and never try it with a frozen one.' },
    ],
    driving: JUMP_START,
    checkUp: 'blind',
  },
  'no-start-cranks': {
    group: 'start', name: 'Turns over but doesn’t start',
    words: ['cranks', 'cranking', 'engine turns', 'fire up', 'catch', 'crank no start', 'flooded', 'security light', 'immobilizer', 'no spark', 'no fuel'],
    means: 'The engine turns, but it gets no fuel or no spark. Start with the simple things. Don’t try for more than ten seconds at a time, and wait half a minute in between, or the starter gets too hot.',
    causes: [
      LOW_FUEL,
      { text: 'Key that the car doesn’t recognize', place: null, check: 'A light with a key or a lock stays on or flashes. Try your second key.' },
      FUSE,
      { ...FUEL_SUPPLY, check: 'Turn the ignition on without starting. Many cars hum for two seconds near the back seat, and silence can mean that the pump doesn’t run.' },
      CRANK_SENSOR,
    ],
    driving: null,
    checkUp: 'helps',
    drives: WITH_ENGINE,
  },
  'hard-start': {
    group: 'start', name: 'Hard to start when cold',
    words: ['takes long to start', 'long crank', 'several tries', 'winter', 'morning', 'slow crank', 'turns slowly', 'sluggish', 'cold weather', 'freezing'],
    means: 'Cold makes the battery weak and the oil thick, so a battery that was fine in summer can give up on the first cold morning. If the engine turns fast but takes long to start, it is more likely fuel or spark.',
    causes: [
      { ...WEAK_BATTERY, check: 'The engine turns slower than usual, and the lights get dim while it does.' },
      {
        text: 'Old or too thick engine oil', place: 'oil', job: 'oil',
        check: 'Look up when it was last changed. The oil cap or the owner’s manual says which kind the engine needs.',
      },
      SPARK_PLUGS,
      { ...FUEL_SUPPLY, check: 'Turn the ignition on and off twice before you start. If that helps, the fuel pressure drops while the car is parked.' },
      {
        text: 'Temperature sensor that reads wrong', place: 'coolant-sensor',
        check: 'Run a check-up before the first start of the day. The coolant should be about as cold as the air outside.',
      },
    ],
    driving: null,
    checkUp: 'helps',
  },
  'stalls-stopped': {
    group: 'start', name: 'Dies at stops or red lights',
    words: ['stalls', 'stalling', 'died', 'dying', 'shuts off', 'turns off', 'cuts out', 'idle', 'stop sign', 'engine stops', 'after filling up', 'conks out'],
    means: 'Many newer cars turn the engine off at a stop on purpose and start it again by themselves. If yours doesn’t come back, the engine gets the wrong amount of air or fuel at idle.',
    causes: [
      { text: 'Start-stop system, if your car has one', place: 'engine', check: 'It is normal if the engine comes back when you take your foot off the brake. A button with an A inside an arrow turns this off.' },
      ELECTRIC,
      { text: 'Sticking purge valve', place: 'purge-valve', check: 'It mostly happens right after you filled up.' },
      VACUUM_HOSE,
      THROTTLE_DIRT,
    ],
    driving: { advice: 'soon', text: 'Without the engine, the brakes and the steering get heavy. Stay out of fast traffic until it is fixed.' },
    checkUp: 'helps',
  },
  'stalls-driving': {
    group: 'start', name: 'Stalls while driving',
    words: ['stalling', 'dies', 'died', 'dying', 'shuts off', 'turns off', 'cuts out', 'quits', 'highway', 'freeway', 'lost all power', 'engine stops', 'stopped running'],
    means: 'The engine suddenly gets no fuel, no spark or no power. The brakes and the steering still work then, but they need much more strength.',
    causes: [
      LOW_FUEL,
      ELECTRIC,
      TERMINALS,
      { text: 'Failing fuel pump', place: 'fuel-pump', job: 'recall', check: 'Look up your car at nhtsa.gov/recalls. Several makers have recalled millions of cars for their fuel pumps.' },
      CRANK_SENSOR,
    ],
    driving: {
      advice: 'stop',
      text: 'Let the car roll to a safe place and turn on the hazard lights. Brake with one long push and don’t pump, because each push makes the pedal harder. Unless the tank was empty, don’t drive until a shop has found out why, because the next time may be in fast traffic.',
    },
    checkUp: 'helps',
    drives: WITH_ENGINE,
  },

  // Warning lights
  'check-engine': {
    group: 'light', name: 'Check engine light is on',
    words: ['cel', 'mil', 'service engine soon', 'yellow engine', 'amber', 'orange', 'malfunction', 'trouble code', 'gas cap', 'emissions', 'steady'],
    means: 'The engine computer noticed something and stored a code. In a gasoline engine it can be as small as a loose fuel cap, so a check-up is the best first step.',
    causes: [
      { ...FUEL_CAP, check: 'Turn it until it clicks. The light can take a few days of driving to go off. Some newer cars only have a flap.', drives: WITH_SPARKS },
      INTAKE_HOSE,
      SPARK_PLUGS,
      OXYGEN_SENSOR,
      { text: 'Worn catalytic converter', place: 'catalyst' },
    ],
    driving: {
      advice: 'soon',
      text: 'If it doesn’t flash and the car drives as always, avoid high speeds and have it looked at this week. If it starts to flash, stop where it is safe.',
    },
    checkUp: 'helps',
  },
  'check-engine-flashing': {
    group: 'light', name: 'Check engine light flashes',
    words: ['blinking', 'cel', 'mil', 'service engine soon', 'misfire', 'engine shakes'],
    means: 'The engine is misfiring right now. Unburned fuel gets into the exhaust, where it can overheat and ruin the catalytic converter.',
    causes: [
      SPARK_PLUGS,
      COIL,
      { text: 'Clogged fuel injector', place: 'injectors' },
      { text: 'Worn cylinder that loses pressure', place: 'engine' },
    ],
    driving: {
      advice: 'stop',
      text: 'Ease off the gas, stop where it is safe, away from dry grass, and turn the car off for ten minutes. If the light flashes again after that, have the car towed.',
    },
    checkUp: 'helps',
  },
  'tire-light': {
    group: 'light', name: 'Tire pressure light is on',
    words: ['tpms', 'low tire', 'low air', 'flat tire', 'losing air', 'leaking tire', 'exclamation mark', 'horseshoe', 'psi', 'nail', 'puncture'],
    means: 'At least one tire is well below its pressure, usually by about a quarter. The first cold mornings of fall do that to many cars, because air shrinks in the cold.',
    causes: [
      {
        text: 'Cold weather, or tires that lost air over time', place: 'tires', job: 'tire-pressure',
        check: 'Before you drive, fill all four to the number on the sticker in the driver’s door frame.',
      },
      { text: 'Nail or another slow leak', place: 'tires', check: 'The same tire is low again after a few days. Look for a nail, and leave it in until a shop fixes the tire.' },
      { text: 'Tire sensor with an empty battery', place: 'tires', check: 'The light flashes for about a minute after you start, then stays on.' },
    ],
    driving: { advice: 'soon', text: 'Look at the tires at the next safe place. Don’t drive on a flat one, and fill soft ones at the nearest gas station.' },
    checkUp: 'blind',
  },
  'battery-light': {
    group: 'light', name: 'Battery light is on',
    words: ['charging light', 'charging system', 'alternator light', 'red battery', 'not charging', 'battery symbol', 'battery warning'],
    means: 'It is rarely about the battery itself. The battery isn’t being charged, so the car runs on what is left in it and then quits.',
    causes: [
      TERMINALS,
      { ...BELT, text: 'Worn or broken drive belt', check: 'With the car off, see if the belt is still in place and tight.' },
      FUSE,
      ALTERNATOR,
      CONVERTER,
    ],
    driving: {
      advice: 'stop',
      text: 'Don’t drive on in the dark or with a hot engine. Stop where it is safe, because the engine can quit without warning. By day, and if the temperature and the steering are normal, you can drive straight to a shop that is minutes away. Don’t turn the car off on the way, because it may not start again.',
    },
    checkUp: 'helps',
  },
  'oil-light': {
    group: 'light', name: 'Oil light is on',
    words: ['oil pressure', 'red oil can', 'oil lamp', 'oil warning', 'oil symbol', 'low oil', 'oil message'],
    means: 'A red oil light means that the oil pressure is too low, which can ruin the engine within minutes. A yellow one usually means that the oil level is low.',
    causes: [
      LOW_OIL,
      { text: 'Old oil or a clogged oil filter', place: 'oil-filter', job: 'oil', check: 'Look up when the oil was last changed.' },
      { text: 'Faulty oil pressure sensor', place: 'oil-sensor' },
      { text: 'Worn oil pump', place: 'engine' },
    ],
    driving: {
      advice: 'stop',
      text: 'Stop where it is safe and turn the car off at once. Check the oil after a few minutes and top it off if it is low. If the red light doesn’t go out within ten seconds after the start, turn the car off again and have it towed.',
    },
    checkUp: 'helps',
  },
  'brake-light': {
    group: 'light', name: 'Brake warning light is on',
    words: ['red brake light', 'dash', 'dashboard', 'parking brake light', 'emergency brake', 'handbrake', 'exclamation mark in a circle', 'brake symbol', 'brake system'],
    means: 'It can simply be the parking brake. If that is off, the brake fluid is low or the brakes have a fault.',
    causes: [
      { text: 'Parking brake not fully released', place: 'rear-brakes', check: 'With the car parked, set it once more and release it all the way.' },
      BRAKE_FLUID,
      FRONT_PADS,
      BRAKE_LEAK,
    ],
    driving: {
      advice: 'stop',
      text: 'Don’t drive if it stays on with the parking brake off. Stop where it is safe and have the car towed to a shop, even if the pedal feels normal.',
    },
    checkUp: 'blind',
  },
  'abs-light': {
    group: 'light', name: 'ABS or traction control light is on',
    words: ['anti-lock', 'antilock', 'stability control', 'skid', 'slippery', 'esc', 'vsc', 'tcs', 'esp', 'wheel speed sensor', 'traction light', 'yellow brake light'],
    means: 'The normal brakes still work, but the wheels can lock or spin on a slippery road. If the traction light only flashes for a moment, it is just doing its job.',
    causes: [
      { text: 'Traction control switched off by its button', place: null, check: 'The light says OFF. Press the button with the skidding car.' },
      { text: 'Dirty or damaged sensor at a wheel', place: 'front-brakes', check: 'It came on after snow, mud or work on the brakes.' },
      { text: 'Battery that was empty or disconnected', place: 'battery', check: 'It goes off by itself after a short drive.' },
      { text: 'Faulty control unit of the brakes', place: 'brake-fluid' },
    ],
    driving: { advice: 'soon', text: 'Keep more distance, most of all on wet or icy roads, and have it checked this week. If the red brake light is on too, stop and don’t drive.' },
    checkUp: 'blind',
  },
  'temperature-light': {
    group: 'light', name: 'Temperature light or gauge is red',
    words: ['overheating', 'over heating', 'running hot', 'too hot', 'temp gauge', 'temp light', 'hot engine', 'thermometer', 'coolant light', 'high temperature', 'boiling over'],
    means: 'The engine is much too hot, often because it has too little coolant. A few more minutes of driving can ruin it.',
    causes: [LOW_COOLANT, COOLANT_HOSE, FAN, { text: 'Thermostat that sticks closed', place: 'thermostat' }, WATER_PUMP],
    driving: {
      advice: 'stop',
      text: 'Stop where it is safe and turn the car off. Open the hood only when no steam comes out, and the coolant cap only when the engine is cold, which takes hours, because hot coolant can scald you. Don’t drive until the cause is found.',
    },
    checkUp: 'helps',
  },
  'airbag-light': {
    group: 'light', name: 'Airbag light is on',
    words: ['srs', 'air bag', 'restraint', 'seat belt light', 'passenger airbag off'],
    means: 'The airbag system found a fault in itself. In a crash, the airbags may not open.',
    causes: [
      { text: 'Known fault with an open recall', place: null, job: 'recall', check: 'Look up your car at nhtsa.gov/recalls. The repair is free.' },
      { text: 'Passenger seat that is empty or holds something light', place: null, check: 'If the light only says that the passenger airbag is off, that is normal then. It has to go out when an adult sits there. Children under 13 belong in the back seat.' },
      { text: 'Loose plug under a front seat', place: null, check: 'It came on after something was pushed under the seat. Take that out, but don’t touch the plugs themselves.' },
      { text: 'Worn contact in the steering wheel, called clock spring', place: 'steering', check: 'The horn or the buttons on the wheel don’t work either.' },
    ],
    driving: { advice: 'soon', text: 'The car drives as always, but the airbags may not protect you. Have it checked this week, and don’t work on it yourself.' },
    checkUp: 'blind',
  },
  'hybrid-warning': {
    group: 'light', name: 'Hybrid system warning is on',
    words: ['check hybrid system', 'power system', 'red triangle', 'hybrid battery', 'electric system', 'ev', 'ready light', 'high voltage', 'hybrid malfunction'],
    means: 'The electric side of the car found a fault. It can be the small 12-volt battery or a blocked air vent, but also the big battery or its electronics.',
    causes: [
      { ...WEAK_BATTERY, check: 'This is the small battery that every car has. It is a few years old, or it was empty lately.' },
      {
        text: 'Blocked air vent of the battery, often by the back seat', place: 'hybrid-battery',
        check: 'Some hybrids have a small grille near the back seat. Vacuum it, and keep bags and coats away from it.',
      },
      {
        text: 'Low coolant in the tank of the inverter', place: 'inverter', job: 'hybrid-coolant',
        check: 'Many hybrids have a second coolant tank under the hood. Look at its level only when the car is off and cold.',
      },
      { text: 'Worn hybrid battery', place: 'hybrid-battery' },
    ],
    driving: {
      advice: 'stop',
      text: 'Don’t drive on if the display tells you to stop. Stop where it is safe and read the message. If it lets you drive, go straight to a shop trained for hybrids.',
    },
    checkUp: 'helps',
    drives: ['hybrid'],
  },

  // Leaks and smoke
  'leak-water': {
    group: 'leak', name: 'Clear water under the car',
    words: ['puddle', 'dripping water', 'condensation', 'wet spot', 'drain', 'leaking water', 'water on the floor', 'wet carpet', 'passenger side', 'clear liquid'],
    means: 'Almost always this is harmless: the air conditioning takes water out of the air and lets it drip on the ground. Real water has no color and no smell, and it isn’t slippery.',
    causes: [
      { text: 'Water from the air conditioning', place: 'air-conditioning', check: 'It drips after a drive with the A/C on and stops after a while.' },
      { text: 'Water from the exhaust', place: 'exhaust-pipe', check: 'It drips from the tailpipe until the engine is warm, which is normal.' },
      { text: 'Leaking washer fluid', place: 'washer-fluid', check: 'It is blue, green or orange and smells like glass cleaner.' },
      { text: 'Clogged drain of the air conditioning', place: 'air-conditioning', check: 'The carpet in front of the passenger seat is wet.' },
    ],
    driving: null,
    checkUp: 'blind',
  },
  'leak-oil': {
    group: 'leak', name: 'Brown or black oil under the car',
    words: ['oil leak', 'oil spot', 'dripping oil', 'puddle', 'driveway stain', 'amber', 'greasy', 'oil stain', 'drops'],
    means: 'Fresh engine oil is amber, old oil is dark brown or black. A few drops are common in older cars, but an engine that runs low on oil gets ruined.',
    causes: [
      LOOSE_OIL_FILTER,
      TOP_GASKET,
      { text: 'Leaking seal or oil pan at the bottom of the engine', place: 'engine', check: 'Leave a piece of cardboard under the car overnight. The drops show where to look.' },
    ],
    driving: { advice: 'soon', text: 'If it runs or drips fast, or started right after an oil change, don’t drive until it is fixed. Otherwise check the oil level before the next drive and once a week. If the oil light comes on, stop and turn the car off at once.' },
    checkUp: 'blind',
  },
  'uses-oil': {
    group: 'leak', name: 'Uses up oil between oil changes',
    words: ['oil level drops', 'losing oil', 'loses oil', 'low on oil', 'burning oil', 'oil consumption', 'adding oil', 'topping off', 'quart', 'dipstick', 'oil disappears'],
    means: 'Every engine burns a little oil. If it takes a quart (about 1 liter) every 1,000 miles (1,600 km), that is a lot, even though some makers call it normal.',
    causes: [
      { text: 'Oil that drips out somewhere', place: 'engine', check: 'Leave a piece of cardboard under the car overnight and look for brown or black drops.' },
      { text: 'Old or too thin engine oil', place: 'oil', job: 'oil', check: 'The oil cap or the owner’s manual says which kind the engine needs.' },
      PCV_VALVE,
      {
        text: 'Worn seals or piston rings inside the engine', place: 'engine',
        check: 'Blue smoke comes out of the tailpipe after you start the engine or when you accelerate.',
      },
    ],
    driving: { advice: 'soon', text: 'Check the oil at every fill-up, and top it off in time. If the oil light comes on, stop and turn the car off at once.' },
    checkUp: 'blind',
  },
  'leak-coolant': {
    group: 'leak', name: 'Green, orange or pink puddle',
    words: ['coolant leak', 'antifreeze', 'leaking coolant', 'yellow', 'drips', 'radiator leak', 'green fluid', 'green liquid', 'orange fluid', 'pink fluid', 'colored water'],
    means: 'That is usually coolant, which keeps the engine from overheating. It tastes sweet and is poisonous, so keep children and pets away and wipe up every drop.',
    causes: [
      COOLANT_HOSE,
      { text: 'Cracked coolant tank or loose cap', place: 'coolant-tank', check: 'Once the engine is cold, look for dried crust around the tank and its cap.' },
      RADIATOR,
      WATER_PUMP,
    ],
    driving: COOLANT,
    checkUp: 'helps',
  },
  'loses-coolant': {
    group: 'leak', name: 'Coolant level keeps dropping',
    words: ['low coolant', 'losing coolant', 'loses coolant', 'antifreeze', 'adding coolant', 'topping off', 'coolant disappears', 'no puddle', 'reservoir', 'overflow tank', 'low coolant light'],
    means: 'Coolant doesn’t get used up, so it gets out somewhere. If you never see a puddle, it may dry on hot parts, drip inside the car or leak into the engine.',
    causes: [
      { text: 'Worn cap of the coolant tank or radiator', place: 'coolant-tank', check: 'Once the engine is cold, look for a cracked rubber ring and dried crust around the cap.' },
      COOLANT_HOSE,
      RADIATOR,
      HEATER_CORE,
      HEAD_GASKET,
    ],
    driving: COOLANT,
    checkUp: 'helps',
  },
  'leak-red': {
    group: 'leak', name: 'Red or reddish-brown fluid under the car',
    words: ['transmission leak', 'transmission fluid', 'power steering leak', 'atf', 'red oil', 'red puddle', 'leaking red', 'drops'],
    means: 'It is usually transmission fluid or power steering fluid. In most cars both drip under the front half, and in most pickups the transmission sits farther back. Both turn brown with age.',
    causes: [
      { text: 'Leaking gasket or seal of the transmission', place: 'transmission', check: 'Leave a piece of cardboard under the car overnight. In most cars the drops are next to the engine, in most pickups farther back.' },
      { text: 'Leaking power steering hose', place: 'steering', check: 'The level in the small tank with a steering wheel on its cap is low.' },
      { text: 'Leaking line between transmission and radiator', place: 'radiator', check: 'The drops are close to the front bumper.' },
    ],
    driving: { advice: 'soon', text: 'Have it looked at before the next longer drive, because a transmission without enough fluid can be ruined. If it already slips, don’t drive.' },
    checkUp: 'blind',
  },
  'leak-fuel': {
    group: 'leak', name: 'Gas drips from the car',
    words: ['fuel leak', 'gas leak', 'gasoline', 'leaking gas', 'leaking fuel', 'smells like gas', 'puddle', 'gas tank leak'],
    means: 'Gas is thin, smells strongly and dries quickly. One spark is enough to set it on fire.',
    causes: [
      { text: 'Overfilled tank', place: 'fuel-tank', check: 'It dripped only once, right after you filled up past the first click.' },
      FUEL_LINE,
      { text: 'Rusty or damaged fuel tank', place: 'fuel-tank' },
      INJECTOR,
    ],
    driving: {
      advice: 'stop',
      text: 'Stop, turn the car off and get everyone away from it. Don’t start it again, keep flames and cigarettes away and have it towed, and call 911 if gas keeps running out.',
    },
    checkUp: 'blind',
  },
  'leak-brake': {
    group: 'leak', name: 'Oily fluid near a wheel',
    words: ['brake fluid leak', 'leaking brake fluid', 'wet wheel', 'wet tire', 'slippery', 'yellowish', 'inside of the wheel', 'brake line'],
    means: 'It can be brake fluid, which is clear to light brown and slippery. With a leak there, the brakes can fail.',
    causes: [
      { ...BRAKE_LEAK, check: 'Look at the small brake fluid tank under the hood. If its level has dropped, it is probably this.' },
      { text: 'Leaking rear brake', place: 'rear-brakes', check: 'The inside of a rear wheel is wet.' },
      { text: 'Grease from a torn boot of a drive shaft', place: 'drive-shafts', check: 'It is thick and dark, and it is spread around the inside of the wheel.' },
      { text: 'Leaking shock absorber', place: 'rear-suspension', check: 'The shock absorber behind the wheel is oily.' },
    ],
    driving: { advice: 'stop', text: 'Don’t drive until you know what it is. If the brake fluid is low or the pedal feels soft, have the car towed.' },
    checkUp: 'blind',
  },
  'smoke-white': {
    group: 'leak', name: 'White smoke from the tailpipe',
    words: ['white exhaust', 'white cloud', 'vapor', 'cold start', 'exhaust smoke', 'head gasket', 'blown head gasket', 'tail pipe', 'smoking exhaust'],
    means: 'Thin white vapor on a cold day is only water, and it is gone once the engine is warm. Thick smoke that stays and smells sweet means that coolant gets into the engine.',
    causes: [
      { text: 'Water vapor on a cold day', place: 'exhaust-pipe', check: 'It vanishes in the air right away and stops after a few minutes of driving.' },
      { ...HEAD_GASKET, check: 'The smoke smells sweet, and the coolant gets low without a puddle.' },
      { ...INJECTOR, check: 'The smoke smells strongly of gas.' },
    ],
    driving: {
      advice: 'stop',
      text: 'Don’t drive if the smoke is thick and doesn’t stop once the engine is warm. Turn the car off and have it towed, because driving on can ruin the engine. Thin vapor on a cold day is no reason to worry.',
    },
    checkUp: 'helps',
  },
  'smoke-blue': {
    group: 'leak', name: 'Blue smoke from the tailpipe',
    words: ['bluish', 'gray smoke', 'burning oil', 'oil smoke', 'exhaust smoke', 'puff', 'startup', 'tail pipe', 'smoking exhaust'],
    means: 'The engine burns oil. A short puff when you start is common in older cars, but a steady trail needs a look.',
    causes: [
      { text: 'Too much oil in the engine', place: 'oil', check: 'Look at the dipstick. The level belongs between the two marks. If it is above, have some drained before you drive on, because too much oil can damage the engine.' },
      PCV_VALVE,
      { text: 'Hardened valve seals', place: 'engine', check: 'It smokes mostly when you start the engine or after it idled for a while.' },
      { text: 'Worn piston rings', place: 'engine', check: 'It smokes most when you accelerate.' },
    ],
    driving: { advice: 'soon', text: 'Check the oil now and at every fill-up, because the level can drop fast. Over time the burned oil can also ruin the catalytic converter.' },
    checkUp: 'blind',
  },
  'smoke-black': {
    group: 'leak', name: 'Black smoke from the tailpipe',
    words: ['dark smoke', 'soot', 'running rich', 'too much fuel', 'exhaust smoke', 'tail pipe', 'smoking exhaust'],
    means: 'The engine gets more fuel than it can burn. It uses more gas then, and black soot collects at the tailpipe.',
    causes: [AIR_FILTER, AIR_FLOW_DIRT, OXYGEN_SENSOR, INJECTOR],
    driving: { advice: 'soon', text: 'Have it looked at this week. The extra fuel can overheat and ruin the catalytic converter.' },
    checkUp: 'helps',
  },
  steam: {
    group: 'leak', name: 'Steam from under the hood',
    words: ['steaming', 'smoke from the hood', 'engine smoking', 'boiling', 'overheating', 'radiator burst', 'white cloud', 'hood smoking'],
    means: 'Hot coolant is getting out, and the engine is probably too hot. After rain or a car wash, a little steam can be water that dries on the radiator.',
    causes: [
      { text: 'Rain or wash water on the hot radiator', place: 'radiator', check: 'It is thin, has no smell and is gone after a few minutes, and the temperature is normal.' },
      { ...COOLANT_HOSE, text: 'Burst or loose coolant hose', check: 'Wait until everything is cold. Then look for wet hoses and a puddle.' },
      RADIATOR,
      FAN,
    ],
    driving: {
      advice: 'stop',
      text: 'Stop where it is safe, turn the car off, get out and keep the hood closed until the steam is gone. If you see flames or dark smoke, get at least 100 feet (30 m) away and call 911. Tell them if it is a hybrid or electric car.',
    },
    checkUp: 'helps',
  },

  // Smells
  'smell-musty': {
    group: 'smell', name: 'Musty smell from the vents',
    words: ['moldy', 'mold', 'mildew', 'dirty socks', 'damp', 'stinks', 'stale', 'wet dog', 'ac smells', 'a/c'],
    means: 'Water stays in the air conditioning, and mold or bacteria grow there. It does no harm to the car, but it can bother people with allergies.',
    causes: [
      { ...CABIN_FILTER, text: 'Old cabin air filter' },
      {
        text: 'Damp air conditioning', place: 'air-conditioning',
        check: 'Switch the A/C off a few minutes before you arrive, but leave the fan on. If it smells less after a week, that was it.',
      },
      WET_CARPET,
    ],
    driving: null,
    checkUp: 'blind',
  },
  'smell-fuel': {
    group: 'smell', name: 'Smells like gas',
    words: ['gasoline', 'fuel smell inside', 'fumes', 'gas odor', 'raw fuel', 'petrol'],
    means: 'A short whiff after you filled up is normal. A smell that stays can be a leak, and gas catches fire easily.',
    causes: [
      FUEL_CAP,
      { text: 'Spilled gas or an overfilled tank', place: 'fuel-tank', check: 'It started at the gas station and is gone by the next day.' },
      { text: 'Cracked vapor hose', place: 'vapor-lines', check: 'The smell is faint and nothing drips. A check-up may show a code for it, but leave that for later.' },
      { ...FUEL_LINE, check: 'There are wet spots under the car that smell of gas.' },
      INJECTOR,
    ],
    driving: {
      advice: 'stop',
      text: 'Don’t drive if the smell is strong, comes back or you see drops. Turn the car off and don’t switch it on again. Don’t leave it in a garage, keep flames and cigarettes away and have it towed.',
    },
    checkUp: 'helps',
  },
  'smell-burning': {
    group: 'smell', name: 'Smells like burning rubber or plastic',
    words: ['burnt', 'burning smell', 'electrical', 'hot brakes', 'melting', 'wires', 'smoke inside the car', 'something burning', 'fire'],
    means: 'Something gets much too hot. It can be a plastic bag on the exhaust, but also a stuck brake or a melting wire, and that can start a fire.',
    causes: [
      { text: 'Plastic bag or leaves on the hot exhaust', place: 'exhaust-pipe', check: 'Once everything is cold, crouch next to the car and look underneath.' },
      { ...STUCK_BRAKE, check: 'One wheel gives off much more heat than the others. Hold your hand near it, but don’t touch it.' },
      { ...BELT, text: 'Slipping drive belt', check: 'It squeals too.' },
      { text: 'Melting wire', place: 'wiring', check: 'A light, the radio or the fan stopped working at the same time.' },
    ],
    driving: {
      advice: 'stop',
      text: 'Stop where it is safe, turn the car off and get out. If you see smoke or flames, keep the hood closed, get at least 100 feet (30 m) away and call 911. Tell them if it is a hybrid or electric car.',
    },
    checkUp: 'blind',
  },
  'smell-burning-oil': {
    group: 'smell', name: 'Smells like burning oil',
    words: ['burnt oil', 'hot oil', 'oil smell', 'acrid', 'oil on the exhaust'],
    means: 'Oil drips on the hot engine or exhaust and burns off. After an oil change, a few spilled drops can smell for some days.',
    causes: [
      { text: 'Oil spilled at the last oil change', place: 'oil', check: 'The smell fades after a few drives.' },
      { text: 'Loose oil cap', place: 'oil', check: 'With the car off, see if the cap is on tight.' },
      TOP_GASKET,
      LOOSE_OIL_FILTER,
    ],
    driving: {
      advice: 'soon',
      text: 'Check the oil level before the next drive and have the leak found this week. Park outdoors until then, because oil on the hot exhaust can catch fire even after you stop. If smoke comes from under the hood, stop, turn the car off and get out.',
    },
    checkUp: 'blind',
  },
  'smell-eggs': {
    group: 'smell', name: 'Smells like rotten eggs',
    words: ['sulfur', 'egg', 'stink', 'fart', 'sewage', 'catalytic converter'],
    means: 'Gas contains a little sulfur, and the catalytic converter normally takes its smell away. A whiff after hard driving is harmless, but a smell that stays needs a look.',
    causes: [
      { text: 'Gas with more sulfur than usual', place: 'fuel-tank', check: 'It started after you filled up and is gone with the next tank.' },
      {
        text: 'Overcharged battery', place: 'battery',
        check: 'The smell comes from the battery, which may be hot, swollen or wet. Don’t touch it, and keep sparks and flames away.',
      },
      { text: 'Too much fuel in the exhaust', place: 'front-oxygen', check: 'A check-up can show whether the engine gets too much fuel.' },
      { text: 'Overheated or worn catalytic converter', place: 'catalyst' },
    ],
    driving: { advice: 'soon', text: 'Have it looked at this week. If the smell comes from the battery, don’t drive or jump-start the car, because an overcharged battery can burst.' },
    checkUp: 'helps',
  },
  'smell-sweet': {
    group: 'smell', name: 'Smells sweet, like syrup',
    words: ['maple syrup', 'coolant smell', 'antifreeze', 'pancakes', 'candy', 'fruity', 'heater core'],
    means: 'That is what coolant smells like, so it is probably leaking somewhere. Once too much is gone, the engine overheats.',
    causes: [
      { text: 'Loose cap or spilled coolant', place: 'coolant-tank', check: 'Once the engine is cold, see if the cap is on tight, and wipe off dried crust.' },
      COOLANT_HOSE,
      RADIATOR,
      HEATER_CORE,
    ],
    driving: COOLANT,
    checkUp: 'helps',
  },
  'smell-exhaust': {
    group: 'smell', name: 'Smells like exhaust inside',
    words: ['exhaust fumes', 'fumes', 'carbon monoxide', 'headache', 'dizzy', 'cabin'],
    means: 'Exhaust contains carbon monoxide, a poison you can’t see or smell. A headache, dizziness or feeling tired are the first signs of it.',
    causes: [
      { text: 'Snow around the tailpipe, or an open trunk or tailgate', place: 'exhaust-pipe', check: 'Turn the car off, clear the snow or close the trunk, and air it out.' },
      { text: 'Exhaust of the cars ahead', place: null, check: 'It is gone as soon as you are out of traffic.' },
      { text: 'Hole in the exhaust pipe', place: 'exhaust-pipe', check: 'The car is louder than before.' },
      MANIFOLD,
    ],
    driving: {
      advice: 'stop',
      text: 'Open all windows, stop where it is safe, turn the car off and get into fresh air. Don’t drive until the leak is fixed, and call 911 if anyone feels dizzy or sick.',
    },
    checkUp: 'blind',
  },

  // Heat and air conditioning
  'ac-warm': {
    group: 'climate', name: 'A/C doesn’t get cold',
    words: ['air conditioning', 'air conditioner', 'aircon', 'blows warm air', 'blows hot air', 'cooling', 'freon', 'refrigerant', 'recharge', 'compressor', 'not working'],
    means: 'Most often the refrigerant has slowly leaked out over the years. It doesn’t get used up, so if it is low, there is a leak.',
    causes: [
      { ...CABIN_FILTER, check: 'Only a little air comes out, even at full speed. The filter often sits behind the glove box.' },
      { text: 'Leaves and dirt in front of the radiator', place: 'radiator', check: 'With the car off, look through the grille. Keep your fingers out, because the fan can start by itself.' },
      { ...FAN, check: 'It cools on the highway, but not in slow traffic.' },
      { text: 'Too little refrigerant', place: 'air-conditioning', job: 'air-conditioning', check: 'The air is a little cool, but no longer cold.' },
      { text: 'Compressor that doesn’t switch on', place: 'air-conditioning' },
    ],
    driving: { advice: 'soon', text: 'You can drive on, but watch the temperature in slow traffic, because a cooling fan that doesn’t run also lets the engine overheat. If it climbs, stop and turn the car off.' },
    checkUp: 'blind',
  },
  'heat-cold': {
    group: 'climate', name: 'No heat, just cold air',
    words: ['heater blows cold air', 'heater not working', 'heating', 'lukewarm', 'freezing', 'heater core', 'not getting warm'],
    means: 'The heater takes its warmth from the hot coolant of the engine, so it needs some minutes after a cold start. If it stays cold, check the coolant first.',
    causes: [
      LOW_COOLANT,
      OPEN_THERMOSTAT,
      { text: 'Stuck flap behind the dashboard, called blend door', place: null, check: 'The engine is warm, but only one side of the car gets warm air, or none does.' },
      { text: 'Clogged heater core', place: null },
    ],
    driving: { advice: 'soon', text: 'Check the coolant when the engine is cold. If it is low, don’t drive until it is topped off, because the engine can overheat.' },
    checkUp: 'helps',
    drives: WITH_ENGINE,
  },
  'windows-fog': {
    group: 'climate', name: 'Windows fog up inside',
    words: ['foggy windshield', 'condensation', 'misty', 'steamed up', 'defrost', 'defroster', 'defogger', 'damp', 'glass', 'moisture'],
    means: 'Damp air settles on the cold glass. The defrost setting with heat, A/C and outside air clears it fastest.',
    causes: [
      { text: 'Recirculation switched on', place: null, check: 'Press the button with the curved arrow inside a car until its light is off, so fresh air gets in.' },
      { ...WET_CARPET, text: 'Snow, wet clothes or a wet carpet', check: 'Take out what is wet, lift the floor mats and feel the carpet.' },
      CABIN_FILTER,
      { text: 'Air conditioning that no longer dries the air', place: 'air-conditioning', job: 'air-conditioning', check: 'It doesn’t cool in summer either.' },
      HEATER_CORE,
    ],
    driving: { advice: 'soon', text: 'Drive off only when you can see through every window. If the windshield fogs up on the road, turn on defrost, and stop where it is safe if it doesn’t clear.' },
    checkUp: 'blind',
  },
  'vents-weak': {
    group: 'climate', name: 'Little air from the vents',
    words: ['weak airflow', 'air flow', 'no air', 'blower', 'fan not working', 'fan speed', 'only works on high', 'barely blows', 'blows'],
    means: 'Usually the cabin air filter is full of dust and leaves. If the fan only runs at full speed or not at all, it is more likely something electrical.',
    causes: [
      CABIN_FILTER,
      { text: 'Leaves in the air intake below the windshield', place: null, check: 'Look into the slots at the bottom of the windshield, next to the wipers.' },
      { ...FUSE, check: 'The fan doesn’t run at any speed. Turn the car off, then look up the fuse in the owner’s manual. A new one needs the same number, never a higher one.' },
      { text: 'Worn fan motor, or the part that sets its speed', place: null, check: 'The fan squeals, or it only runs at full speed.' },
    ],
    driving: { advice: 'soon', text: 'Without the fan, the windshield doesn’t clear. Don’t drive if it fogs up or freezes over.' },
    checkUp: 'blind',
  },

  // Lights, windows, electronics
  'battery-dead': {
    group: 'electric', name: 'Battery is dead in the morning',
    words: ['dead battery', 'drains overnight', 'flat battery', 'battery drain', 'parasitic draw', 'jump start', 'hold a charge', 'keeps dying', 'new battery', 'sitting'],
    means: 'Something uses power while the car is parked, or the battery is too old to hold it. Most last three to five years.',
    causes: [
      { text: 'Light left on, also in the trunk or the glove box', place: null, check: 'Close everything in the dark and look through the windows. A phone that films inside the closed trunk shows the light there.' },
      { text: 'Device left plugged in', place: 'diagnostic-plug', check: 'Unplug chargers, the dash cam and the adapter of this app overnight.' },
      { ...WEAK_BATTERY, check: 'Its date is on a sticker or stamped into the case. Weeks of short trips can empty a good one too.' },
      ALTERNATOR,
      CONVERTER,
    ],
    driving: JUMP_START,
    checkUp: 'helps',
  },
  'light-out': {
    group: 'electric', name: 'A light is out',
    words: ['bulb', 'headlight', 'head light', 'taillight', 'tail light', 'brake light', 'turn signal', 'blinker', 'blinks fast', 'fast blinking', 'burned out', 'burnt', 'high beam', 'license plate light', 'not working'],
    means: 'Usually it is only the bulb. If a turn signal blinks much faster than normal, one of its bulbs is out.',
    causes: [
      { text: 'Burned-out bulb in front', place: 'headlights', job: 'bulb', check: 'Turn on all lights and walk around the car.' },
      { text: 'Burned-out bulb at the back', place: 'taillights', job: 'bulb', check: 'Park with the back to a wall, step on the brake and look for the red glow in the mirror.' },
      { ...FUSE, check: 'Several lights went out at the same time. Turn the car off, then look up the fuse in the owner’s manual. A new one needs the same number, never a higher one.' },
      { text: 'Corroded contact in the socket of the bulb', place: 'taillights', check: 'Switch the car off and let the bulb cool down. Then take it out and look for green or white crust.' },
    ],
    driving: { advice: 'soon', text: 'Don’t drive in the dark or in rain without headlights, and never without brake lights. A dead bulb can also get you a ticket.' },
    checkUp: 'blind',
  },
  'wipers-bad': {
    group: 'electric', name: 'Wipers smear or don’t move',
    words: ['windshield wipers', 'wiper blades', 'streaks', 'squeaky wipers', 'chatter', 'skip', 'wiper motor', 'washer', 'washer fluid', 'stopped working', 'rain'],
    means: 'Streaks and squeaks come from old rubber or a dirty windshield. If the wipers don’t move at all, it is often a fuse.',
    causes: [
      { text: 'Dirty windshield or wiper blades', place: 'wipers', check: 'Switch the wipers off, not to AUTO. Then wipe the glass and the rubber with glass cleaner and try again.' },
      { text: 'Old wiper blades', place: 'wipers', job: 'wipers', check: 'The rubber is hard, torn or bent.' },
      { text: 'Wipers frozen to the glass', place: 'wipers', check: 'Free them by hand before you switch them on.' },
      { ...FUSE, check: 'You hear no motor. Turn the car off, then look up the fuse in the owner’s manual. A new one needs the same number, never a higher one.' },
      { text: 'Loose wiper arm or worn motor', place: 'wipers', check: 'You hear the motor, but an arm doesn’t move.' },
    ],
    driving: { advice: 'soon', text: 'Don’t drive in rain or snow until they wipe clean.' },
    checkUp: 'blind',
  },
  'window-stuck': {
    group: 'electric', name: 'Window or door lock doesn’t work',
    words: ['power window', 'window won’t go up', 'window down', 'window fell', 'door won’t lock', 'door won’t open', 'unlock', 'child lock', 'switch', 'regulator', 'actuator', 'stuck', 'handle'],
    means: 'If only one window or door is stuck, the trouble is usually inside that door. If several stopped at once, check the lock button and the fuse first.',
    causes: [
      { text: 'Window lock or child lock switched on', place: null, check: 'Press the button with the crossed-out window next to the driver. The child lock is a small lever in the edge of each rear door.' },
      { ...FUSE, check: 'All windows or all locks stopped at once. Turn the car off, then look up the fuse in the owner’s manual. A new one needs the same number, never a higher one.' },
      { text: 'Frozen or dry seal, or a dry lock', place: null, job: 'hinges', check: 'Let it thaw, and don’t force it. If you warm up the car for that, do it outdoors, never in a garage.' },
      { text: 'Worn switch, motor or cable inside the door', place: null, check: 'Try the switch on the driver’s door too. If you hear a motor but nothing moves, something broke inside.' },
    ],
    driving: null,
    checkUp: 'blind',
  },
  'key-dead': {
    group: 'electric', name: 'Remote key doesn’t work',
    words: ['key fob', 'fob', 'remote', 'keyless', 'unlock', 'lock', 'key battery', 'key not detected', 'no key', 'clicker', 'button'],
    means: 'Usually the small battery in the key is empty. Most remotes hide a metal key that still opens the driver’s door.',
    causes: [
      { ...KEY_BATTERY, check: 'Your second key still works. To start the car, hold the empty one right against the start button.' },
      { text: 'Phone or another key right next to it', place: null, check: 'Keep them apart and try again.' },
      { ...WEAK_BATTERY, check: 'The inside lights stay dark too.' },
      { text: 'Key that the car no longer knows', place: null, check: 'A new battery in the key doesn’t help, but your second key works.' },
    ],
    driving: null,
    checkUp: 'blind',
  },
  'lights-dim': {
    group: 'electric', name: 'Lights are dim or flicker',
    words: ['flickering', 'dimming', 'headlights', 'head lights', 'yellow headlights', 'foggy headlights', 'cloudy headlights', 'pulsing', 'interior lights', 'brighter', 'low voltage'],
    means: 'If all lights get dim, the car has too little electric power. If only the headlights are weak, their plastic covers may have turned yellow.',
    causes: [
      { text: 'Cloudy headlight covers', place: 'headlights', check: 'The plastic is yellow or milky. Polishing often clears it.' },
      TERMINALS,
      { ...WEAK_BATTERY, check: 'The lights are fine while you drive, but get dim soon after you turn the car off.' },
      { ...ALTERNATOR, check: 'The lights get brighter when you press the gas. A check-up shows whether the battery gets charged.' },
      CONVERTER,
    ],
    driving: {
      advice: 'soon',
      text: 'If all lights get dimmer while you drive, the battery probably isn’t being charged and the car will soon quit. In the dark, stop where it is safe before the headlights go out. By day, drive straight to the nearest shop and don’t turn the car off on the way.',
    },
    checkUp: 'helps',
  },
} satisfies Record<string, About>;
