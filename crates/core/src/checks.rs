/// How an owner can tell whether it is this suspect, for the faults in stories.ts, by the words that stand there.
///
/// Only what is safe without special tools: with the car off, or from a distance. `job` is what usually fixes it. An
/// empty one takes a shop to tell. test/checks.test.ts makes sure that every suspect is in here.
#[serde_with::skip_serializing_none]
#[derive(Clone, Copy, Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Check {
    pub check: Option<&'static str>,
    pub job: Option<&'static str>,
}
pub static CHECKS: &[(&str, Check)] = &[
    // Oil and coolant
    (
        "Low coolant. Check it only when the engine is cold",
        Check {
            check: Some("Look at the level through the side of the coolant tank. It belongs between the two marks, or at the line if there is only one."),
            job: Some("coolant-top-up"),
        },
    ),
    ("Leaking or loose coolant hose", Check { check: Some("Once the engine is cold, look for wet spots and dried crust along the hoses."), job: None }),
    (
        "Leaking radiator",
        Check { check: Some("Once the engine is cold, look for wet spots and dried crust on the radiator, and for drops under the front bumper."), job: None },
    ),
    (
        "Blocked radiator or cooler",
        Check {
            check: Some("With the car off, look through the grille for leaves and dirt. Keep your fingers out, because the fan can start by itself."),
            job: Some("cooling-check"),
        },
    ),
    ("Cooling fan that doesn’t start", Check { check: Some("The engine gets too hot in slow traffic, but not on the highway."), job: None }),
    (
        "Loose or corroded connector at the fan",
        Check {
            check: Some(
                "Turn the car off, take the key with you and let it cool down, because the fan can start by itself. Unplug the connector, look for crust and melting, and push it back in until it clicks.",
            ),
            job: None,
        },
    ),
    (
        "The fan motor itself",
        Check {
            check: Some(
                "Outdoors on a warm day, in Park with the parking brake set, start the car and put the A/C on full. If the fan behind the radiator starts within minutes, its motor works. Watch it from a distance.",
            ),
            job: None,
        },
    ),
    ("Sticking thermostat", Check { check: Some("The temperature climbs too fast after a start, or it never gets to where it usually is."), job: None }),
    (
        "Thermostat stuck open",
        Check {
            check: Some(
                "After 20 minutes of driving, the temperature gauge is still low, or a check-up with the engine on shows coolant below about 170°F (75°C). In a hybrid, that can be normal.",
            ),
            job: None,
        },
    ),
    (
        "Loose or corroded connector on the thermostat",
        Check {
            check: Some(
                "Turn the car off and let it cool down. If you can reach the connector from above, unplug it, look for crust, bent pins and water, and push it back in until it clicks.",
            ),
            job: None,
        },
    ),
    (
        "Damaged wire to the thermostat",
        Check {
            check: Some(
                "Turn the car off and let it cool down. Follow the wire as far as you can see it from above, and look for spots that are chafed, melted or chewed.",
            ),
            job: None,
        },
    ),
    (
        "The thermostat itself",
        Check { check: Some("Suspect it only when its connector and its wire are fine. A shop can measure it before you pay for a new one."), job: None },
    ),
    (
        "Worn water pump",
        Check { check: Some("Once the engine is cold, look for drops and dried crust near the belt. A worn pump often leaks there."), job: None },
    ),
    (
        "The temperature sensor itself",
        Check {
            check: Some(
                "Run a check-up before the first start of the day. The coolant should be about as cold as the intake air, and both about as cold as the air around the car.",
            ),
            job: None,
        },
    ),
    (
        "Loose or corroded connector at the pump",
        Check {
            check: Some(
                "Turn the car off and let it cool down. If you can reach the connector from above, unplug it, look for crust, bent pins and water, and push it back in until it clicks.",
            ),
            job: None,
        },
    ),
    (
        "The pump itself",
        Check { check: Some("Suspect it only when its connector and its wire are fine. A shop can measure it before you pay for a new one."), job: None },
    ),
    (
        "Low or old engine oil. Check the level",
        Check {
            check: Some(
                "Switch the car off on level ground and wait five minutes. Wipe the dipstick, push it all the way in and pull it out again. Without one, look in the display. Then look up when the oil was last changed.",
            ),
            job: Some("oil-top-up"),
        },
    ),
    (
        "Loose or corroded connector on the oil level sensor",
        Check {
            check: Some(
                "Turn the car off and let it cool down. If you can reach the connector from above, unplug it, look for crust, bent pins and water, and push it back in until it clicks.",
            ),
            job: None,
        },
    ),
    (
        "Loose or corroded connector on the oil pump valve",
        Check {
            check: Some(
                "Turn the car off and let it cool down. If you can reach the connector from above, unplug it, look for crust, bent pins and water, and push it back in until it clicks.",
            ),
            job: None,
        },
    ),
    (
        "Sticking oil pump valve",
        Check { check: Some("Old oil makes it stick. Look up when the oil was last changed, and which kind the engine needs."), job: Some("oil") },
    ),
    (
        "The oil pressure sensor itself",
        Check {
            check: Some(
                "A shop can tell by measuring the oil pressure with a gauge. If the oil light is on, leave the engine off until then, because the light may be right.",
            ),
            job: None,
        },
    ),
    ("Worn oil pump or clogged oil passages", Check { check: None, job: None }),
    // Sensors and wires in general
    (
        "Loose or corroded connector on the sensor",
        Check {
            check: Some(
                "Turn the car off and let it cool down. If you can reach the connector from above, unplug it, look for crust, bent pins and water, and push it back in until it clicks.",
            ),
            job: None,
        },
    ),
    (
        "Damaged wire to the sensor",
        Check {
            check: Some(
                "Turn the car off and let it cool down. Follow the wire as far as you can see it from above, and look for spots that are chafed, melted or chewed.",
            ),
            job: None,
        },
    ),
    (
        "The sensor itself",
        Check { check: Some("Suspect it only when its connector and its wire are fine. A shop can measure it before you pay for a new one."), job: None },
    ),
    (
        "Loose or corroded connector on a sensor",
        Check {
            check: Some(
                "Turn the car off and let it cool down. Look for crust and water at connectors under the hood, and push them in until they click. Never touch orange cables or yellow connectors.",
            ),
            job: None,
        },
    ),
    (
        "Loose or corroded connector",
        Check {
            check: Some(
                "Turn the car off and let it cool down. Look for crust and water at connectors under the hood, and push them in until they click. Never touch orange cables or yellow connectors.",
            ),
            job: None,
        },
    ),
    (
        "Chafed wire",
        Check {
            check: Some("Turn the car off and let it cool down. Look along the wires you can see, above all where they rub on metal or pass hot parts."),
            job: None,
        },
    ),
    ("Short circuit inside one of the sensors", Check { check: None, job: None }),
    (
        "Blown fuse or bad relay",
        Check {
            check: Some(
                "With the car off, look up the fuse in the owner’s manual. A blown one has a broken strip inside. A new one needs the same number, never a higher one. A relay takes a shop to test.",
            ),
            job: None,
        },
    ),
    (
        "Blown fuse of the computer that went quiet",
        Check {
            check: Some(
                "Turn the car off first. The owner’s manual shows which fuse it is, and a blown one has a broken strip inside. A new one needs the same number, never a higher one.",
            ),
            job: None,
        },
    ),
    // Ignition and engine
    (
        "Loose or corroded connector on an ignition coil",
        Check {
            check: Some("Turn the car off and let it cool down. Press each connector on the coils in until it clicks, and look for crust and bent pins."),
            job: None,
        },
    ),
    (
        "The ignition coil itself",
        Check {
            check: Some(
                "If the code names one cylinder and each has its own coil, swap that coil with the one next to it while the car is off and cold. If the next check-up also names the other cylinder, it is the coil.",
            ),
            job: None,
        },
    ),
    (
        "Damaged wire to the coil",
        Check {
            check: Some(
                "Turn the car off and let it cool down. Follow the wire as far as you can see it from above, and look for spots that are chafed, melted or chewed.",
            ),
            job: None,
        },
    ),
    (
        "Worn spark plugs",
        Check {
            check: Some("Look up when they were last changed. Most last 60,000 to 100,000 miles (100,000 to 160,000 km), in turbo engines often less."),
            job: Some("spark-plugs"),
        },
    ),
    (
        "Worn or wrong spark plugs",
        Check {
            check: Some("Look up when they were last changed, and if the new ones were the kind that the owner’s manual names."),
            job: Some("spark-plugs"),
        },
    ),
    (
        "Loose or corroded connector on a glow plug",
        Check {
            check: Some(
                "Turn the car off and let it cool down. If you can reach the connector from above, unplug it, look for crust, bent pins and water, and push it back in until it clicks.",
            ),
            job: None,
        },
    ),
    (
        "The glow plug itself",
        Check { check: Some("Suspect it only when its connector and its wire are fine. A shop can measure it before you pay for a new one."), job: None },
    ),
    (
        "Gas with a lower octane number than the car needs",
        Check { check: Some("Compare what you last filled up with to the number inside the fuel door or in the owner’s manual."), job: None },
    ),
    ("Soot built up in the cylinders", Check { check: None, job: None }),
    ("Worn cylinder that loses pressure", Check { check: None, job: None }),
    (
        "Sticking or dirty oil valve of the valve timing",
        Check { check: Some("Old oil makes it stick. Look up when the oil was last changed, and which kind the engine needs."), job: Some("oil") },
    ),
    (
        "Loose or corroded connector on the oil valve",
        Check {
            check: Some(
                "Turn the car off and let it cool down. If you can reach the connector from above, unplug it, look for crust, bent pins and water, and push it back in until it clicks.",
            ),
            job: None,
        },
    ),
    (
        "Sticking oil valve of the cylinder shut-off",
        Check { check: Some("Old oil makes it stick. Look up when the oil was last changed, and which kind the engine needs."), job: Some("oil") },
    ),
    (
        "Stretched timing chain or worn belt",
        Check {
            check: Some(
                "A stretched chain often rattles for a few seconds after a cold start, but it can stretch without a sound. A belt gives no warning at all, so look up if it is due.",
            ),
            job: None,
        },
    ),
    (
        "The camshaft sensor itself",
        Check { check: Some("Suspect it only when its connector and its wire are fine. A shop can measure it before you pay for a new one."), job: None },
    ),
    (
        "Loose or cracked breather hose",
        Check { check: Some("With the car off and cold, look for cracks in the thin hose between the top of the engine and the air pipe."), job: None },
    ),
    (
        "Sticking ventilation valve",
        Check {
            check: Some(
                "In many older cars, it sits in the cover on top of the engine and pulls out by hand. With the car off and cold, shake it. One that doesn’t rattle is clogged. Then push it back in.",
            ),
            job: None,
        },
    ),
    // Air
    (
        "Loose or cracked hose between air filter and engine",
        Check { check: Some("With the car off, look for cracks in the big black hose and for loose clamps at its ends."), job: None },
    ),
    (
        "Loose or cracked vacuum hose",
        Check {
            check: Some(
                "Outdoors, in Park with the parking brake set, listen for a hiss while the engine idles. Keep hands, hair and sleeves away from everything that turns. In a hybrid, leave this to a shop, because the engine starts and stops by itself.",
            ),
            job: None,
        },
    ),
    (
        "Vacuum hose that slipped off, or a leaking gasket",
        Check {
            check: Some(
                "Outdoors, in Park with the parking brake set, listen for a hiss while the engine idles. Keep hands, hair and sleeves away from everything that turns. In a hybrid, leave this to a shop, because the engine starts and stops by itself.",
            ),
            job: None,
        },
    ),
    (
        "Air filter box that isn’t closed properly",
        Check { check: Some("With the car off, press the lid down all the way around and close every clip."), job: None },
    ),
    (
        "Clogged or badly seated air filter",
        Check {
            check: Some(
                "With the car off, open the filter box. The filter should lie flat in its frame, without dirt or leaves in its folds. Close every clip afterwards.",
            ),
            job: Some("air-filter"),
        },
    ),
    (
        "Clogged air filter",
        Check {
            check: Some(
                "With the car off, open the filter box. The filter should lie flat in its frame, without dirt or leaves in its folds. Close every clip afterwards.",
            ),
            job: Some("air-filter"),
        },
    ),
    (
        "Dirt on the air flow sensor",
        Check {
            check: Some(
                "Oiled air filters often leave it there. Clean it with the car off, and only with a spray for this sensor, because it breaks when you touch it. Let it dry before you start the car.",
            ),
            job: None,
        },
    ),
    (
        "Connector left off after an air filter change",
        Check { check: Some("With the car off, look for a loose plug near the filter box, and push it in until it clicks."), job: None },
    ),
    (
        "Dirt in the throttle",
        Check {
            check: Some(
                "With the car off, take the air hose off and look in with a flashlight, but keep your fingers out. A thick black edge around the flap is worth cleaning. Then put the hose back on.",
            ),
            job: Some("throttle-cleaning"),
        },
    ),
    (
        "Loose or corroded connector at the throttle",
        Check {
            check: Some(
                "With the car off and cold, press the connector in until it clicks, and look for crust and water. Don’t unplug it, because some cars then have to learn the throttle again.",
            ),
            job: None,
        },
    ),
    (
        "Damaged wire to the throttle",
        Check {
            check: Some(
                "Turn the car off and let it cool down. Follow the wire as far as you can see it from above, and look for spots that are chafed, melted or chewed.",
            ),
            job: None,
        },
    ),
    (
        "The throttle motor itself",
        Check { check: Some("Suspect it only when its connector and its wire are fine. A shop can measure it before you pay for a new one."), job: None },
    ),
    (
        "The throttle sensor itself",
        Check { check: Some("Suspect it only when its connector and its wire are fine. A shop can measure it before you pay for a new one."), job: None },
    ),
    (
        "Loose or corroded connector at the pedal",
        Check { check: Some("With the car off, look above the gas pedal with a flashlight. The connector should be dry and sit tight."), job: None },
    ),
    (
        "Damaged wire to the pedal",
        Check { check: Some("With the car off, look above the gas pedal with a flashlight for a wire that is pinched or chafed."), job: None },
    ),
    (
        "The pedal sensor itself",
        Check { check: Some("Suspect it only when its connector and its wire are fine. A shop can measure it before you pay for a new one."), job: None },
    ),
    (
        "Sticking idle valve, on older cars",
        Check { check: Some("Only cars with a cable from the gas pedal to the throttle have one. A shop can clean it."), job: None },
    ),
    (
        "Loose or corroded connector on the flap motor",
        Check {
            check: Some(
                "Turn the car off and let it cool down. If you can reach the connector from above, unplug it, look for crust, bent pins and water, and push it back in until it clicks.",
            ),
            job: None,
        },
    ),
    ("Flaps stuck with soot", Check { check: None, job: None }),
    (
        "Loose or cracked hose between turbo and engine",
        Check {
            check: Some("It hisses or whistles when you press the gas hard. With the car off and cold, look for cracks, oily spots and loose clamps."),
            job: None,
        },
    ),
    ("Sticking valve at the turbo", Check { check: None, job: None }),
    ("The turbo itself", Check { check: Some("It whines like a siren, or blue smoke comes from the tailpipe."), job: None }),
    // Fuel
    ("Almost empty tank. The gauge can be wrong", Check { check: Some("Put in at least two gallons (8 liters), and see if it still happens."), job: None }),
    ("Water or dirt in the fuel", Check { check: Some("It began soon after you filled up."), job: None }),
    ("Old or watery fuel", Check { check: Some("The car stood for months, or it began soon after you filled up."), job: None }),
    (
        "Weak fuel pump or clogged fuel filter",
        Check { check: Some("The car has less power uphill and at high speed, when the engine needs the most fuel."), job: Some("fuel-filter") },
    ),
    (
        "The fuel pump itself",
        Check {
            check: Some(
                "Turn the ignition on without starting. Many cars hum for two seconds near the back seat, and silence can mean that the pump doesn’t run.",
            ),
            job: None,
        },
    ),
    (
        "Loose or corroded connector on an injector",
        Check {
            check: Some(
                "Turn the car off and let it cool down. Press each connector on the injectors in until it clicks. Don’t loosen anything else there, because the fuel is under pressure.",
            ),
            job: None,
        },
    ),
    (
        "Damaged wire to the injector",
        Check {
            check: Some(
                "Turn the car off and let it cool down. Follow the wire as far as you can see it from above, and look for spots that are chafed, melted or chewed.",
            ),
            job: None,
        },
    ),
    (
        "The injector itself",
        Check { check: Some("Suspect it only when its connector and its wire are fine. A shop can measure it before you pay for a new one."), job: None },
    ),
    ("Clogged fuel injector", Check { check: None, job: None }),
    (
        "Leaking fuel injector",
        Check {
            check: Some(
                "If it smells of gas under the hood or something drips there, don’t start the car. A leak inside the engine shows as black smoke or a strong smell of gas from the tailpipe.",
            ),
            job: None,
        },
    ),
    ("Fuel pressure that is too high", Check { check: None, job: None }),
    (
        "The fuel pressure sensor itself",
        Check {
            check: Some("A shop can measure it before you pay for a new one. Don’t loosen anything there, because the fuel is under pressure."),
            job: None,
        },
    ),
    (
        "Loose or cracked fuel line",
        Check { check: Some("If you smell gas or see a wet spot under the car, don’t start it. Have it towed, and keep flames and sparks away."), job: None },
    ),
    ("Loose or corroded connector at the tank", Check { check: None, job: None }),
    (
        "Loose or corroded connector at the fuel line",
        Check {
            check: Some(
                "With the car off and cold, press the connector in until it clicks, if you can reach it from above. Don’t loosen anything else there, because the fuel is under pressure.",
            ),
            job: None,
        },
    ),
    ("Sticking or worn float in the tank", Check { check: Some("The gauge jumps, or it stays in one place no matter how much you fill in."), job: None }),
    // Fuel vapor
    (
        "Loose or cracked fuel cap",
        Check { check: Some("Turn it until it clicks, and look for cracks in its rubber ring. Some newer cars only have a flap."), job: None },
    ),
    (
        "Loose or cracked vapor hose",
        Check {
            check: Some(
                "With the car off, look at the thin hoses around the purge valve under the hood. For the ones under the car, shops use smoke to find the leak.",
            ),
            job: None,
        },
    ),
    ("Pinched or blocked vapor hose", Check { check: None, job: None }),
    (
        "Sticking purge valve",
        Check {
            check: Some(
                "If it stays open, the car is often hard to start right after you filled up. If it stays closed or only leaks a little, you notice nothing, and only a shop can test it.",
            ),
            job: None,
        },
    ),
    (
        "Loose hose or connector at the purge valve",
        Check { check: Some("With the car off, push the hose and the connector on until they sit tight."), job: None },
    ),
    (
        "Loose or corroded connector on the purge valve",
        Check {
            check: Some(
                "Turn the car off and let it cool down. If you can reach the connector from above, unplug it, look for crust, bent pins and water, and push it back in until it clicks.",
            ),
            job: None,
        },
    ),
    (
        "Damaged wire to the purge valve",
        Check {
            check: Some(
                "Turn the car off and let it cool down. Follow the wire as far as you can see it from above, and look for spots that are chafed, melted or chewed.",
            ),
            job: None,
        },
    ),
    (
        "The purge valve itself",
        Check { check: Some("Suspect it only when its connector and its wire are fine. A shop can measure it before you pay for a new one."), job: None },
    ),
    (
        "Sticking vent valve",
        Check {
            check: Some(
                "If it stays closed, the gas pump keeps shutting off, though the tank isn’t full. If it stays open, you notice nothing, and only a shop can test it.",
            ),
            job: None,
        },
    ),
    ("Loose or corroded connector on the vent valve", Check { check: None, job: None }),
    (
        "Dust or spider webs in the vent",
        Check { check: Some("It is likely after dusty roads, or if the car stood for months. A shop can blow the vent clear."), job: None },
    ),
    // Exhaust
    (
        "Leak in the exhaust near the sensors",
        Check {
            check: Some(
                "Start the cold engine outdoors and listen for ticking or puffing. Once the exhaust is cold again, look for black soot at its joints. Never crawl under a car that only a jack holds.",
            ),
            job: None,
        },
    ),
    (
        "Leak in the exhaust ahead of the sensor",
        Check {
            check: Some(
                "Start the cold engine outdoors and listen for ticking or puffing. Once the exhaust is cold again, look for black soot at its joints. Never crawl under a car that only a jack holds.",
            ),
            job: None,
        },
    ),
    (
        "Damaged wire or connector near the hot exhaust",
        Check {
            check: Some(
                "Once the exhaust is cold, follow the wire from the sensor as far as you can see it, and look for melted or chafed spots. Never crawl under a car that only a jack holds.",
            ),
            job: None,
        },
    ),
    (
        "Blown fuse of the sensor heater",
        Check {
            check: Some(
                "Turn the car off first. The owner’s manual shows which fuse it is, and a blown one has a broken strip inside. A new one needs the same number, never a higher one.",
            ),
            job: None,
        },
    ),
    (
        "The oxygen sensor itself",
        Check { check: Some("Suspect it only when its connector and its wire are fine. A shop can measure it before you pay for a new one."), job: None },
    ),
    (
        "The front oxygen sensor itself",
        Check { check: Some("Suspect it only when its connector and its wire are fine. A shop can measure it before you pay for a new one."), job: None },
    ),
    (
        "The rear oxygen sensor itself",
        Check { check: Some("Suspect it only when its connector and its wire are fine. A shop can measure it before you pay for a new one."), job: None },
    ),
    (
        "Misfires or burned oil that wear the converter",
        Check {
            check: Some("The engine shakes, or blue smoke comes from the tailpipe. That has to be fixed first, or a new converter wears out too."),
            job: None,
        },
    ),
    (
        "Worn catalytic converter",
        Check { check: Some("Suspect it last, because it costs the most. A shop can test it before you pay for a new one."), job: None },
    ),
    (
        "Loose or corroded connector on the valve",
        Check {
            check: Some(
                "Turn the car off and let it cool down. If you can reach the connector from above, unplug it, look for crust, bent pins and water, and push it back in until it clicks.",
            ),
            job: None,
        },
    ),
    ("Soot in the valve or its pipe", Check { check: None, job: None }),
    (
        "Loose or cracked hose at the pump",
        Check { check: Some("With the car off and cold, look for cracks along the hose, and see if it sits tight on the pump."), job: None },
    ),
    (
        "Sticking valve or worn pump",
        Check {
            check: Some(
                "Listen outdoors right after a cold start. Many of these pumps hum like a vacuum cleaner for up to two minutes. Silence or a howl points to the pump. The valve can stick either way.",
            ),
            job: None,
        },
    ),
    (
        "Soot filter that needs a longer drive, on diesels",
        Check {
            check: Some(
                "A drive of 20 to 30 minutes on the highway often cleans it. The owner’s manual has the exact steps. Don’t park on dry grass afterwards, because the exhaust is very hot.",
            ),
            job: None,
        },
    ),
    (
        "Low or old exhaust fluid, on diesels",
        Check { check: Some("The display shows how much is left. It goes into its own tank, often with a blue cap, and never into the fuel."), job: None },
    ),
    // Electricity
    (
        "Loose or corroded battery terminals",
        Check {
            check: Some(
                "With the car off, look first. If the battery is swollen, wet or smells like rotten eggs, don’t touch it. If not, look for crust and see if a cable clamp moves by hand.",
            ),
            job: Some("battery-check"),
        },
    ),
    (
        "Weak battery or loose terminals",
        Check {
            check: Some(
                "With the car off, see if a cable clamp moves by hand. Most batteries last three to five years, but a younger one can be weak too. Many parts stores test it for free.",
            ),
            job: Some("battery-check"),
        },
    ),
    (
        "Old or empty battery",
        Check {
            check: Some(
                "Its date is on a sticker or stamped into the case. Most last three to five years, but a younger one can be weak or empty too. Many parts stores test it for free.",
            ),
            job: Some("battery-check"),
        },
    ),
    (
        "Light left on, or the car stood for weeks",
        Check {
            check: Some(
                "Charge the battery fully, which some parts stores do for free, because an hour of driving is often not enough. If a check-up the next morning shows a good battery, that was it.",
            ),
            job: None,
        },
    ),
    (
        "Adapter or other device left in the diagnostic socket",
        Check {
            check: Some("Charge the battery, then leave the socket empty for a few nights. If the next check-up shows a good battery, that was it."),
            job: None,
        },
    ),
    (
        "Device left in the diagnostic socket",
        Check {
            check: Some(
                "Unplug everything, also this app’s adapter. Drive for a few days, but not with a brake or steering light on. If the trouble stays away, that was it. The old code can stay for weeks.",
            ),
            job: None,
        },
    ),
    (
        "Battery charger or jump start shortly before",
        Check { check: Some("It was charged or jump-started around the day the code was first seen."), job: None },
    ),
    (
        "Loose or rusty ground cable",
        Check {
            check: Some("With the car off, follow the black cable from the battery. Where it is bolted to the car, it should be tight and free of rust."),
            job: None,
        },
    ),
    (
        "Loose or worn drive belt",
        Check {
            check: Some(
                "With the car off, see if the belt is still in place, and look for cracks, frayed edges and shiny sides. Newer belts wear without cracks. After 60,000 miles (100,000 km), have it measured.",
            ),
            job: Some("drive-belt"),
        },
    ),
    (
        "The alternator itself",
        Check {
            check: Some(
                "A check-up with the engine on shows whether the battery gets charged. If not, although the belt and the cables are fine, suspect the alternator. Have the car towed, because it can quit on the way.",
            ),
            job: None,
        },
    ),
    ("Voltage regulator of the alternator", Check { check: Some("Light bulbs burn out often, or the lights get brighter when you press the gas."), job: None }),
    (
        "The converter that charges the 12-volt battery",
        Check {
            check: Some(
                "It takes a shop trained for hybrids to tell. Never open the high-voltage battery or touch orange cables, because their voltage can kill.",
            ),
            job: None,
        },
    ),
    ("The starter itself", Check { check: Some("You hear one loud click, and the lights stay bright."), job: None }),
    ("Moisture in the connector of the computer", Check { check: None, job: None }),
    (
        "Damaged wire to the computer",
        Check {
            check: Some(
                "Turn the car off and let it cool down. Follow the wire as far as you can see it from above, and look for spots that are chafed, melted or chewed.",
            ),
            job: None,
        },
    ),
    ("Software that needs an update", Check { check: Some("Ask a dealer if there is an update for your car."), job: Some("software") }),
    ("The warning light itself", Check { check: Some("Turn the ignition on without starting. All warning lights should come on for a moment."), job: None }),
    // Transmission
    (
        "Low or old transmission fluid",
        Check {
            check: Some(
                "Look for red or brown drops under the front of the car, or farther back in most pickups. Without a leak it is hardly low, but it can be old, so look up when it was last changed.",
            ),
            job: Some("transmission-fluid"),
        },
    ),
    (
        "Loose or corroded connector at the transmission",
        Check {
            check: Some(
                "With the car off and cold, push the connector in until it clicks and look for crust, but only from above. Stay away from orange cables, because their voltage can kill.",
            ),
            job: None,
        },
    ),
    ("Sticking shift valve", Check { check: None, job: None }),
    ("Sticking clutch valve", Check { check: None, job: None }),
    ("Worn clutches inside", Check { check: Some("The engine revs up, but the car hardly gets faster."), job: None }),
    ("The fluid sensor itself", Check { check: None, job: None }),
    (
        "Selector cable or sensor out of place",
        Check {
            check: Some(
                "The car starts only in Neutral, or the display shows another gear than the one you chose. Park may not hold then, so set the parking brake every time before you get out.",
            ),
            job: None,
        },
    ),
    // Hybrid
    (
        "Blocked air vent of the battery, often by the back seat",
        Check { check: Some("Some hybrids have a small grille near the back seat. Vacuum it, and keep bags and coats away from it."), job: None },
    ),
    (
        "Corroded connections inside the battery",
        Check {
            check: Some(
                "It takes a shop trained for hybrids to tell. Never open the high-voltage battery or touch orange cables, because their voltage can kill.",
            ),
            job: None,
        },
    ),
    ("Worn battery modules", Check { check: Some("A shop trained for hybrids can measure each of them."), job: None }),
    (
        "Low coolant in the tank of the inverter",
        Check {
            check: Some("Many hybrids have a second coolant tank under the hood. Look at its level only when the car is off and cold."),
            job: Some("hybrid-coolant"),
        },
    ),
    ("Worn coolant pump of the inverter", Check { check: Some("It takes a shop trained for hybrids to tell."), job: None }),
    // Comfort and keys
    (
        "Switch at the pedal that is out of place",
        Check {
            check: Some(
                "Ask somebody to watch the brake lights. They should come on when you touch the pedal and go off when you let go. If they stay dark, don’t drive. If they work, the switch can still be bad.",
            ),
            job: None,
        },
    ),
    (
        "Loose or cracked hose to the brake booster",
        Check {
            check: Some(
                "You hear a hiss when you brake, or the pedal feels hard. Don’t drive with a hard pedal, because the car then needs much more room to stop.",
            ),
            job: None,
        },
    ),
    ("Too little refrigerant", Check { check: Some("The air is a little cool, but no longer cold."), job: Some("air-conditioning") }),
    (
        "Loose or corroded connector on the pressure sensor",
        Check {
            check: Some(
                "With the car off and cold, press the connector in until it clicks, and look for crust. Never unscrew the sensor, because refrigerant that sprays out can freeze your skin and eyes.",
            ),
            job: None,
        },
    ),
    (
        "Damaged sensor or connector, often behind the front bumper",
        Check { check: Some("The display shows a wrong outside temperature. With the car off, look behind the bumper for a loose or torn wire."), job: None },
    ),
    (
        "Key with a weak battery or a damaged chip. Try the spare",
        Check { check: Some("If the car takes your second key, it is the first one."), job: Some("key-battery") },
    ),
];
bridge! {"CHECKS"=>|g|say(CHECKS.iter().copied().collect::<indexmap::IndexMap<_,_>>()),}
