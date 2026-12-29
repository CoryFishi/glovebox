import type { Cause } from './symptoms.ts';

/**
 * How an owner can tell whether it is this suspect, for the faults in stories.ts, by the words that stand there.
 *
 * Only what is safe without special tools: with the car off, or from a distance. `job` is what usually fixes it. An
 * empty one takes a shop to tell. test/checks.test.ts makes sure that every suspect is in here.
 */
type Check = Pick<Cause, 'check' | 'job'>;

const PLUG = 'Turn the car off and let it cool down. If you can reach the connector from above, unplug it, look for crust, bent pins and water, and push it back in until it clicks.';
const PLUGS = 'Turn the car off and let it cool down. Look for crust and water at connectors under the hood, and push them in until they click. Never touch orange cables or yellow connectors.';
const WIRE = 'Turn the car off and let it cool down. Follow the wire as far as you can see it from above, and look for spots that are chafed, melted or chewed.';
const PART = 'Suspect it only when its connector and its wire are fine. A shop can measure it before you pay for a new one.';
const FUSE = 'Turn the car off first. The owner’s manual shows which fuse it is, and a blown one has a broken strip inside. A new one needs the same number, never a higher one.';
const OLD_OIL = 'Old oil makes it stick. Look up when the oil was last changed, and which kind the engine needs.';
const HISS = 'Outdoors, in Park with the parking brake set, listen for a hiss while the engine idles. Keep hands, hair and sleeves away from everything that turns. In a hybrid, leave this to a shop, because the engine starts and stops by itself.';
const HOT_WIRE = 'Once the exhaust is cold, follow the wire from the sensor as far as you can see it, and look for melted or chafed spots. Never crawl under a car that only a jack holds.';
const EXHAUST_LEAK = 'Start the cold engine outdoors and listen for ticking or puffing. Once the exhaust is cold again, look for black soot at its joints. Never crawl under a car that only a jack holds.';
const FILTER_BOX = 'With the car off, open the filter box. The filter should lie flat in its frame, without dirt or leaves in its folds. Close every clip afterwards.';
const HYBRID_SHOP = 'It takes a shop trained for hybrids to tell. Never open the high-voltage battery or touch orange cables, because their voltage can kill.';

export const CHECKS: Readonly<Record<string, Check>> = {
  // Oil and coolant
  'Low coolant. Check it only when the engine is cold': {
    check: 'Look at the level through the side of the coolant tank. It belongs between the two marks, or at the line if there is only one.', job: 'coolant-top-up',
  },
  'Leaking or loose coolant hose': { check: 'Once the engine is cold, look for wet spots and dried crust along the hoses.' },
  'Leaking radiator': { check: 'Once the engine is cold, look for wet spots and dried crust on the radiator, and for drops under the front bumper.' },
  'Blocked radiator or cooler': {
    check: 'With the car off, look through the grille for leaves and dirt. Keep your fingers out, because the fan can start by itself.', job: 'cooling-check',
  },
  'Cooling fan that doesn’t start': { check: 'The engine gets too hot in slow traffic, but not on the highway.' },
  'Loose or corroded connector at the fan': {
    check: 'Turn the car off, take the key with you and let it cool down, because the fan can start by itself. Unplug the connector, look for crust and melting, and push it back in until it clicks.',
  },
  'The fan motor itself': {
    check: 'Outdoors on a warm day, in Park with the parking brake set, start the car and put the A/C on full. If the fan behind the radiator starts within minutes, its motor works. Watch it from a distance.',
  },
  'Sticking thermostat': { check: 'The temperature climbs too fast after a start, or it never gets to where it usually is.' },
  'Thermostat stuck open': {
    check: 'After 20 minutes of driving, the temperature gauge is still low, or a check-up with the engine on shows coolant below about 170°F (75°C). In a hybrid, that can be normal.',
  },
  'Loose or corroded connector on the thermostat': { check: PLUG },
  'Damaged wire to the thermostat': { check: WIRE },
  'The thermostat itself': { check: PART },
  'Worn water pump': { check: 'Once the engine is cold, look for drops and dried crust near the belt. A worn pump often leaks there.' },
  'The temperature sensor itself': {
    check: 'Run a check-up before the first start of the day. The coolant should be about as cold as the intake air, and both about as cold as the air around the car.',
  },
  'Loose or corroded connector at the pump': { check: PLUG },
  'The pump itself': { check: PART },
  'Low or old engine oil. Check the level': {
    check: 'Switch the car off on level ground and wait five minutes. Wipe the dipstick, push it all the way in and pull it out again. Without one, look in the display. Then look up when the oil was last changed.', job: 'oil-top-up',
  },
  'Loose or corroded connector on the oil level sensor': { check: PLUG },
  'Loose or corroded connector on the oil pump valve': { check: PLUG },
  'Sticking oil pump valve': { check: OLD_OIL, job: 'oil' },
  'The oil pressure sensor itself': {
    check: 'A shop can tell by measuring the oil pressure with a gauge. If the oil light is on, leave the engine off until then, because the light may be right.',
  },
  'Worn oil pump or clogged oil passages': {},

  // Sensors and wires in general
  'Loose or corroded connector on the sensor': { check: PLUG },
  'Damaged wire to the sensor': { check: WIRE },
  'The sensor itself': { check: PART },
  'Loose or corroded connector on a sensor': { check: PLUGS },
  'Loose or corroded connector': { check: PLUGS },
  'Chafed wire': { check: 'Turn the car off and let it cool down. Look along the wires you can see, above all where they rub on metal or pass hot parts.' },
  'Short circuit inside one of the sensors': {},
  'Blown fuse or bad relay': {
    check: 'With the car off, look up the fuse in the owner’s manual. A blown one has a broken strip inside. A new one needs the same number, never a higher one. A relay takes a shop to test.',
  },
  'Blown fuse of the computer that went quiet': { check: FUSE },

  // Ignition and engine
  'Loose or corroded connector on an ignition coil': { check: 'Turn the car off and let it cool down. Press each connector on the coils in until it clicks, and look for crust and bent pins.' },
  'The ignition coil itself': {
    check: 'If the code names one cylinder and each has its own coil, swap that coil with the one next to it while the car is off and cold. If the next check-up also names the other cylinder, it is the coil.',
  },
  'Damaged wire to the coil': { check: WIRE },
  'Worn spark plugs': { check: 'Look up when they were last changed. Most last 60,000 to 100,000 miles (100,000 to 160,000 km), in turbo engines often less.', job: 'spark-plugs' },
  'Worn or wrong spark plugs': { check: 'Look up when they were last changed, and if the new ones were the kind that the owner’s manual names.', job: 'spark-plugs' },
  'Loose or corroded connector on a glow plug': { check: PLUG },
  'The glow plug itself': { check: PART },
  'Gas with a lower octane number than the car needs': { check: 'Compare what you last filled up with to the number inside the fuel door or in the owner’s manual.' },
  'Soot built up in the cylinders': {},
  'Worn cylinder that loses pressure': {},
  'Sticking or dirty oil valve of the valve timing': { check: OLD_OIL, job: 'oil' },
  'Loose or corroded connector on the oil valve': { check: PLUG },
  'Sticking oil valve of the cylinder shut-off': { check: OLD_OIL, job: 'oil' },
  'Stretched timing chain or worn belt': {
    check: 'A stretched chain often rattles for a few seconds after a cold start, but it can stretch without a sound. A belt gives no warning at all, so look up if it is due.',
  },
  'The camshaft sensor itself': { check: PART },
  'Loose or cracked breather hose': { check: 'With the car off and cold, look for cracks in the thin hose between the top of the engine and the air pipe.' },
  'Sticking ventilation valve': {
    check: 'In many older cars, it sits in the cover on top of the engine and pulls out by hand. With the car off and cold, shake it. One that doesn’t rattle is clogged. Then push it back in.',
  },

  // Air
  'Loose or cracked hose between air filter and engine': { check: 'With the car off, look for cracks in the big black hose and for loose clamps at its ends.' },
  'Loose or cracked vacuum hose': { check: HISS },
  'Vacuum hose that slipped off, or a leaking gasket': { check: HISS },
  'Air filter box that isn’t closed properly': { check: 'With the car off, press the lid down all the way around and close every clip.' },
  'Clogged or badly seated air filter': { check: FILTER_BOX, job: 'air-filter' },
  'Clogged air filter': { check: FILTER_BOX, job: 'air-filter' },
  'Dirt on the air flow sensor': {
    check: 'Oiled air filters often leave it there. Clean it with the car off, and only with a spray for this sensor, because it breaks when you touch it. Let it dry before you start the car.',
  },
  'Connector left off after an air filter change': { check: 'With the car off, look for a loose plug near the filter box, and push it in until it clicks.' },
  'Dirt in the throttle': {
    check: 'With the car off, take the air hose off and look in with a flashlight, but keep your fingers out. A thick black edge around the flap is worth cleaning. Then put the hose back on.', job: 'throttle-cleaning',
  },
  'Loose or corroded connector at the throttle': {
    check: 'With the car off and cold, press the connector in until it clicks, and look for crust and water. Don’t unplug it, because some cars then have to learn the throttle again.',
  },
  'Damaged wire to the throttle': { check: WIRE },
  'The throttle motor itself': { check: PART },
  'The throttle sensor itself': { check: PART },
  'Loose or corroded connector at the pedal': { check: 'With the car off, look above the gas pedal with a flashlight. The connector should be dry and sit tight.' },
  'Damaged wire to the pedal': { check: 'With the car off, look above the gas pedal with a flashlight for a wire that is pinched or chafed.' },
  'The pedal sensor itself': { check: PART },
  'Sticking idle valve, on older cars': { check: 'Only cars with a cable from the gas pedal to the throttle have one. A shop can clean it.' },
  'Loose or corroded connector on the flap motor': { check: PLUG },
  'Flaps stuck with soot': {},
  'Loose or cracked hose between turbo and engine': { check: 'It hisses or whistles when you press the gas hard. With the car off and cold, look for cracks, oily spots and loose clamps.' },
  'Sticking valve at the turbo': {},
  'The turbo itself': { check: 'It whines like a siren, or blue smoke comes from the tailpipe.' },

  // Fuel
  'Almost empty tank. The gauge can be wrong': { check: 'Put in at least two gallons (8 liters), and see if it still happens.' },
  'Water or dirt in the fuel': { check: 'It began soon after you filled up.' },
  'Old or watery fuel': { check: 'The car stood for months, or it began soon after you filled up.' },
  'Weak fuel pump or clogged fuel filter': { check: 'The car has less power uphill and at high speed, when the engine needs the most fuel.', job: 'fuel-filter' },
  'The fuel pump itself': { check: 'Turn the ignition on without starting. Many cars hum for two seconds near the back seat, and silence can mean that the pump doesn’t run.' },
  'Loose or corroded connector on an injector': {
    check: 'Turn the car off and let it cool down. Press each connector on the injectors in until it clicks. Don’t loosen anything else there, because the fuel is under pressure.',
  },
  'Damaged wire to the injector': { check: WIRE },
  'The injector itself': { check: PART },
  'Clogged fuel injector': {},
  'Leaking fuel injector': {
    check: 'If it smells of gas under the hood or something drips there, don’t start the car. A leak inside the engine shows as black smoke or a strong smell of gas from the tailpipe.',
  },
  'Fuel pressure that is too high': {},
  'The fuel pressure sensor itself': { check: 'A shop can measure it before you pay for a new one. Don’t loosen anything there, because the fuel is under pressure.' },
  'Loose or cracked fuel line': { check: 'If you smell gas or see a wet spot under the car, don’t start it. Have it towed, and keep flames and sparks away.' },
  'Loose or corroded connector at the tank': {},
  'Loose or corroded connector at the fuel line': {
    check: 'With the car off and cold, press the connector in until it clicks, if you can reach it from above. Don’t loosen anything else there, because the fuel is under pressure.',
  },
  'Sticking or worn float in the tank': { check: 'The gauge jumps, or it stays in one place no matter how much you fill in.' },

  // Fuel vapor
  'Loose or cracked fuel cap': { check: 'Turn it until it clicks, and look for cracks in its rubber ring. Some newer cars only have a flap.' },
  'Loose or cracked vapor hose': { check: 'With the car off, look at the thin hoses around the purge valve under the hood. For the ones under the car, shops use smoke to find the leak.' },
  'Pinched or blocked vapor hose': {},
  'Sticking purge valve': {
    check: 'If it stays open, the car is often hard to start right after you filled up. If it stays closed or only leaks a little, you notice nothing, and only a shop can test it.',
  },
  'Loose hose or connector at the purge valve': { check: 'With the car off, push the hose and the connector on until they sit tight.' },
  'Loose or corroded connector on the purge valve': { check: PLUG },
  'Damaged wire to the purge valve': { check: WIRE },
  'The purge valve itself': { check: PART },
  'Sticking vent valve': {
    check: 'If it stays closed, the gas pump keeps shutting off, though the tank isn’t full. If it stays open, you notice nothing, and only a shop can test it.',
  },
  'Loose or corroded connector on the vent valve': {},
  'Dust or spider webs in the vent': { check: 'It is likely after dusty roads, or if the car stood for months. A shop can blow the vent clear.' },

  // Exhaust
  'Leak in the exhaust near the sensors': { check: EXHAUST_LEAK },
  'Leak in the exhaust ahead of the sensor': { check: EXHAUST_LEAK },
  'Damaged wire or connector near the hot exhaust': { check: HOT_WIRE },
  'Blown fuse of the sensor heater': { check: FUSE },
  'The oxygen sensor itself': { check: PART },
  'The front oxygen sensor itself': { check: PART },
  'The rear oxygen sensor itself': { check: PART },
  'Misfires or burned oil that wear the converter': { check: 'The engine shakes, or blue smoke comes from the tailpipe. That has to be fixed first, or a new converter wears out too.' },
  'Worn catalytic converter': { check: 'Suspect it last, because it costs the most. A shop can test it before you pay for a new one.' },
  'Loose or corroded connector on the valve': { check: PLUG },
  'Soot in the valve or its pipe': {},
  'Loose or cracked hose at the pump': { check: 'With the car off and cold, look for cracks along the hose, and see if it sits tight on the pump.' },
  'Sticking valve or worn pump': {
    check: 'Listen outdoors right after a cold start. Many of these pumps hum like a vacuum cleaner for up to two minutes. Silence or a howl points to the pump. The valve can stick either way.',
  },
  'Soot filter that needs a longer drive, on diesels': {
    check: 'A drive of 20 to 30 minutes on the highway often cleans it. The owner’s manual has the exact steps. Don’t park on dry grass afterwards, because the exhaust is very hot.',
  },
  'Low or old exhaust fluid, on diesels': { check: 'The display shows how much is left. It goes into its own tank, often with a blue cap, and never into the fuel.' },

  // Electricity
  'Loose or corroded battery terminals': {
    check: 'With the car off, look first. If the battery is swollen, wet or smells like rotten eggs, don’t touch it. If not, look for crust and see if a cable clamp moves by hand.', job: 'battery-check',
  },
  'Weak battery or loose terminals': {
    check: 'With the car off, see if a cable clamp moves by hand. Most batteries last three to five years, but a younger one can be weak too. Many parts stores test it for free.', job: 'battery-check',
  },
  'Old or empty battery': {
    check: 'Its date is on a sticker or stamped into the case. Most last three to five years, but a younger one can be weak or empty too. Many parts stores test it for free.', job: 'battery-check',
  },
  'Light left on, or the car stood for weeks': {
    check: 'Charge the battery fully, which some parts stores do for free, because an hour of driving is often not enough. If a check-up the next morning shows a good battery, that was it.',
  },
  'Adapter or other device left in the diagnostic socket': {
    check: 'Charge the battery, then leave the socket empty for a few nights. If the next check-up shows a good battery, that was it.',
  },
  'Device left in the diagnostic socket': {
    check: 'Unplug everything, also this app’s adapter. Drive for a few days, but not with a brake or steering light on. If the trouble stays away, that was it. The old code can stay for weeks.',
  },
  'Battery charger or jump start shortly before': { check: 'It was charged or jump-started around the day the code was first seen.' },
  'Loose or rusty ground cable': { check: 'With the car off, follow the black cable from the battery. Where it is bolted to the car, it should be tight and free of rust.' },
  'Loose or worn drive belt': {
    check: 'With the car off, see if the belt is still in place, and look for cracks, frayed edges and shiny sides. Newer belts wear without cracks. After 60,000 miles (100,000 km), have it measured.', job: 'drive-belt',
  },
  'The alternator itself': {
    check: 'A check-up with the engine on shows whether the battery gets charged. If not, although the belt and the cables are fine, suspect the alternator. Have the car towed, because it can quit on the way.',
  },
  'Voltage regulator of the alternator': { check: 'Light bulbs burn out often, or the lights get brighter when you press the gas.' },
  'The converter that charges the 12-volt battery': { check: HYBRID_SHOP },
  'The starter itself': { check: 'You hear one loud click, and the lights stay bright.' },
  'Moisture in the connector of the computer': {},
  'Damaged wire to the computer': { check: WIRE },
  'Software that needs an update': { check: 'Ask a dealer if there is an update for your car.', job: 'software' },
  'The warning light itself': { check: 'Turn the ignition on without starting. All warning lights should come on for a moment.' },

  // Transmission
  'Low or old transmission fluid': {
    check: 'Look for red or brown drops under the front of the car, or farther back in most pickups. Without a leak it is hardly low, but it can be old, so look up when it was last changed.', job: 'transmission-fluid',
  },
  'Loose or corroded connector at the transmission': {
    check: 'With the car off and cold, push the connector in until it clicks and look for crust, but only from above. Stay away from orange cables, because their voltage can kill.',
  },
  'Sticking shift valve': {},
  'Sticking clutch valve': {},
  'Worn clutches inside': { check: 'The engine revs up, but the car hardly gets faster.' },
  'The fluid sensor itself': {},
  'Selector cable or sensor out of place': {
    check: 'The car starts only in Neutral, or the display shows another gear than the one you chose. Park may not hold then, so set the parking brake every time before you get out.',
  },

  // Hybrid
  'Blocked air vent of the battery, often by the back seat': { check: 'Some hybrids have a small grille near the back seat. Vacuum it, and keep bags and coats away from it.' },
  'Corroded connections inside the battery': { check: HYBRID_SHOP },
  'Worn battery modules': { check: 'A shop trained for hybrids can measure each of them.' },
  'Low coolant in the tank of the inverter': {
    check: 'Many hybrids have a second coolant tank under the hood. Look at its level only when the car is off and cold.', job: 'hybrid-coolant',
  },
  'Worn coolant pump of the inverter': { check: 'It takes a shop trained for hybrids to tell.' },

  // Comfort and keys
  'Switch at the pedal that is out of place': {
    check: 'Ask somebody to watch the brake lights. They should come on when you touch the pedal and go off when you let go. If they stay dark, don’t drive. If they work, the switch can still be bad.',
  },
  'Loose or cracked hose to the brake booster': {
    check: 'You hear a hiss when you brake, or the pedal feels hard. Don’t drive with a hard pedal, because the car then needs much more room to stop.',
  },
  'Too little refrigerant': { check: 'The air is a little cool, but no longer cold.', job: 'air-conditioning' },
  'Loose or corroded connector on the pressure sensor': {
    check: 'With the car off and cold, press the connector in until it clicks, and look for crust. Never unscrew the sensor, because refrigerant that sprays out can freeze your skin and eyes.',
  },
  'Damaged sensor or connector, often behind the front bumper': { check: 'The display shows a wrong outside temperature. With the car off, look behind the bumper for a loose or torn wire.' },
  'Key with a weak battery or a damaged chip. Try the spare': { check: 'If the car takes your second key, it is the first one.', job: 'key-battery' },
};
