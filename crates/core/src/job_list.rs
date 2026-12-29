use crate::{
    looks::{Body, Drive},
    models::Interval,
};
use std::borrow::Cow;
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum JobGroup {
    Checks,
    Fluids,
    Filters,
    Engine,
    Wheels,
    Brakes,
    Electrical,
    Body,
    Papers,
}
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "kebab-case")]
/// Who can do it, from anyone to someone with a few tools, someone with experience or a shop.
pub enum Effort {
    Easy,
    Some,
    Hard,
    Shop,
}
#[serde_with::skip_serializing_none]
#[derive(Clone, Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Step {
    pub text: Cow<'static, str>,
    /// Lights up in the car while the owner is on this step.
    pub place: Option<&'static str>,
}
#[serde_with::skip_serializing_none]
#[derive(Clone, Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Job {
    pub id: &'static str,
    pub group: JobGroup,
    /// What there is to do: 'Change the oil and filter'.
    pub name: &'static str,
    /// How it reads once it is done: 'Oil and filter changed'.
    pub done: &'static str,
    /// For a list or a label in the picture: 'Oil change'.
    pub short: &'static str,
    /// What else owners, shops and receipts call it. Only for the search.
    pub words: &'static [&'static str],
    /// Why it matters, in one or two sentences.
    pub why: &'static str,
    pub effort: Effort,
    /// Parts and tools. Empty if a shop does it.
    pub needs: &'static [&'static str],
    /// Empty if it isn't a job for home.
    pub steps: Cow<'static, [Step]>,
    /// What could hurt the owner or the car. If a shop does it, also what to ask for there.
    pub careful: Cow<'static, [Cow<'static, str>]>,
    /// How to notice that it is time, whatever the plan says.
    pub signs: Cow<'static, [&'static str]>,
    /// Where it is. Empty for paperwork and for what the drawn car doesn't show.
    pub places: Cow<'static, [&'static str]>,
    /// A rule of thumb for cars without a schedule in src/core/models. Every car like that gets
    /// it in its plan, so it is missing if makers differ too much or only some cars have the part.
    pub every: Option<Interval>,
    /// Only these cars have it.
    pub drives: Option<&'static [Drive]>,
    pub bodies: Option<&'static [Body]>,
}
// What several jobs warn about. One wording each, so that owners know it when they see it again.
/// The content of jobs.ts, group by group. Distances are in kilometers, but round in miles.
pub static JOBS: &[Job] = &[
    // Checks
    Job {
        id: "look-over",
        group: JobGroup::Checks,
        name: "Look the car over",
        done: "Car looked over",
        short: "Monthly look-over",
        words: &["walk-around", "multi-point inspection", "mpi", "courtesy check", "fluid levels", "fluids topped off"],
        why: "Most trouble shows early to anyone who looks: a soft tire, a dead bulb or a drip under the car.",
        effort: Effort::Easy,
        needs: &["A tire gauge", "A rag or paper towels", "Washer fluid"],
        steps: Cow::Borrowed(&[
            Step {
                text: Cow::Borrowed(
                    "Start on level ground, before the first drive of the day. Check the pressure of all four tires and the spare, and add air if it is lower than the label in the driver’s door frame says.",
                ),
                place: Some("tires"),
            },
            Step {
                text: Cow::Borrowed(
                    "Look at the tires for nails, cuts, bulges and uneven wear. Don’t drive on one with a bulge or a deep cut, because it can burst.",
                ),
                place: Some("tires"),
            },
            Step {
                text: Cow::Borrowed(
                    "With the car switched off, pull out the dipstick, wipe it, push it all the way in and pull it out again. The oil has to be between the two marks. Some cars show the level on their screen instead.",
                ),
                place: Some("oil"),
            },
            Step {
                text: Cow::Borrowed(
                    "Look at the side of the coolant tank while the engine is cold. The level has to be between the two marks, or at the line if there is only one.",
                ),
                place: Some("coolant-tank"),
            },
            Step { text: Cow::Borrowed("Fill up the washer fluid. Its cap shows a windshield."), place: Some("washer-fluid") },
            Step {
                text: Cow::Borrowed("Turn on the headlights and the hazard lights, and walk around the car to see that every light works."),
                place: Some("headlights"),
            },
            Step {
                text: Cow::Borrowed("Press the brake pedal and look for the red light on a wall behind the car, or ask somebody to look."),
                place: Some("taillights"),
            },
            Step {
                text: Cow::Borrowed(
                    "Look at the ground under the car. Clear water from the air conditioning is normal, other spots are leaks for a shop. If it smells of gas or the brake pedal is soft, don’t start the car and have it towed.",
                ),
                place: Some("engine"),
            },
        ]),
        careful: Cow::Borrowed(&[Cow::Borrowed("Open the coolant cap only when the engine is cold. Hot coolant is under pressure, sprays out and burns.")]),
        signs: Cow::Borrowed(&["A long trip is coming up", "A warning light comes on", "There is a stain where the car was parked"]),
        places: Cow::Borrowed(&["tires", "oil", "coolant-tank", "washer-fluid", "headlights", "taillights"]),
        every: Some(Interval { km: None, months: Some(1.0) }),
        drives: None,
        bodies: None,
    },
    Job {
        id: "brake-check",
        group: JobGroup::Checks,
        name: "Check the brakes",
        done: "Brakes checked",
        short: "Brake check",
        words: &["brake inspection", "pads", "rotors", "pad thickness", "linings"],
        why: "Brake pads wear down a little with every stop. Seen in time, a new set of pads is all it takes.",
        effort: Effort::Easy,
        needs: &["A flashlight"],
        steps: Cow::Borrowed(&[
            Step {
                text: Cow::Borrowed(
                    "Shine a flashlight through the wheel at the front brakes. The pad is the layer between a metal plate and the shiny disc, which shops call the rotor. With less than 1/8 inch (3 mm) left, it is worn out.",
                ),
                place: Some("front-brakes"),
            },
            Step { text: Cow::Borrowed("Look at the disc too. It should be smooth. Cracks or deep grooves need a shop."), place: Some("front-brakes") },
            Step {
                text: Cow::Borrowed("Do the same at the rear. Some cars have closed drums there, and only a shop can look inside."),
                place: Some("rear-brakes"),
            },
            Step {
                text: Cow::Borrowed(
                    "The pad on the far side of the disc is hard to see and can be thinner. Have it measured when the wheels are off, for example for a tire rotation.",
                ),
                place: Some("rear-brakes"),
            },
            Step {
                text: Cow::Borrowed(
                    "Find the brake fluid tank under the hood. Its level sinks a little as the pads wear. If it is below the lower mark, don’t drive. Have a shop find out why before anybody adds fluid.",
                ),
                place: Some("brake-fluid"),
            },
            Step {
                text: Cow::Borrowed(
                    "Stop on a hill with nobody around. Keep your foot on the brake, shift to neutral and set the parking brake. Ease off the pedal, but be ready to press it again. The parking brake alone should hold the car. Then brake and shift back to Park.",
                ),
                place: Some("rear-brakes"),
            },
            Step {
                text: Cow::Borrowed("On an empty road, brake gently from about 30 mph (50 km/h). The car should stop straight and quietly, without shaking."),
                place: Some("front-brakes"),
            },
        ]),
        careful: Cow::Borrowed(&[
            Cow::Borrowed(
                "Don’t drive if the pedal feels soft or sinks, if the brakes grind at every stop or if the brake warning light stays on. The brakes can fail, so have the car towed.",
            ),
            Cow::Borrowed("Brakes get very hot. Let them cool down before you touch anything."),
        ]),
        signs: Cow::Borrowed(&[
            "It squeals or grinds when you brake",
            "The brake warning light is on",
            "The pedal feels soft or sits lower than it used to",
            "The car pulls to one side or shakes when you brake",
        ]),
        places: Cow::Borrowed(&["front-brakes", "rear-brakes", "brake-fluid"]),
        every: Some(Interval { km: Some(16093.0), months: Some(12.0) }),
        drives: None,
        bodies: None,
    },
    Job {
        id: "chassis-check",
        group: JobGroup::Checks,
        name: "Check the suspension and steering",
        done: "Suspension and steering checked",
        short: "Suspension check",
        words: &["shocks", "struts", "ball joints", "tie rods", "cv boots", "control arms", "bushings", "sway bar", "wheel bearings", "front end"],
        why: "Worn shocks and joints make the car harder to control and wear out the tires.",
        effort: Effort::Easy,
        needs: &["A flashlight"],
        steps: Cow::Borrowed(&[
            Step {
                text: Cow::Borrowed(
                    "Turn the steering wheel all the way to one side, switch the car off and shine a flashlight behind the front wheels. The rubber boots there should be whole and dry. Splashes of grease around them come from a torn one.",
                ),
                place: Some("front-suspension"),
            },
            Step {
                text: Cow::Borrowed(
                    "Look at the shock absorbers behind the wheels. Dust and a thin film of oil are fine, but one that is wet or drips is worn out. What you can’t see from the side is for a shop with a lift.",
                ),
                place: Some("front-suspension"),
            },
            Step {
                text: Cow::Borrowed(
                    "Push down hard on each corner of the car and let go. It should come back up and stop. If it keeps bouncing, the shock absorber there is worn.",
                ),
                place: Some("rear-suspension"),
            },
            Step {
                text: Cow::Borrowed(
                    "Look at the tread of each tire. Wear on one edge or in waves comes from worn parts or from wheels that don’t point straight.",
                ),
                place: Some("tires"),
            },
            Step {
                text: Cow::Borrowed(
                    "Drive straight ahead on a flat, empty road. The car should keep its line, and it should react as soon as you turn the steering wheel.",
                ),
                place: Some("steering"),
            },
            Step {
                text: Cow::Borrowed(
                    "Take loose things out of the trunk and drive slowly over a bump with the windows open. A clunk often comes from a worn joint or a worn rubber mount.",
                ),
                place: Some("front-suspension"),
            },
        ]),
        careful: Cow::Borrowed(&[
            Cow::Borrowed(
                "If the steering feels loose or a wheel stands crooked, leave the car parked and have it towed. When a worn joint breaks, nobody can steer the car.",
            ),
            Cow::Borrowed("Never get under a car that only a jack holds up."),
        ]),
        signs: Cow::Borrowed(&["It clunks over bumps", "It sways, dips or keeps bouncing", "A tire wears on one edge", "The steering feels loose or shakes"]),
        places: Cow::Borrowed(&["front-suspension", "rear-suspension", "steering", "drive-shafts"]),
        every: Some(Interval { km: Some(24140.0), months: Some(12.0) }),
        drives: None,
        bodies: None,
    },
    Job {
        id: "cooling-check",
        group: JobGroup::Checks,
        name: "Check the cooling system",
        done: "Cooling system checked",
        short: "Cooling check",
        words: &["radiator hoses", "clamps", "coolant leak", "pressure test", "coolant test"],
        why: "A burst or leaking hose lets the engine overheat, and that can ruin it.",
        effort: Effort::Easy,
        needs: &["A flashlight", "A rag"],
        steps: Cow::Borrowed(&[
            Step {
                text: Cow::Borrowed(
                    "Wait until the engine is cold, ideally overnight. Then look at the side of the coolant tank. The level has to be between the two marks, or at the line if there is only one. Some cars have a second tank.",
                ),
                place: Some("coolant-tank"),
            },
            Step {
                text: Cow::Borrowed(
                    "Squeeze the thick hoses between the engine and the radiator. They should give a little and spring back. Hard, spongy, swollen or cracked ones need to be replaced.",
                ),
                place: Some("coolant-hoses"),
            },
            Step {
                text: Cow::Borrowed("Look at the clamps at both ends of each hose. A white or colored crust is dried coolant, so it leaks there."),
                place: Some("coolant-hoses"),
            },
            Step {
                text: Cow::Borrowed(
                    "Look through the grille at the radiator. Rinse leaves and bugs off with a garden hose and little pressure, because its thin fins bend easily.",
                ),
                place: Some("radiator"),
            },
            Step {
                text: Cow::Borrowed(
                    "Look for wet spots on the ground below the radiator. Coolant is slippery, smells sweet and often has a bright color. If it drips steadily or leaves a puddle, have the car towed.",
                ),
                place: Some("radiator"),
            },
            Step {
                text: Cow::Borrowed(
                    "On the next drive, watch the temperature gauge if the car has one. It should climb to its usual spot within a few miles and stay there.",
                ),
                place: Some("thermostat"),
            },
        ]),
        careful: Cow::Borrowed(&[
            Cow::Borrowed("Open the coolant cap only when the engine is cold. Hot coolant is under pressure, sprays out and burns."),
            Cow::Borrowed("The radiator fan can start by itself, even with the car off. Keep hands, hair and sleeves away from it."),
            Cow::Borrowed("Coolant is poisonous and tastes sweet. Wipe up every drop, and keep it away from children and pets."),
        ]),
        signs: Cow::Borrowed(&[
            "The temperature gauge climbs higher than usual",
            "The heater blows cold although the engine is warm",
            "You have to top off the coolant again and again",
            "It smells sweet after a drive",
        ]),
        places: Cow::Borrowed(&["coolant-hoses", "coolant-tank", "radiator"]),
        every: Some(Interval { km: None, months: Some(12.0) }),
        drives: None,
        bodies: None,
    },
    Job {
        id: "exhaust-check",
        group: JobGroup::Checks,
        name: "Check the exhaust and fuel lines",
        done: "Exhaust and fuel lines checked",
        short: "Exhaust check",
        words: &["muffler", "tailpipe", "exhaust leak", "hangers", "heat shield", "fuel leak", "gas tank", "fuel lines"],
        why: "Exhaust that leaks can get into the car, and fuel that leaks can catch fire.",
        effort: Effort::Easy,
        needs: &["A flashlight"],
        steps: Cow::Borrowed(&[
            Step {
                text: Cow::Borrowed(
                    "Let the car stand for a few hours, so that the exhaust is cold. Shine a flashlight under the car from the back and the sides, and look for holes, black soot and loose parts.",
                ),
                place: Some("exhaust-pipe"),
            },
            Step {
                text: Cow::Borrowed(
                    "Push the end of the tailpipe from side to side. It should move a little in its rubber hangers without knocking against the car.",
                ),
                place: Some("exhaust-pipe"),
            },
            Step {
                text: Cow::Borrowed("Smell around the fuel tank and the fuel door. Except right after filling up, there should be no smell of gas."),
                place: Some("fuel-tank"),
            },
            Step { text: Cow::Borrowed("Look for wet spots under the tank and along the thin lines that run toward the engine."), place: Some("fuel-line") },
            Step {
                text: Cow::Borrowed(
                    "Start the cold engine outdoors and listen. A ticking that fades as the engine warms up often comes from a small leak in the exhaust.",
                ),
                place: Some("exhaust-manifold"),
            },
        ]),
        careful: Cow::Borrowed(&[
            Cow::Borrowed(
                "Exhaust contains carbon monoxide, which has no smell and kills. Run the engine only outdoors. If you get a headache or feel dizzy in the car, stop, get out into fresh air, call 911 and have the car towed.",
            ),
            Cow::Borrowed("If you smell gas or see it drip, leave the car switched off, keep flames away and have it towed."),
            Cow::Borrowed("Never get under a car that only a jack holds up."),
        ]),
        signs: Cow::Borrowed(&[
            "It sounds louder than it used to",
            "It smells of exhaust or gas inside",
            "You get a headache or feel dizzy while driving",
            "Something rattles or hangs down under the car",
        ]),
        places: Cow::Borrowed(&["exhaust-pipe", "fuel-tank", "fuel-line"]),
        every: Some(Interval { km: None, months: Some(12.0) }),
        drives: None,
        bodies: None,
    },
    Job {
        id: "belt-check",
        group: JobGroup::Checks,
        name: "Check the drive belt",
        done: "Drive belt checked",
        short: "Belt check",
        words: &["belt inspection", "belt noise", "belt tension", "squeal"],
        why: "One belt turns the alternator and often the water pump. If it breaks, the engine can overheat within minutes, so stop and turn it off.",
        effort: Effort::Easy,
        needs: &["A flashlight"],
        steps: Cow::Borrowed(&[
            Step { text: Cow::Borrowed("Switch the car off and take the key with you, so that nobody can start it."), place: Some("drive-belt") },
            Step {
                text: Cow::Borrowed("Find the belt at the front or the side of the engine and shine a flashlight on the side with the grooves."),
                place: Some("drive-belt"),
            },
            Step {
                text: Cow::Borrowed("Look for missing pieces, frayed edges and many cracks close together. Any of these means that it needs to be replaced."),
                place: Some("drive-belt"),
            },
            Step {
                text: Cow::Borrowed("Look for oil or coolant on the belt. Both soften the rubber, and the leak has to be fixed first."),
                place: Some("drive-belt"),
            },
            Step {
                text: Cow::Borrowed(
                    "Newer belts wear down without cracks. Once the belt has more than 60,000 miles (100,000 km), have a shop measure its grooves.",
                ),
                place: Some("drive-belt"),
            },
            Step {
                text: Cow::Borrowed("Close the hood, start the engine outdoors and listen. A squeal points to a belt that is worn or loose."),
                place: Some("drive-belt"),
            },
        ]),
        careful: Cow::Borrowed(&[
            Cow::Borrowed("A running belt catches fingers, hair and sleeves. Stay away from it while the engine is on."),
            Cow::Borrowed(
                "Exhaust contains carbon monoxide, which has no smell and kills. Run the engine only outdoors, not in a garage, even with the door open.",
            ),
        ]),
        signs: Cow::Borrowed(&[
            "It squeals at a cold start or when you turn the steering wheel",
            "The battery light comes on while you drive, and then you have to stop where it is safe",
            "Nobody knows how old the belt is",
        ]),
        places: Cow::Borrowed(&["drive-belt"]),
        every: Some(Interval { km: None, months: Some(12.0) }),
        drives: Some(&[Drive::Four, Drive::Six, Drive::Eight, Drive::Diesel]),
        bodies: None,
    },
    Job {
        id: "battery-check",
        group: JobGroup::Checks,
        name: "Check the 12-volt battery",
        done: "12-volt battery checked",
        short: "Battery check",
        words: &["battery test", "load test", "cca", "corrosion", "terminals", "charging system test", "jump start"],
        why: "A weak battery gives little warning, and then the car doesn’t start.",
        effort: Effort::Easy,
        needs: &["Gloves and safety glasses", "An old toothbrush and baking soda", "A voltmeter, if you have one"],
        steps: Cow::Borrowed(&[
            Step {
                text: Cow::Borrowed(
                    "Switch the car off and find the battery. In some cars it is in the trunk or under a seat. A label or a stamp on it shows the month and year it was made.",
                ),
                place: Some("battery"),
            },
            Step {
                text: Cow::Borrowed(
                    "Look at the case. If it is swollen, cracked or wet, stop here. Don’t touch it and don’t jump-start the car, because it can burst. Have the battery replaced.",
                ),
                place: Some("battery"),
            },
            Step { text: Cow::Borrowed("Try to turn the cable clamps by hand. They have to sit tight."), place: Some("battery") },
            Step {
                text: Cow::Borrowed(
                    "Brush white or green crust off with the toothbrush, water and a little baking soda, and wipe everything dry. The crust blocks the current.",
                ),
                place: Some("battery"),
            },
            Step {
                text: Cow::Borrowed(
                    "With a voltmeter, measure after a night without driving. A full battery has about 12.6 volts. With less than about 12.4 it is low or getting weak.",
                ),
                place: Some("battery"),
            },
            Step { text: Cow::Borrowed("From the third year on, have it tested once a year. Many parts stores do it for free."), place: Some("battery") },
        ]),
        careful: Cow::Borrowed(&[
            Cow::Borrowed("Battery acid burns skin and eyes. Wear gloves and safety glasses."),
            Cow::Borrowed(
                "Metal that touches both posts makes a short circuit, and the gas from a battery can explode. Keep tools, jewelry and flames away from the top.",
            ),
        ]),
        signs: Cow::Borrowed(&["The engine turns over slowly in the morning", "The car needed a jump start", "The battery is more than three years old"]),
        places: Cow::Borrowed(&["battery"]),
        every: Some(Interval { km: None, months: Some(12.0) }),
        drives: None,
        bodies: None,
    },
    Job {
        id: "seat-belts",
        group: JobGroup::Checks,
        name: "Check the seat belts",
        done: "Seat belts checked",
        short: "Seat belt check",
        words: &["safety belts", "buckle", "retractor", "pretensioner"],
        why: "A frayed belt or a buckle that doesn’t hold can’t protect anyone in a crash.",
        effort: Effort::Easy,
        needs: &[],
        steps: Cow::Borrowed(&[
            Step {
                text: Cow::Borrowed("Pull each belt out all the way and look at both sides. A belt with cuts, frayed edges or burns has to be replaced."),
                place: None,
            },
            Step { text: Cow::Borrowed("Let go. The belt should roll up by itself."), place: None },
            Step { text: Cow::Borrowed("Pull it out again with a quick jerk. It should lock."), place: None },
            Step { text: Cow::Borrowed("Buckle every belt, tug at it and open it. It should click, hold, and let go at the first push."), place: None },
            Step { text: Cow::Borrowed("Start the car with the driver’s belt open. The reminder should light up."), place: None },
            Step { text: Cow::Borrowed("Wash a dirty or slow belt with mild soap and lukewarm water, and let it dry before it rolls up."), place: None },
        ]),
        careful: Cow::Borrowed(&[
            Cow::Borrowed("Bleach, dye and home repairs weaken a belt. Have a damaged one replaced."),
            Cow::Borrowed("After a crash, have all belts checked, even if they look fine."),
        ]),
        signs: Cow::Borrowed(&["A belt rolls up slowly or hangs loose", "A buckle sticks or opens by itself", "The airbag light is on"]),
        places: Cow::Borrowed(&[]),
        every: Some(Interval { km: None, months: Some(12.0) }),
        drives: None,
        bodies: None,
    },
    // Oil and fluids
    Job {
        id: "oil",
        group: JobGroup::Fluids,
        name: "Change the oil and filter",
        done: "Oil and filter changed",
        short: "Oil change",
        words: &["engine oil", "lof", "lube oil filter", "lube", "synthetic", "oil service", "oil filter"],
        why: "Oil keeps the moving parts of the engine apart. It gets dirty and thin with time, and an engine without good oil wears out.",
        effort: Effort::Some,
        needs: &[
            "Oil of the grade in the owner’s manual, and a new filter",
            "A new washer for the drain plug",
            "Ramps, or a floor jack and two jack stands, but not the jack from the trunk",
            "Wheel chocks",
            "A wrench for the drain plug, one for the filter and a torque wrench",
            "A pan that holds all of the old oil",
            "A funnel, gloves and rags",
        ],
        steps: Cow::Borrowed(&[
            Step {
                text: Cow::Borrowed(
                    "Outdoors, run the engine for two minutes, then switch the car off. A hybrid may need a short drive before its engine runs. Warm oil drains better, hot oil burns.",
                ),
                place: Some("engine"),
            },
            Step {
                text: Cow::Borrowed(
                    "On level ground, drive slowly onto the ramps while somebody guides you. Shift to Park, switch off, set the parking brake and block the rear wheels. With a jack, do that first, then raise the front onto the stands.",
                ),
                place: None,
            },
            Step {
                text: Cow::Borrowed(
                    "Put the pan under the drain plug of the engine. In many cars the transmission has one too, so make sure in the manual which is which. Open it and wait until it only drips.",
                ),
                place: Some("engine"),
            },
            Step {
                text: Cow::Borrowed(
                    "Turn the plug in by hand first, with a new washer. Then tighten it to the torque in the manual, because the threads in the pan are soft.",
                ),
                place: Some("engine"),
            },
            Step {
                text: Cow::Borrowed(
                    "Unscrew the old filter. Make sure its rubber ring came off with it, oil the new ring and turn the new filter on by hand, as far as its box says. If the filter sits in a housing, change the insert and the ring of its cap.",
                ),
                place: Some("oil-filter"),
            },
            Step {
                text: Cow::Borrowed(
                    "Pour in a little less than the full amount and close the oil cap. Put the car back on the ground and run the engine for a minute. If the oil light stays on, turn it off at once.",
                ),
                place: Some("oil"),
            },
            Step {
                text: Cow::Borrowed(
                    "Switch the car off and shine a light under it. If it drips, don’t drive. After five minutes, check the dipstick and add oil up to the upper mark.",
                ),
                place: Some("oil"),
            },
            Step { text: Cow::Borrowed("Reset the car’s oil reminder, and take the old oil to a parts store or a recycling center."), place: None },
        ]),
        careful: Cow::Borrowed(&[
            Cow::Borrowed(
                "Never get under a car that only a jack holds up. Set the stands on hard, level ground, under the points that the repair manual shows, and push against the car before you trust them.",
            ),
            Cow::Borrowed(
                "Exhaust contains carbon monoxide, which has no smell and kills. Run the engine only outdoors, not in a garage, even with the door open.",
            ),
            Cow::Borrowed("Old oil is bad for the skin. Wear gloves and wash it off soon."),
        ]),
        signs: Cow::Borrowed(&["The car asks for an oil change", "The oil on the dipstick is low or feels gritty", "The engine sounds louder than it used to"]),
        places: Cow::Borrowed(&["oil", "oil-filter"]),
        every: Some(Interval { km: Some(8047.0), months: Some(12.0) }),
        drives: None,
        bodies: None,
    },
    Job {
        id: "oil-top-up",
        group: JobGroup::Fluids,
        name: "Top off the engine oil",
        done: "Engine oil topped off",
        short: "Oil top-off",
        words: &["top up", "add oil", "quart low", "low oil", "oil level"],
        why: "Every engine uses a little oil between changes, and too little ruins it.",
        effort: Effort::Easy,
        needs: &["A quart (1 liter) of the oil that the owner’s manual names", "A funnel and a rag"],
        steps: Cow::Borrowed(&[
            Step { text: Cow::Borrowed("Park on level ground, switch the car off and wait five minutes, so that the oil can run down."), place: Some("oil") },
            Step {
                text: Cow::Borrowed(
                    "Pull out the dipstick, wipe it, push it all the way in and pull it out again. At or below the lower mark, the engine needs oil. Some cars show the level on their screen instead.",
                ),
                place: Some("oil"),
            },
            Step {
                text: Cow::Borrowed(
                    "Find the cap on top of the engine that shows an oil can or the word OIL, and wipe around it. Open it and pour in half a quart (half a liter).",
                ),
                place: Some("oil"),
            },
            Step { text: Cow::Borrowed("Wait a minute and check the dipstick again. Repeat until the oil is just below the upper mark."), place: Some("oil") },
            Step { text: Cow::Borrowed("Push the dipstick back in and close the cap."), place: Some("oil") },
        ]),
        careful: Cow::Borrowed(&[
            Cow::Borrowed("Stop at the upper mark. Too much oil can damage the engine."),
            Cow::Borrowed("A red oil light while you drive means that the oil pressure is gone. Pull over and turn the engine off at once."),
        ]),
        signs: Cow::Borrowed(&[
            "The oil is at or below the lower mark",
            "The car shows a message about the oil level",
            "It needed more oil between the last two changes",
        ]),
        places: Cow::Borrowed(&["oil"]),
        every: None,
        drives: None,
        bodies: None,
    },
    Job {
        id: "coolant",
        group: JobGroup::Fluids,
        name: "Change the coolant",
        done: "Coolant changed",
        short: "Coolant change",
        words: &["antifreeze", "coolant flush", "radiator flush", "drain and fill", "coolant exchange", "cooling system service"],
        why: "Coolant carries heat away from the engine and protects it from rust and frost. The protection wears off with time.",
        effort: Effort::Hard,
        needs: &[
            "Ready-mixed coolant of the type in the owner’s manual",
            "A pan that holds all of the old coolant",
            "Ramps, or a floor jack and two jack stands, but not the jack from the trunk",
            "Wheel chocks",
            "Pliers and a screwdriver for plugs and clamps",
            "A funnel, gloves and safety glasses",
        ],
        steps: Cow::Borrowed(&[
            Step {
                text: Cow::Borrowed(
                    "Look up the type and the amount in the owner’s manual. Go by the type, because coolants of the same color can be different and the wrong one can damage the cooling system.",
                ),
                place: Some("coolant-tank"),
            },
            Step {
                text: Cow::Borrowed(
                    "Let the engine cool for several hours. If you can’t reach the bottom of the radiator, raise the front onto ramps or stands, never just a jack, in Park, with the parking brake on and the rear wheels blocked. Then open the coolant cap slowly.",
                ),
                place: Some("coolant-tank"),
            },
            Step {
                text: Cow::Borrowed("Put the pan under the radiator and open the drain valve at its lower corner. If there is none, take off the lower hose."),
                place: Some("radiator"),
            },
            Step {
                text: Cow::Borrowed(
                    "Close the drain or put the hose back on, and measure what came out. Slowly pour in the same amount of new coolant, into the radiator if it has a cap of its own, otherwise into the tank.",
                ),
                place: Some("coolant-tank"),
            },
            Step {
                text: Cow::Borrowed(
                    "With the car back on the ground, set the heater to hot and run the engine outdoors until hot air comes out. Keep away from the fan. The repair manual says whether the cap stays off. Turn the engine off at once if it gets hotter than usual.",
                ),
                place: Some("coolant-tank"),
            },
            Step {
                text: Cow::Borrowed(
                    "Let the engine get cold again and fill up to the mark. Look again after the next few drives, because trapped air comes out later.",
                ),
                place: Some("coolant-tank"),
            },
            Step { text: Cow::Borrowed("Take the old coolant to a recycling center or a shop in closed bottles."), place: None },
        ]),
        careful: Cow::Borrowed(&[
            Cow::Borrowed("Open the coolant cap only when the engine is cold. Hot coolant is under pressure, sprays out and burns."),
            Cow::Borrowed("Coolant is poisonous and tastes sweet. Wipe up every drop, and keep it away from children and pets."),
            Cow::Borrowed(
                "Air that stays in the system lets the engine overheat. Leave the job to a shop if the repair manual asks for a special pump or a scan tool. In a hybrid, always leave it to a shop.",
            ),
        ]),
        signs: Cow::Borrowed(&["The coolant looks brown or cloudy", "A cheap tester shows too little frost protection", "Nobody knows how old the coolant is"]),
        places: Cow::Borrowed(&["radiator", "coolant-tank"]),
        every: Some(Interval { km: Some(80467.0), months: Some(60.0) }),
        drives: None,
        bodies: None,
    },
    Job {
        id: "coolant-top-up",
        group: JobGroup::Fluids,
        name: "Top off the coolant",
        done: "Coolant topped off",
        short: "Coolant top-off",
        words: &["antifreeze", "top up", "coolant low", "add coolant"],
        why: "With too little coolant the engine can overheat.",
        effort: Effort::Easy,
        needs: &["Ready-mixed coolant of the type in the owner’s manual", "A funnel and a rag"],
        steps: Cow::Borrowed(&[
            Step { text: Cow::Borrowed("Wait until the engine is cold, ideally overnight."), place: Some("coolant-tank") },
            Step {
                text: Cow::Borrowed(
                    "Look at the side of the tank. If it is empty, leave the car off and call a shop, because the radiator can be empty too. If it is only below the lower mark, turn the cap a quarter turn, wait until any hissing stops and take it off.",
                ),
                place: Some("coolant-tank"),
            },
            Step {
                text: Cow::Borrowed("Add coolant up to the mark for a cold engine. It needs the space above, because it expands when it gets hot."),
                place: Some("coolant-tank"),
            },
            Step { text: Cow::Borrowed("Close the cap all the way."), place: Some("coolant-tank") },
            Step {
                text: Cow::Borrowed(
                    "Look again after a week. Coolant doesn’t get used up, so if the level has dropped, it leaks somewhere and a shop should find out where.",
                ),
                place: Some("coolant-tank"),
            },
        ]),
        careful: Cow::Borrowed(&[
            Cow::Borrowed("Open the coolant cap only when the engine is cold. Hot coolant is under pressure, sprays out and burns."),
            Cow::Borrowed("Coolant is poisonous and tastes sweet. Wipe up every drop, and keep it away from children and pets."),
            Cow::Borrowed("Some hybrids have a second tank for the high-voltage drive, and only a shop may fill that one."),
        ]),
        signs: Cow::Borrowed(&[
            "The level is below the lower mark in a cold engine",
            "A light or a message asks for coolant",
            "The heater blows cold although the engine is warm",
        ]),
        places: Cow::Borrowed(&["coolant-tank"]),
        every: None,
        drives: None,
        bodies: None,
    },
    Job {
        id: "brake-fluid",
        group: JobGroup::Fluids,
        name: "Change the brake fluid",
        done: "Brake fluid changed",
        short: "Brake fluid",
        words: &["brake flush", "brake fluid exchange", "brake fluid service", "bleed brakes", "dot 3", "dot 4"],
        why: "Brake fluid takes up water over the years. Then the brakes can fade on a long hill, and parts inside them rust.",
        effort: Effort::Shop,
        needs: &[],
        steps: Cow::Borrowed(&[]),
        careful: Cow::Borrowed(&[
            Cow::Borrowed("Ask the shop to flush the old fluid out at all four wheels. New fluid in the tank alone changes little."),
            Cow::Borrowed("The right grade is on the cap of the tank, such as DOT 3 or DOT 4."),
            Cow::Borrowed("Air or a wrong fluid in the lines can leave a car without brakes. That is why this is a job for a shop."),
        ]),
        signs: Cow::Borrowed(&[
            "The pedal feels soft or spongy, and then the car has to be towed",
            "A shop measured too much water in the fluid",
            "Nobody knows how old the fluid is",
        ]),
        places: Cow::Borrowed(&["brake-fluid"]),
        every: Some(Interval { km: None, months: Some(36.0) }),
        drives: None,
        bodies: None,
    },
    Job {
        id: "transmission-fluid",
        group: JobGroup::Fluids,
        name: "Change the transmission fluid",
        done: "Transmission fluid changed",
        short: "Transmission fluid",
        words: &[
            "trans service",
            "trans fluid",
            "trans flush",
            "atf",
            "cvt fluid",
            "mtf",
            "dct fluid",
            "transaxle",
            "pan drop",
            "drain and fill",
            "d&f",
            "gearbox oil",
        ],
        why: "It moves, cools and lubricates the transmission, and it ages. Even where the car maker says that it lasts for life, the transmission maker ZF advises new fluid after 93,000 miles (150,000 km).",
        effort: Effort::Shop,
        needs: &[],
        steps: Cow::Borrowed(&[]),
        careful: Cow::Borrowed(&[
            Cow::Borrowed("Ask for the fluid that the maker names for this transmission. The wrong one can ruin it."),
            Cow::Borrowed("Ask for a drain and fill, with a new filter if there is one. Some makers advise against flushing with a machine."),
            Cow::Borrowed("Have a transmission that already slips or jerks checked first. New fluid doesn’t repair it."),
        ]),
        signs: Cow::Borrowed(&[
            "It shifts late, hard or with a jerk",
            "The engine revs up, but the car hardly gets faster",
            "There is red or brown fluid under the car",
            "You tow a lot or drive in the mountains",
        ]),
        places: Cow::Borrowed(&["transmission"]),
        every: Some(Interval { km: Some(96561.0), months: None }),
        drives: None,
        bodies: None,
    },
    Job {
        id: "steering-fluid",
        group: JobGroup::Fluids,
        name: "Change the power steering fluid",
        done: "Power steering fluid changed",
        short: "Power steering fluid",
        words: &["power steering flush", "power steering service", "psf", "p/s fluid"],
        why: "In cars with hydraulic power steering, fluid does the hard work when you turn the wheel. Many newer cars have electric steering and need none.",
        effort: Effort::Some,
        needs: &["The fluid named on the cap or in the owner’s manual", "A clean turkey baster or a small hand pump", "A bottle for the old fluid", "Rags"],
        steps: Cow::Borrowed(&[
            Step {
                text: Cow::Borrowed(
                    "Look for the tank with a steering wheel on its cap. If there is none, the steering is probably electric and has no fluid.",
                ),
                place: Some("steering"),
            },
            Step {
                text: Cow::Borrowed(
                    "With the car off and the engine cool, wipe the cap clean, open it and suck out most of the old fluid. Leave a little, so that the pump doesn’t run dry.",
                ),
                place: Some("steering"),
            },
            Step { text: Cow::Borrowed("Add new fluid up to the mark for a cold engine and close the cap."), place: Some("steering") },
            Step {
                text: Cow::Borrowed(
                    "Start the engine outdoors and turn the steering wheel slowly from one side to the other a few times. Let go as soon as it reaches the end, because holding it there strains the pump.",
                ),
                place: Some("steering"),
            },
            Step { text: Cow::Borrowed("Switch the car off and repeat until the fluid in the tank looks like new."), place: Some("steering") },
            Step { text: Cow::Borrowed("Check the level again after the next drive, and look for drips."), place: Some("steering") },
        ]),
        careful: Cow::Borrowed(&[
            Cow::Borrowed("Use only the fluid that the maker names. A wrong one can damage the seals and the pump."),
            Cow::Borrowed("Wipe up spills. On a hot exhaust the fluid can catch fire."),
            Cow::Borrowed(
                "Exhaust contains carbon monoxide, which has no smell and kills. Run the engine only outdoors, not in a garage, even with the door open.",
            ),
        ]),
        signs: Cow::Borrowed(&[
            "It whines or groans when you turn the steering wheel",
            "The steering feels heavy or jerky",
            "The fluid is dark or smells burnt",
            "The level drops, which means that it leaks",
        ]),
        places: Cow::Borrowed(&["steering"]),
        every: None,
        drives: Some(&[Drive::Four, Drive::Six, Drive::Eight, Drive::Diesel]),
        bodies: None,
    },
    Job {
        id: "axle-fluid",
        group: JobGroup::Fluids,
        name: "Change the differential and transfer case fluid",
        done: "Differential and transfer case fluid changed",
        short: "Differential fluid",
        words: &["gear oil", "75w-90", "diff service", "differential service", "front diff", "rear diff", "rear axle", "transfer case", "t-case", "ptu"],
        why: "Cars with all-wheel, four-wheel or rear-wheel drive have extra gears that run in a fluid of their own. When it is worn out or has water in it, the gears wear down.",
        effort: Effort::Hard,
        needs: &[
            "The fluid that the owner’s manual names for each part",
            "A hand pump for the fluid",
            "Wheel chocks",
            "Wrenches that fit the plugs, and new washers",
            "A pan, gloves and rags",
        ],
        steps: Cow::Borrowed(&[
            Step {
                text: Cow::Borrowed(
                    "Look in the owner’s manual for the parts your car has and the fluid each one takes. A car with only front-wheel drive has none of them.",
                ),
                place: Some("drive-shafts"),
            },
            Step {
                text: Cow::Borrowed(
                    "Drive a few miles to warm up the fluid. Park on level ground, shift to Park, switch off, set the parking brake and block the wheels. Keep away from the hot exhaust.",
                ),
                place: None,
            },
            Step {
                text: Cow::Borrowed("Open the upper plug first. New fluid goes in there, so if it doesn’t come loose, stop before you drain anything."),
                place: Some("drive-shafts"),
            },
            Step {
                text: Cow::Borrowed(
                    "Put the pan below, open the lower plug and let the fluid run out. Fine gray paste on the plug is normal, metal chips are not. If there is a cover instead of a lower plug, leave it to a shop.",
                ),
                place: Some("drive-shafts"),
            },
            Step {
                text: Cow::Borrowed("Close the lower plug with a new washer. Pump in new fluid until it just runs out of the upper hole."),
                place: Some("drive-shafts"),
            },
            Step { text: Cow::Borrowed("Close the upper plug, wipe everything dry and look for drips after the next drive."), place: Some("drive-shafts") },
            Step { text: Cow::Borrowed("Take the old fluid to a parts store or a recycling center."), place: None },
        ]),
        careful: Cow::Borrowed(&[
            Cow::Borrowed(
                "Jack stands may hold up only one end of a car, but this job needs a level one. If you can’t reach the plugs with all wheels on the ground, leave it to a shop.",
            ),
            Cow::Borrowed("Use exactly the fluid that the manual names. A wrong one can ruin the gears and clutches inside."),
        ]),
        signs: Cow::Borrowed(&[
            "It howls or hums while you drive",
            "It shudders or clunks in tight turns",
            "There is oil around the axle or under the middle of the car",
            "You tow, carry heavy loads or drive through deep water",
        ]),
        places: Cow::Borrowed(&["drive-shafts"]),
        every: None,
        drives: Some(&[Drive::Four, Drive::Six, Drive::Eight, Drive::Diesel, Drive::Hybrid]),
        bodies: None,
    },
    Job {
        id: "hybrid-coolant",
        group: JobGroup::Fluids,
        name: "Change the hybrid coolant",
        done: "Hybrid coolant changed",
        short: "Hybrid coolant",
        words: &["inverter coolant", "electric drive coolant", "power control unit coolant", "hev coolant"],
        why: "The electronics of the hybrid drive get hot too. Many hybrids cool them with a second, separate coolant system.",
        effort: Effort::Shop,
        needs: &[],
        steps: Cow::Borrowed(&[]),
        careful: Cow::Borrowed(&[
            Cow::Borrowed("Ask for the coolant that the maker names, and ask the shop to get all the air out. Air in there lets the electronics overheat."),
            Cow::Borrowed("The orange cables next to it carry high voltage. That is why this is a job for a shop."),
        ]),
        signs: Cow::Borrowed(&[
            "The level in the second coolant tank drops",
            "A message about the hybrid system comes on",
            "The owner’s manual asks for it, often after ten years or more",
        ]),
        places: Cow::Borrowed(&["inverter"]),
        every: None,
        drives: Some(&[Drive::Hybrid]),
        bodies: None,
    },
    Job {
        id: "washer-fluid",
        group: JobGroup::Fluids,
        name: "Refill the washer fluid",
        done: "Washer fluid refilled",
        short: "Washer fluid",
        words: &["windshield washer", "wiper fluid", "washer solvent"],
        why: "Without it, the dirty spray behind a truck can leave you blind.",
        effort: Effort::Easy,
        needs: &["A jug of washer fluid", "A funnel"],
        steps: Cow::Borrowed(&[
            Step { text: Cow::Borrowed("Switch the car off, let it cool down and find the cap with a windshield on it."), place: Some("washer-fluid") },
            Step {
                text: Cow::Borrowed("Fill the tank up. In winter, use a fluid that stays liquid on the coldest days where you live."),
                place: Some("washer-fluid"),
            },
            Step {
                text: Cow::Borrowed("Close the cap, start the car and spray once. If nothing comes out, the small nozzles are clogged or frozen."),
                place: Some("wipers"),
            },
        ]),
        careful: Cow::Borrowed(&[
            Cow::Borrowed("Pour it only into the tank with the windshield on the cap. In the coolant or the brake fluid it does serious damage."),
            Cow::Borrowed("Washer fluid contains alcohol and can catch fire on a hot engine. It is also poisonous, so keep it away from children and pets."),
        ]),
        signs: Cow::Borrowed(&["The washer light comes on", "It sprays weakly or not at all"]),
        places: Cow::Borrowed(&["washer-fluid"]),
        every: None,
        drives: None,
        bodies: None,
    },
    // Filters
    Job {
        id: "air-filter",
        group: JobGroup::Filters,
        name: "Replace the engine air filter",
        done: "Engine air filter replaced",
        short: "Engine air filter",
        words: &["air cleaner", "air box", "air element", "engine air", "intake filter"],
        why: "The engine breathes through this filter. A clogged one costs power.",
        effort: Effort::Easy,
        needs: &["A new filter for this car and engine", "A screwdriver, if the lid has screws", "A damp cloth"],
        steps: Cow::Borrowed(&[
            Step { text: Cow::Borrowed("Switch the car off and find the black box where the thick air hose starts."), place: Some("air-filter") },
            Step {
                text: Cow::Borrowed("Open the clips or screws of the lid and lift it gently. A sensor with a cable may sit on it."),
                place: Some("air-filter"),
            },
            Step {
                text: Cow::Borrowed(
                    "Take out the filter and remember which side was up. Hold it against a light. If hardly any light comes through, it needs to be replaced.",
                ),
                place: Some("air-filter"),
            },
            Step { text: Cow::Borrowed("Wipe dust and leaves out of the box, so that nothing gets into the hose."), place: Some("air-filter") },
            Step {
                text: Cow::Borrowed("Put in the new filter the same way around, with its rubber edge flat all around, and close every clip."),
                place: Some("air-filter"),
            },
        ]),
        careful: Cow::Borrowed(&[Cow::Borrowed(
            "Run the engine only with the filter in and the lid closed. Dust and sand ruin it, and if it backfires, the filter stops the flame.",
        )]),
        signs: Cow::Borrowed(&["The filter is dark and full of dirt", "The engine feels weak when you speed up", "You often drive on dusty or gravel roads"]),
        places: Cow::Borrowed(&["air-filter"]),
        every: Some(Interval { km: Some(48280.0), months: Some(36.0) }),
        drives: None,
        bodies: None,
    },
    Job {
        id: "cabin-filter",
        group: JobGroup::Filters,
        name: "Replace the cabin air filter",
        done: "Cabin air filter replaced",
        short: "Cabin air filter",
        words: &["pollen filter", "microfilter", "a/c filter", "hvac filter", "interior filter"],
        why: "It keeps dust and pollen out of the car. A clogged one weakens the heater and the air conditioning.",
        effort: Effort::Easy,
        needs: &["A new cabin filter for this car", "A screwdriver for some covers"],
        steps: Cow::Borrowed(&[
            Step {
                text: Cow::Borrowed(
                    "Turn the car off, so that the fan can’t start. In most cars the filter is behind the glove box, in some under the hood below the windshield. The owner’s manual shows where.",
                ),
                place: Some("cabin-filter"),
            },
            Step { text: Cow::Borrowed("Empty the glove box, unhook it and open the cover behind it."), place: Some("cabin-filter") },
            Step {
                text: Cow::Borrowed("Pull the old filter out slowly, because leaves and dust come with it. Note which way the arrow on its frame points."),
                place: Some("cabin-filter"),
            },
            Step { text: Cow::Borrowed("Slide in the new filter with the arrow pointing the same way, and close everything."), place: Some("cabin-filter") },
            Step { text: Cow::Borrowed("Start the car and turn the fan up. It should blow strongly and without a rattle."), place: Some("cabin-filter") },
        ]),
        careful: Cow::Borrowed(&[]),
        signs: Cow::Borrowed(&["The fan is loud, but little air comes out", "It smells musty", "The windows fog up quickly"]),
        places: Cow::Borrowed(&["cabin-filter"]),
        every: Some(Interval { km: Some(24140.0), months: Some(12.0) }),
        drives: None,
        bodies: None,
    },
    Job {
        id: "fuel-filter",
        group: JobGroup::Filters,
        name: "Replace the fuel filter",
        done: "Fuel filter replaced",
        short: "Fuel filter",
        words: &["gas filter", "fuel strainer", "water separator", "inline filter", "diesel filter"],
        why: "It keeps dirt from the tank out of the engine. In many newer cars it sits in the tank and stays there for good.",
        effort: Effort::Shop,
        needs: &[],
        steps: Cow::Borrowed(&[]),
        careful: Cow::Borrowed(&[
            Cow::Borrowed("Ask first whether your car has a fuel filter that can be changed."),
            Cow::Borrowed("Fuel in the lines is under pressure and catches fire easily. That is why this is a job for a shop."),
        ]),
        signs: Cow::Borrowed(&["The owner’s manual lists it", "The engine loses power uphill or at high speed", "It is hard to start or stalls"]),
        places: Cow::Borrowed(&["fuel-line"]),
        every: None,
        drives: None,
        bodies: None,
    },
    // Engine
    Job {
        id: "spark-plugs",
        group: JobGroup::Engine,
        name: "Replace the spark plugs",
        done: "Spark plugs replaced",
        short: "Spark plugs",
        words: &["tune-up", "plugs", "iridium", "platinum", "ignition", "plug wires", "coil boots", "misfire"],
        why: "Worn plugs make the engine run rough and use more gas, and misfires can ruin the catalytic converter. Most last 60,000 to 100,000 miles (100,000 to 160,000 km), in turbo engines often less.",
        effort: Effort::Hard,
        needs: &[
            "New plugs of the type in the owner’s manual",
            "A spark plug socket with an extension",
            "A torque wrench",
            "Compressed air or a small brush, and safety glasses",
        ],
        steps: Cow::Borrowed(&[
            Step { text: Cow::Borrowed("Let the engine cool down completely. In a hot engine the threads tear easily."), place: Some("engine") },
            Step {
                text: Cow::Borrowed(
                    "Take off the plastic cover and work on one cylinder at a time. Unplug the coil, take out its screw and pull it straight up. Older engines have a thick cable there instead. Pull it by its rubber end.",
                ),
                place: Some("coils"),
            },
            Step { text: Cow::Borrowed("Blow or brush the dirt out of the hole, so that nothing falls into the engine."), place: Some("coils") },
            Step {
                text: Cow::Borrowed("Unscrew the old plug and look at it. A light brown tip is normal. Oil or thick black soot is worth asking a shop about."),
                place: Some("coils"),
            },
            Step {
                text: Cow::Borrowed(
                    "Turn in the new plug by hand, all the way. If it jams, take it out and start again, because a crooked plug ruins the threads.",
                ),
                place: Some("coils"),
            },
            Step {
                text: Cow::Borrowed("Tighten it to the torque in the repair manual, press the coil back on, fasten its screw and plug it in."),
                place: Some("coils"),
            },
            Step {
                text: Cow::Borrowed(
                    "Start the engine outdoors. It should run smoothly at once. If it shakes or the check engine light flashes, turn it off and check the connectors of the coils.",
                ),
                place: Some("engine"),
            },
        ]),
        careful: Cow::Borrowed(&[
            Cow::Borrowed("The ignition makes thousands of volts. Work only with the car switched off."),
            Cow::Borrowed("In some engines the rear plugs sit below other parts. If you can’t reach them easily, leave the job to a shop."),
            Cow::Borrowed(
                "Exhaust contains carbon monoxide, which has no smell and kills. Run the engine only outdoors, not in a garage, even with the door open.",
            ),
        ]),
        signs: Cow::Borrowed(&[
            "The engine runs rough or shakes at idle",
            "It takes longer to start",
            "It uses more gas than it used to",
            "A check-up finds a misfire code, such as P0300",
        ]),
        places: Cow::Borrowed(&["coils"]),
        every: Some(Interval { km: Some(96561.0), months: None }),
        drives: Some(&[Drive::Four, Drive::Six, Drive::Eight, Drive::Hybrid]),
        bodies: None,
    },
    Job {
        id: "drive-belt",
        group: JobGroup::Engine,
        name: "Replace the drive belt",
        done: "Drive belt replaced",
        short: "Drive belt",
        words: &["serpentine belt", "serp belt", "fan belt", "accessory belt", "v-belt", "tensioner", "idler pulley"],
        why: "One belt turns the alternator and often the water pump. If it breaks, the engine can overheat within minutes, so stop and turn it off.",
        effort: Effort::Hard,
        needs: &["A new belt with the right part number for this engine", "A belt tool or a long wrench for the tensioner", "A phone for a photo"],
        steps: Cow::Borrowed(&[
            Step { text: Cow::Borrowed("Switch the car off, take the key with you and let everything cool down."), place: Some("drive-belt") },
            Step { text: Cow::Borrowed("Take a photo of how the belt runs, or find the sticker under the hood that shows it."), place: Some("drive-belt") },
            Step {
                text: Cow::Borrowed("Turn the tensioner against its spring with the wrench, slip the belt off one pulley and let the tensioner back slowly."),
                place: Some("drive-belt"),
            },
            Step { text: Cow::Borrowed("Compare the old and the new belt. The length and the number of grooves have to match."), place: Some("drive-belt") },
            Step {
                text: Cow::Borrowed("Turn each pulley by hand. One that grinds or wobbles has to be replaced too, or it wears out the new belt."),
                place: Some("drive-belt"),
            },
            Step {
                text: Cow::Borrowed("Lay the new belt around the pulleys as in the photo. Turn the tensioner again and slip the belt over the last pulley."),
                place: Some("drive-belt"),
            },
            Step {
                text: Cow::Borrowed(
                    "Check that the belt sits in the grooves of every pulley and that every tool is out. Then start the engine outdoors for a few seconds and watch from a distance.",
                ),
                place: Some("drive-belt"),
            },
        ]),
        careful: Cow::Borrowed(&[
            Cow::Borrowed("The spring of the tensioner is strong. Keep your fingers out from between the belt and the pulleys."),
            Cow::Borrowed("A running belt catches fingers, hair and sleeves. Stay away from it while the engine is on."),
            Cow::Borrowed("Some cars have a stretch belt without a tensioner. It takes a special tool, so leave it to a shop."),
        ]),
        signs: Cow::Borrowed(&[
            "Pieces are missing, or the edges are frayed",
            "It squeals at a cold start or when you turn the steering wheel",
            "The belt has more than 90,000 miles (145,000 km)",
        ]),
        places: Cow::Borrowed(&["drive-belt"]),
        every: None,
        drives: Some(&[Drive::Four, Drive::Six, Drive::Eight, Drive::Diesel]),
        bodies: None,
    },
    Job {
        id: "timing-belt",
        group: JobGroup::Engine,
        name: "Replace the timing belt",
        done: "Timing belt replaced",
        short: "Timing belt",
        words: &["cam belt", "t-belt", "timing belt kit", "tb/wp", "water pump"],
        why: "In some engines a toothed belt keeps the valves in step with the pistons. It breaks without a warning, and then the engine stops and is often ruined.",
        effort: Effort::Shop,
        needs: &[],
        steps: Cow::Borrowed(&[]),
        careful: Cow::Borrowed(&[
            Cow::Borrowed("Ask first whether your engine has a belt or a chain. A chain usually stays in for the life of the engine."),
            Cow::Borrowed(
                "Ask for the whole kit: the belt, its tensioner and pulleys, and the water pump if the belt turns it. Most of the price is the work to get there.",
            ),
        ]),
        signs: Cow::Borrowed(&[
            "The owner’s manual says so, often between 60,000 and 100,000 miles (100,000 and 160,000 km)",
            "You bought the car used, and nobody can say when it was done",
            "Oil or coolant leaks from the cover at the side of the engine",
        ]),
        places: Cow::Borrowed(&["valve-timing"]),
        every: None,
        drives: None,
        bodies: None,
    },
    Job {
        id: "throttle-cleaning",
        group: JobGroup::Engine,
        name: "Clean the throttle",
        done: "Throttle cleaned",
        short: "Throttle cleaning",
        words: &["throttle body service", "throttle body cleaning", "tb clean", "induction service", "intake cleaning", "idle relearn"],
        why: "Soot in the throttle disturbs the air at idle, so the engine idles rough or stalls.",
        effort: Effort::Some,
        needs: &["Throttle cleaner", "Lint-free cloths", "A screwdriver or a small wrench for the clamp", "Gloves and safety glasses"],
        steps: Cow::Borrowed(&[
            Step {
                text: Cow::Borrowed(
                    "Switch the car off, take the key with you and let the engine cool down. Look for a sticker on the throttle. Some have a coating that must not be cleaned.",
                ),
                place: Some("throttle"),
            },
            Step { text: Cow::Borrowed("Loosen the clamp and pull the air hose off the throttle."), place: Some("intake-hose") },
            Step {
                text: Cow::Borrowed("Look inside. A thin brown film is normal. A thick black edge around the round flap is worth cleaning."),
                place: Some("throttle"),
            },
            Step {
                text: Cow::Borrowed(
                    "Spray the cleaner onto a cloth and wipe the walls and the edge of the flap. Sprayed right in, it can get into the electronics.",
                ),
                place: Some("throttle"),
            },
            Step {
                text: Cow::Borrowed("Put the hose back on all the way around and tighten the clamp. Air that leaks in there makes the engine run rough."),
                place: Some("intake-hose"),
            },
            Step {
                text: Cow::Borrowed(
                    "Set the parking brake and start the engine in Park, outdoors. It may idle too fast for a few minutes, so wait until it calms down. If it stays that way, a shop has to teach the car its idle again.",
                ),
                place: Some("throttle"),
            },
        ]),
        careful: Cow::Borrowed(&[
            Cow::Borrowed("The flap can snap shut with a lot of force. Keep the ignition off and your fingers out."),
            Cow::Borrowed("Pushing an electric flap open by hand can break its motor. Clean only what you can reach without force."),
            Cow::Borrowed(
                "The cleaner catches fire easily and its fumes are harmful. Work outdoors on a cold engine, and let everything dry before you start it.",
            ),
        ]),
        signs: Cow::Borrowed(&[
            "The engine idles rough or too low",
            "It stalls when you stop at a light",
            "The gas pedal is a little stiff at first, but it always comes back up",
        ]),
        places: Cow::Borrowed(&["throttle"]),
        every: None,
        drives: Some(&[Drive::Four, Drive::Six, Drive::Eight, Drive::Hybrid]),
        bodies: None,
    },
    // Wheels and tires
    Job {
        id: "tire-pressure",
        group: JobGroup::Wheels,
        name: "Check the tire pressure",
        done: "Tire pressure checked",
        short: "Tire pressure",
        words: &["air", "psi", "inflate", "pump up", "pumped up", "tpms", "tire light", "low tire", "nitrogen"],
        why: "Soft tires wear out early, use more gas and can fail at speed.",
        effort: Effort::Easy,
        needs: &["A tire gauge", "An air pump, or the one at a gas station"],
        steps: Cow::Borrowed(&[
            Step {
                text: Cow::Borrowed("Check the tires cold, which means before you drive or three hours after. Warm tires read too high."),
                place: Some("tires"),
            },
            Step {
                text: Cow::Borrowed(
                    "Find the right numbers on the label in the driver’s door frame. Front and rear can differ. The number on the tire itself is only its upper limit.",
                ),
                place: Some("tires"),
            },
            Step { text: Cow::Borrowed("Take off the valve cap, press the gauge on straight until the hissing stops and read it."), place: Some("tires") },
            Step { text: Cow::Borrowed("Add air, or let some out by pushing in the pin of the valve, until the number is right."), place: Some("tires") },
            Step { text: Cow::Borrowed("Check the spare too. A small temporary one usually needs 60 psi (420 kPa)."), place: Some("tires") },
            Step {
                text: Cow::Borrowed(
                    "Look at the tires for nails, cuts and bulges. The code after DOT ends with the date they were made, so 3526 means week 35 of 2026. Some car makers want new tires after six years, and ten is the limit for any tire.",
                ),
                place: Some("tires"),
            },
            Step {
                text: Cow::Borrowed("If the tire light stays on after a few miles, look in the owner’s manual for how to reset it."), place: Some("tires")
            },
        ]),
        careful: Cow::Borrowed(&[
            Cow::Borrowed("A tire that is low again after a few days has a leak. Have it repaired before a long or fast drive."),
            Cow::Borrowed(
                "Don’t add air to a tire that was driven flat or nearly flat, and don’t drive on one with a bulge or a deep cut. Both can burst, so have a tire shop look at them.",
            ),
        ]),
        signs: Cow::Borrowed(&[
            "The tire pressure light comes on",
            "It got colder, and tires lose about 1 psi (7 kPa) with every 10 °F (6 °C)",
            "The car pulls to one side or uses more gas",
        ]),
        places: Cow::Borrowed(&["tires"]),
        every: None,
        drives: None,
        bodies: None,
    },
    Job {
        id: "tire-rotation",
        group: JobGroup::Wheels,
        name: "Rotate the tires",
        done: "Tires rotated",
        short: "Tire rotation",
        words: &["rotate", "rotate and balance", "tire service"],
        why: "Front and rear tires wear at different rates. Swapping them makes the whole set last longer.",
        effort: Effort::Some,
        needs: &[
            "A floor jack, not the one from the trunk, and a jack stand",
            "Wheel chocks",
            "A lug wrench",
            "A torque wrench",
            "The spare wheel, to fill the gap",
        ],
        steps: Cow::Borrowed(&[
            Step {
                text: Cow::Borrowed(
                    "Look in the owner’s manual for the pattern. Tires with an arrow on the side must stay on their side of the car. If the front and rear tires have different sizes, leave them where they are.",
                ),
                place: Some("tires"),
            },
            Step {
                text: Cow::Borrowed(
                    "Park on hard, level ground, shift to Park, switch the car off and set the parking brake. Before you raise a corner, block the wheel diagonally across from it and loosen the lug nuts a quarter turn.",
                ),
                place: Some("tires"),
            },
            Step {
                text: Cow::Borrowed(
                    "Raise only one corner at a time, at the point the manual shows, with the stand next to the jack as a backup. The first corner gets the spare for now, the others get the wheel that belongs there.",
                ),
                place: Some("tires"),
            },
            Step { text: Cow::Borrowed("Brush rust and dirt off where the wheels touch the car. Turn the nuts on by hand, crosswise."), place: Some("tires") },
            Step {
                text: Cow::Borrowed(
                    "Lower the car and tighten the nuts crosswise with the torque wrench. Only then raise the next corner. At the end, the last wheel takes the place of the spare.",
                ),
                place: Some("tires"),
            },
            Step {
                text: Cow::Borrowed(
                    "Set the pressures to the numbers on the label in the driver’s door frame, and check the nuts again after 50 miles (80 km).",
                ),
                place: Some("tires"),
            },
        ]),
        careful: Cow::Borrowed(&[
            Cow::Borrowed("Never get under a car that only a jack holds up."),
            Cow::Borrowed(
                "Use the torque from the manual. Nuts that are too tight warp the brake discs or break the studs, and loose ones let the wheel come off.",
            ),
            Cow::Borrowed(
                "Jack stands may hold up only one end of a car, never both ends or a whole side. Without a spare wheel, let a shop rotate the tires.",
            ),
        ]),
        signs: Cow::Borrowed(&["The front tires look more worn than the rear ones", "A hum that gets louder with speed"]),
        places: Cow::Borrowed(&["tires"]),
        every: Some(Interval { km: Some(8047.0), months: None }),
        drives: None,
        bodies: None,
    },
    Job {
        id: "tire-swap",
        group: JobGroup::Wheels,
        name: "Swap summer and winter tires",
        done: "Summer and winter tires swapped",
        short: "Tire swap",
        words: &["snow tires", "winter tires", "summer tires", "changeover", "seasonal"],
        why: "Winter tires grip in the cold, where summer tires turn hard. On warm roads they wear fast.",
        effort: Effort::Some,
        needs: &[
            "The other set of tires on its own wheels",
            "A floor jack, not the one from the trunk, and a jack stand",
            "Wheel chocks",
            "A lug wrench and a torque wrench",
            "Chalk or tape",
        ],
        steps: Cow::Borrowed(&[
            Step { text: Cow::Borrowed("Look at the tires that go on. With cracks, bulges or little tread, they stay off."), place: Some("tires") },
            Step {
                text: Cow::Borrowed(
                    "Park on hard, level ground, shift to Park, switch the car off, set the parking brake and block the wheels. Loosen the lug nuts a quarter turn.",
                ),
                place: Some("tires"),
            },
            Step {
                text: Cow::Borrowed(
                    "Raise one corner at the point the owner’s manual shows, put the stand next to the jack as a backup and change the wheel. An arrow on the tire points the way it rolls.",
                ),
                place: Some("tires"),
            },
            Step {
                text: Cow::Borrowed(
                    "Brush rust and dirt off where the wheel touches the car, or the nuts can come loose later. Turn them on by hand, lower the car and tighten them crosswise with the torque wrench. Then do the next wheel.",
                ),
                place: Some("tires"),
            },
            Step {
                text: Cow::Borrowed(
                    "Set the pressures to the numbers on the label in the driver’s door frame. If the tire light stays on, the car may have to learn the new sensors.",
                ),
                place: Some("tires"),
            },
            Step { text: Cow::Borrowed("Mark where each wheel was, such as FL for front left, and store the set clean, cool and dark."), place: Some("tires") },
            Step { text: Cow::Borrowed("Check the lug nuts again after 50 miles (80 km)."), place: Some("tires") },
        ]),
        careful: Cow::Borrowed(&[
            Cow::Borrowed("Never get under a car that only a jack holds up."),
            Cow::Borrowed("Put winter tires on all four wheels. With only two, the car can spin in a turn."),
            Cow::Borrowed("Steel and alloy wheels can need different lug nuts. Use the ones that belong to the wheel."),
        ]),
        signs: Cow::Borrowed(&["In fall, once it stays below 45 °F (7 °C)", "In spring, once it stays above that"]),
        places: Cow::Borrowed(&["tires"]),
        every: None,
        drives: None,
        bodies: None,
    },
    Job {
        id: "new-tires",
        group: JobGroup::Wheels,
        name: "Put on new tires",
        done: "New tires put on",
        short: "New tires",
        words: &["tire replacement", "mount and balance", "m&b", "tread", "valve stems", "tire disposal"],
        why: "A car with worn tires takes much longer to stop in the rain, and old rubber can come apart.",
        effort: Effort::Shop,
        needs: &[],
        steps: Cow::Borrowed(&[]),
        careful: Cow::Borrowed(&[
            Cow::Borrowed("Take the size from the label in the driver’s door frame, and the load and speed rating from the owner’s manual."),
            Cow::Borrowed("Four at once is best, above all with all-wheel drive. If you buy only two, have them put on the rear wheels."),
            Cow::Borrowed("Check the last four digits of the code after DOT. 3526 means that the tire was made in week 35 of 2026."),
        ]),
        signs: Cow::Borrowed(&[
            "The tread is down to the small bars in the grooves, which is 2/32 inch (1.6 mm)",
            "A tire has cuts, cracks or a bulge",
            "The tires are six to ten years old, even with good tread",
        ]),
        places: Cow::Borrowed(&["tires"]),
        every: None,
        drives: None,
        bodies: None,
    },
    Job {
        id: "alignment",
        group: JobGroup::Wheels,
        name: "Have the wheels aligned",
        done: "Wheels aligned",
        short: "Wheel alignment",
        words: &["four-wheel alignment", "4-wheel alignment", "front end alignment", "toe", "camber", "caster"],
        why: "Wheels that don’t point straight wear out the tires and pull the car to one side.",
        effort: Effort::Shop,
        needs: &[],
        steps: Cow::Borrowed(&[]),
        careful: Cow::Borrowed(&[
            Cow::Borrowed("Have worn steering and suspension parts replaced first. Otherwise the new setting doesn’t last."),
            Cow::Borrowed("Ask for a printout with the numbers before and after."),
            Cow::Borrowed("In some cars the camera behind the windshield has to be set up again afterwards. Ask if yours is one."),
        ]),
        signs: Cow::Borrowed(&[
            "The car pulls to one side on a flat road",
            "The steering wheel is crooked when you drive straight",
            "A tire wears on one edge",
            "You hit a curb or a deep pothole",
        ]),
        places: Cow::Borrowed(&["tires", "steering"]),
        every: None,
        drives: None,
        bodies: None,
    },
    Job {
        id: "wheel-balance",
        group: JobGroup::Wheels,
        name: "Have the wheels balanced",
        done: "Wheels balanced",
        short: "Wheel balance",
        words: &["balancing", "spin balance", "road force", "wheel weights", "vibration"],
        why: "A wheel that is a little heavier on one side shakes at speed.",
        effort: Effort::Shop,
        needs: &[],
        steps: Cow::Borrowed(&[]),
        careful: Cow::Borrowed(&[
            Cow::Borrowed(
                "If it began right after a wheel was changed, stop where it is safe and check the lug nuts before you drive on. A loose wheel shakes too, and it can come off.",
            ),
            Cow::Borrowed("Tell the shop at which speed it shakes, and whether you feel it in the steering wheel or in the seat."),
            Cow::Borrowed("If it still shakes afterwards, ask for a check for bent wheels and bad tires."),
        ]),
        signs: Cow::Borrowed(&["The steering wheel or the seat shakes at highway speed", "It began after new tires or a pothole"]),
        places: Cow::Borrowed(&["tires"]),
        every: None,
        drives: None,
        bodies: None,
    },
    // Brakes
    Job {
        id: "front-pads",
        group: JobGroup::Brakes,
        name: "Replace the front brake pads",
        done: "Front brake pads replaced",
        short: "Front brake pads",
        words: &[
            "pads and rotors",
            "brake job",
            "new brakes",
            "front brakes",
            "r&r pads",
            "disc pads",
            "ceramic pads",
            "turn rotors",
            "resurface rotors",
            "machine rotors",
            "calipers",
        ],
        why: "The front brakes do most of the work, so their pads usually wear out first. After that, metal grinds on metal and ruins the discs.",
        effort: Effort::Hard,
        needs: &[
            "New pads for both sides, and new discs if the old ones are worn",
            "A floor jack, not the one from the trunk, two jack stands and wheel chocks",
            "A lug wrench, sockets and a torque wrench",
            "A brake piston tool or a large C-clamp",
            "A wire hook, a wire brush and brake cleaner",
            "Brake grease, gloves, safety glasses and a dust mask",
        ],
        steps: Cow::Borrowed(&[
            Step {
                text: Cow::Borrowed(
                    "On level ground, shift to Park, switch off, set the parking brake and block the rear wheels. Loosen the lug nuts, raise the front onto stands and take the wheels off. Do one side at a time, so that the other shows how it goes.",
                ),
                place: Some("front-brakes"),
            },
            Step {
                text: Cow::Borrowed(
                    "Take out the bolts of the caliper, the clamp over the disc. Lift it off and hang it up with the wire hook, so that its hose carries no weight.",
                ),
                place: Some("front-brakes"),
            },
            Step {
                text: Cow::Borrowed(
                    "Take out the pads and look at the disc. If it is cracked, deeply grooved or thinner than the number stamped on it, replace the discs on both sides. The bracket around the disc has to come off for that. Wash the oil film off new discs.",
                ),
                place: Some("front-brakes"),
            },
            Step {
                text: Cow::Borrowed(
                    "Once the brakes are cool, wash the dust off with brake cleaner, away from flames, and never blow it off. Brush rust off where the pads slide and put a thin film of brake grease there, but none on the pads or the disc.",
                ),
                place: Some("front-brakes"),
            },
            Step {
                text: Cow::Borrowed(
                    "Open the brake fluid tank and push the piston back slowly with the tool. Watch that the tank doesn’t run over, because brake fluid eats paint.",
                ),
                place: Some("brake-fluid"),
            },
            Step {
                text: Cow::Borrowed(
                    "Put in the new pads, set the caliper over them and tighten its bolts to the torque in the repair manual. Then do the other side.",
                ),
                place: Some("front-brakes"),
            },
            Step {
                text: Cow::Borrowed("Press the brake pedal slowly, again and again, until it is firm. Check the fluid level and close the tank."),
                place: Some("brake-fluid"),
            },
            Step {
                text: Cow::Borrowed(
                    "Put the wheels on, lower the car and tighten the lug nuts with the torque wrench, and again after 50 miles (80 km). Test the brakes at walking speed, and avoid hard stops for the first 200 miles (300 km).",
                ),
                place: Some("front-brakes"),
            },
        ]),
        careful: Cow::Borrowed(&[
            Cow::Borrowed("Press the brake pedal until it is firm before the car moves. Until then it has no brakes."),
            Cow::Borrowed(
                "Never get under a car that only a jack holds up. Set the stands on hard, level ground, under the points that the repair manual shows, and push against the car before you trust them.",
            ),
            Cow::Borrowed(
                "The brakes of a hybrid or electric car can close by themselves, even with the car off, so leave them to a shop unless the repair manual shows how to switch that off.",
            ),
        ]),
        signs: Cow::Borrowed(&[
            "It squeals when you brake",
            "It grinds, metal on metal, and then the car has to stay parked",
            "A pad is thinner than 1/8 inch (3 mm)",
            "The brake warning light comes on, and then the car has to be towed",
        ]),
        places: Cow::Borrowed(&["front-brakes"]),
        every: None,
        drives: None,
        bodies: None,
    },
    Job {
        id: "rear-pads",
        group: JobGroup::Brakes,
        name: "Replace the rear brake pads or shoes",
        done: "Rear brake pads or shoes replaced",
        short: "Rear brake pads",
        words: &["pads and rotors", "brake job", "new brakes", "rear brakes", "r&r pads", "brake shoes", "drums", "drum brakes", "wheel cylinders"],
        why: "The rear brakes keep the car steady when it stops, and on most cars they hold it when it is parked.",
        effort: Effort::Hard,
        needs: &[
            "New pads for both sides, and new discs if the old ones are worn",
            "A scan tool, if the car has an electric parking brake",
            "A piston tool that can press and turn",
            "A floor jack, not the one from the trunk, two jack stands and wheel chocks",
            "A lug wrench, sockets and a torque wrench",
            "A wire hook, brake cleaner, brake grease, gloves, safety glasses and a dust mask",
        ],
        steps: Cow::Borrowed(&[
            Step {
                text: Cow::Borrowed(
                    "Look through the wheel. These steps are for pads that press on a shiny disc. Shoes inside a closed drum hang on strong springs, so leave those to a shop.",
                ),
                place: Some("rear-brakes"),
            },
            Step {
                text: Cow::Borrowed(
                    "On level ground, shift to Park (first gear with a stick shift) and switch off. Block both front wheels from both sides and loosen the lug nuts. Then release the parking brake. An electric one needs its service mode, see the repair manual.",
                ),
                place: Some("rear-brakes"),
            },
            Step {
                text: Cow::Borrowed(
                    "Raise the rear onto two stands and push hard against the car to see that it stands firm. Take the wheels off. Do one side at a time, so that the other shows how it goes.",
                ),
                place: Some("rear-brakes"),
            },
            Step {
                text: Cow::Borrowed(
                    "Take off the caliper and hang it up with the wire hook, so that its hose carries no weight. If a disc is cracked, deeply grooved or thinner than the number stamped on it, replace the discs on both sides. Wash the oil film off new ones.",
                ),
                place: Some("rear-brakes"),
            },
            Step {
                text: Cow::Borrowed(
                    "Open the brake fluid tank and push the piston back slowly. In many cars it has to be turned at the same time. If it doesn’t move, stop, because force breaks the parking brake inside.",
                ),
                place: Some("rear-brakes"),
            },
            Step {
                text: Cow::Borrowed(
                    "Once the brakes are cool, wash the dust off with brake cleaner, away from flames. Put brake grease thinly where the pads slide. Put in the new pads and tighten the caliper bolts to the torque in the repair manual. Then do the other side.",
                ),
                place: Some("rear-brakes"),
            },
            Step {
                text: Cow::Borrowed(
                    "Press the brake pedal until it is firm, end the service mode and check the brake fluid. Set and release the parking brake a few times.",
                ),
                place: Some("brake-fluid"),
            },
            Step {
                text: Cow::Borrowed(
                    "Put the wheels on, lower the car and tighten the lug nuts with the torque wrench, and again after 50 miles (80 km). Test both brakes at walking speed, and avoid hard stops for the first 200 miles (300 km).",
                ),
                place: Some("rear-brakes"),
            },
        ]),
        careful: Cow::Borrowed(&[
            Cow::Borrowed("Press the brake pedal until it is firm before the car moves. Until then it has no brakes."),
            Cow::Borrowed("The motor of an electric parking brake can crush fingers, and it breaks if you push the piston back without the service mode."),
            Cow::Borrowed(
                "The brakes of a hybrid or electric car can close by themselves, even with the car off, so leave them to a shop unless the repair manual shows how to switch that off.",
            ),
        ]),
        signs: Cow::Borrowed(&[
            "It squeals from the back",
            "A pad is thinner than 1/8 inch (3 mm)",
            "The parking brake no longer holds the car on a hill",
            "It grinds from the back, and then the car has to stay parked",
        ]),
        places: Cow::Borrowed(&["rear-brakes"]),
        every: None,
        drives: None,
        bodies: None,
    },
    // Battery and lights
    Job {
        id: "battery",
        group: JobGroup::Electrical,
        name: "Replace the 12-volt battery",
        done: "12-volt battery replaced",
        short: "New battery",
        words: &["car battery", "agm", "dead battery", "core charge", "group size", "battery install", "battery registration"],
        why: "A 12-volt battery lasts three to five years, and an old one fails without much warning.",
        effort: Effort::Some,
        needs: &["A new battery of the same size and type", "A wrench for the clamps, often 10 mm", "A wire brush", "Gloves and safety glasses"],
        steps: Cow::Borrowed(&[
            Step {
                text: Cow::Borrowed(
                    "Look up the size, the type and the place in the owner’s manual. Some batteries sit in the trunk or under a seat. If the old one says AGM, the new one has to be AGM too.",
                ),
                place: Some("battery"),
            },
            Step {
                text: Cow::Borrowed(
                    "Switch the car off, put the key away and wait ten minutes, so that its computers go to sleep. If the battery is in the trunk, keep the lid open, because it may not open without power.",
                ),
                place: Some("battery"),
            },
            Step {
                text: Cow::Borrowed("Take the negative cable (−) off first and tuck it aside. Then take off the positive one (+)."),
                place: Some("battery"),
            },
            Step { text: Cow::Borrowed("Loosen the bracket and lift the battery straight out. It can weigh 50 pounds (23 kg)."), place: Some("battery") },
            Step {
                text: Cow::Borrowed(
                    "Brush the clamps clean. Put the new battery in the same way around and fasten the bracket. If the old one had a small vent hose, plug it in again.",
                ),
                place: Some("battery"),
            },
            Step {
                text: Cow::Borrowed("Put the positive cable (+) on first and the negative one (−) last. Tighten both until you can’t turn them by hand."),
                place: Some("battery"),
            },
            Step {
                text: Cow::Borrowed(
                    "Start the car, and set the clock and the windows again. Some cars have to be told about a new battery with a scan tool, so look in the owner’s manual.",
                ),
                place: Some("battery"),
            },
            Step { text: Cow::Borrowed("Take the old battery back to the store. It gets recycled, and you get your deposit back."), place: None },
        ]),
        careful: Cow::Borrowed(&[
            Cow::Borrowed("Negative comes off first and goes on last. In any other order, a slip with the wrench makes a short circuit."),
            Cow::Borrowed("Swapped cables destroy the car’s electronics at once. Plus goes to plus, minus to minus."),
            Cow::Borrowed("Batteries hold acid, and their gas can explode. Wear safety glasses and keep sparks and flames away."),
        ]),
        signs: Cow::Borrowed(&[
            "The engine turns over slowly, or the car needed a jump start",
            "A test says that it is weak",
            "It is more than four years old",
            "The case is swollen or leaks, which is a job for a shop",
        ]),
        places: Cow::Borrowed(&["battery"]),
        every: None,
        drives: None,
        bodies: None,
    },
    Job {
        id: "bulb",
        group: JobGroup::Electrical,
        name: "Replace a light bulb",
        done: "Light bulb replaced",
        short: "Light bulb",
        words: &["headlight", "headlamp", "taillight", "brake light", "turn signal", "blinker", "fog light", "license plate light", "h11", "9005", "led"],
        why: "With a dead bulb others see you late, and the police can stop you.",
        effort: Effort::Easy,
        needs: &["A new bulb of the type in the owner’s manual", "Clean gloves or a clean cloth, and safety glasses", "A screwdriver for some lights"],
        steps: Cow::Borrowed(&[
            Step {
                text: Cow::Borrowed(
                    "Find out which light is dead and look up its bulb in the owner’s manual. LED lights are often sealed, and a shop has to replace the whole light.",
                ),
                place: Some("headlights"),
            },
            Step {
                text: Cow::Borrowed("If both sides are dark at once, check the fuse first. The owner’s manual shows which one it is."),
                place: Some("fuses"),
            },
            Step {
                text: Cow::Borrowed("Switch the car off and let the bulb cool down. You reach the headlights from under the hood."),
                place: Some("headlights"),
            },
            Step {
                text: Cow::Borrowed("You reach the rear lights from inside the trunk, or you take out a few screws and pull the whole light off."),
                place: Some("taillights"),
            },
            Step {
                text: Cow::Borrowed(
                    "Turn the socket to the left, pull it out and swap the bulb. Hold a halogen bulb only by its base, because the grease of your fingers makes it burn out early.",
                ),
                place: Some("headlights"),
            },
            Step {
                text: Cow::Borrowed("Put the socket back, turn it to the right and test the light before you close everything."),
                place: Some("headlights"),
            },
        ]),
        careful: Cow::Borrowed(&[
            Cow::Borrowed("Xenon headlights run on thousands of volts. Leave them to a shop."),
            Cow::Borrowed("A stronger bulb than the manual names can melt the light and blind others."),
            Cow::Borrowed("A halogen bulb is under pressure and can burst. Don’t drop or scratch it, and wear safety glasses."),
        ]),
        signs: Cow::Borrowed(&[
            "A light stays dark when you walk around the car",
            "The turn signal clicks twice as fast as usual",
            "A message says that a light is out",
        ]),
        places: Cow::Borrowed(&["headlights", "taillights"]),
        every: None,
        drives: None,
        bodies: None,
    },
    Job {
        id: "key-battery",
        group: JobGroup::Electrical,
        name: "Replace the key battery",
        done: "Key battery replaced",
        short: "Key battery",
        words: &["key fob", "fob battery", "remote", "smart key", "cr2032", "cr2025"],
        why: "The small battery in the key lasts a few years. When it is empty, the buttons stop working, and you have to open the car with the metal key.",
        effort: Effort::Easy,
        needs: &["A new battery with the same number as the old one, often CR2032", "A coin or a small flat screwdriver"],
        steps: Cow::Borrowed(&[
            Step {
                text: Cow::Borrowed("Pull out the metal key if there is one, and open the case at its slot with the coin. The owner’s manual shows where."),
                place: None,
            },
            Step { text: Cow::Borrowed("Read the number on the old battery, and note which side faces up."), place: None },
            Step { text: Cow::Borrowed("Push the old battery out, and put the new one in the same way around. Hold it by the edge."), place: None },
            Step { text: Cow::Borrowed("Press the case together until it clicks, and try every button."), place: None },
        ]),
        careful: Cow::Borrowed(&[Cow::Borrowed(
            "A small battery can kill a child who swallows it. Put the old one out of reach at once. If a child swallows one, go straight to an emergency room.",
        )]),
        signs: Cow::Borrowed(&[
            "You have to get closer to the car than you used to",
            "The car says that the key battery is low",
            "The buttons only work after several tries",
        ]),
        places: Cow::Borrowed(&[]),
        every: None,
        drives: None,
        bodies: None,
    },
    Job {
        id: "software",
        group: JobGroup::Electrical,
        name: "Have the software updated",
        done: "Software updated",
        short: "Software update",
        words: &["reflash", "reprogram", "flash", "module programming", "pcm", "ecm", "tcm", "ecu", "tsb", "ota"],
        why: "Makers fix faults in the car’s computers with new software, sometimes for free.",
        effort: Effort::Shop,
        needs: &[],
        steps: Cow::Borrowed(&[]),
        careful: Cow::Borrowed(&[
            Cow::Borrowed("Ask the dealer whether a recall or the warranty covers the update."),
            Cow::Borrowed("Ask what it changes. Stored settings can get lost."),
            Cow::Borrowed("Some newer cars load updates by themselves. Leave the car parked until it is finished."),
        ]),
        signs: Cow::Borrowed(&[
            "A dealer or a letter from the maker tells you about an update",
            "A fault comes back although the parts are fine",
            "The screen, the phone connection or a driving assistant acts up",
        ]),
        places: Cow::Borrowed(&["engine-computer"]),
        every: None,
        drives: None,
        bodies: None,
    },
    // Body and comfort
    Job {
        id: "wipers",
        group: JobGroup::Body,
        name: "Replace the wiper blades",
        done: "Wiper blades replaced",
        short: "Wiper blades",
        words: &["windshield wipers", "wiper inserts", "refills", "rear wiper"],
        why: "Sun and frost make the rubber hard, and then it smears just when you need to see.",
        effort: Effort::Easy,
        needs: &["New blades of the right length", "A towel"],
        steps: Cow::Borrowed(&[
            Step {
                text: Cow::Borrowed("Look up the lengths in the owner’s manual or measure the old blades. The two sides often differ."),
                place: Some("wipers"),
            },
            Step {
                text: Cow::Borrowed(
                    "Switch the car off. In some cars the wipers have to be moved to a service position first, as the owner’s manual shows. Lift the arm off the glass and lay the folded towel under it.",
                ),
                place: Some("wipers"),
            },
            Step { text: Cow::Borrowed("Take a photo of how the old blade is attached. Press the small tab and slide it off."), place: Some("wipers") },
            Step {
                text: Cow::Borrowed("Slide the new blade on until it clicks, and lower the arm gently. Do the other side and the rear wiper the same way."),
                place: Some("wipers"),
            },
            Step { text: Cow::Borrowed("Spray the windshield and let the wipers run. They should wipe without streaks or noise."), place: Some("wipers") },
        ]),
        careful: Cow::Borrowed(&[Cow::Borrowed("The arm has a strong spring. If it snaps back without a blade, it can crack the windshield.")]),
        signs: Cow::Borrowed(&["It leaves streaks or skips", "It squeaks or chatters", "The rubber is hard or torn"]),
        places: Cow::Borrowed(&["wipers"]),
        every: Some(Interval { km: None, months: Some(12.0) }),
        drives: None,
        bodies: None,
    },
    Job {
        id: "hinges",
        group: JobGroup::Body,
        name: "Grease the hinges and locks",
        done: "Hinges and locks greased",
        short: "Hinges and locks",
        words: &["lubricate", "lube", "door hinge", "hood latch", "lock cylinder", "weatherstrip", "squeak"],
        why: "A little grease keeps doors, hood and locks from squeaking, rusting and sticking.",
        effort: Effort::Easy,
        needs: &["White lithium grease", "Silicone spray for the rubber", "Dry lubricant for the locks", "Rags"],
        steps: Cow::Borrowed(&[
            Step { text: Cow::Borrowed("Wipe dirt and old grease off the hinges and latches of the doors, the hood and the trunk."), place: None },
            Step {
                text: Cow::Borrowed("Put a little grease on the moving parts. Open and close each one a few times and wipe off what is too much."),
                place: None,
            },
            Step {
                text: Cow::Borrowed(
                    "Check the second catch of the hood. It has to spring back by itself, because it keeps the hood from flying open while you drive.",
                ),
                place: None,
            },
            Step {
                text: Cow::Borrowed(
                    "Spray a little dry lubricant into the keyholes and turn the key a few times. A lock that is never used sticks on the day the key battery is empty.",
                ),
                place: None,
            },
            Step { text: Cow::Borrowed("Wipe the rubber seals of the doors with silicone. It keeps them soft, and they don’t freeze shut."), place: None },
        ]),
        careful: Cow::Borrowed(&[
            Cow::Borrowed("Keep grease and spray away from the brakes, and from the seat belts and their buckles."),
            Cow::Borrowed("Pull at the hood before you drive. It has to be latched."),
        ]),
        signs: Cow::Borrowed(&["A door squeaks or sticks", "The key is hard to turn", "The hood doesn’t catch at the first try"]),
        places: Cow::Borrowed(&[]),
        every: Some(Interval { km: None, months: Some(12.0) }),
        drives: None,
        bodies: None,
    },
    Job {
        id: "underbody",
        group: JobGroup::Body,
        name: "Rinse the underbody",
        done: "Underbody rinsed",
        short: "Underbody rinse",
        words: &["undercarriage wash", "underbody flush", "road salt", "rust", "undercoating", "rustproofing"],
        why: "Road salt sticks under the car and eats brake lines, exhaust and frame.",
        effort: Effort::Easy,
        needs: &["A garden hose with a flat sprinkler, or a car wash that rinses the underbody"],
        steps: Cow::Borrowed(&[
            Step { text: Cow::Borrowed("Choose a day above freezing, so that the doors and brakes don’t freeze."), place: None },
            Step {
                text: Cow::Borrowed(
                    "Drive through a car wash that rinses the underbody, or lay the sprinkler under the car and let it run for a few minutes on each side.",
                ),
                place: None,
            },
            Step { text: Cow::Borrowed("Rinse the wheel wells and the edges where mud collects, with plain water."), place: None },
            Step { text: Cow::Borrowed("Drive a few miles and brake gently a few times, so that the brakes dry."), place: None },
            Step {
                text: Cow::Borrowed("Where the roads are salted, do it every few weeks in winter, and once more in spring when the last salt is gone."),
                place: None,
            },
        ]),
        careful: Cow::Borrowed(&[
            Cow::Borrowed("The jet of a pressure washer damages cables, rubber boots and seals. Keep it away from them."),
            Cow::Borrowed("Never get under a car that only a jack holds up."),
        ]),
        signs: Cow::Borrowed(&[
            "Salt or dried mud sticks under the car",
            "Winter is over, and the rain has washed the last salt off the roads",
            "You drove on a beach or through salt water",
        ]),
        places: Cow::Borrowed(&[]),
        every: Some(Interval { km: None, months: Some(12.0) }),
        drives: None,
        bodies: None,
    },
    Job {
        id: "air-conditioning",
        group: JobGroup::Body,
        name: "Have the air conditioning serviced",
        done: "Air conditioning serviced",
        short: "Air conditioning",
        words: &["a/c recharge", "a/c service", "evac and recharge", "freon", "refrigerant", "r-134a", "r-1234yf", "compressor", "condenser"],
        why: "It cools the car and keeps the windows clear. When it cools less, refrigerant has usually leaked out.",
        effort: Effort::Shop,
        needs: &[],
        steps: Cow::Borrowed(&[]),
        careful: Cow::Borrowed(&[
            Cow::Borrowed("Ask the shop to find the leak first. Otherwise the new refrigerant leaks out again."),
            Cow::Borrowed("Refrigerant freezes skin and eyes and harms the climate. Shops need a certificate and a machine that catches it."),
            Cow::Borrowed(
                "A can from the store can overfill the system and ruin the compressor. In a hybrid or electric car, its oil can even cause an electric shock.",
            ),
        ]),
        signs: Cow::Borrowed(&[
            "It doesn’t cool as well as last summer",
            "It is cold only while you drive",
            "It clicks on and off every few seconds",
            "The windows stay foggy",
        ]),
        places: Cow::Borrowed(&["air-conditioning"]),
        every: None,
        drives: None,
        bodies: None,
    },
    // Paperwork
    Job {
        id: "registration",
        group: JobGroup::Papers,
        name: "Renew the registration",
        done: "Registration renewed",
        short: "Registration",
        words: &["tags", "plates", "license plate", "dmv", "sticker", "renewal"],
        why: "Driving with an expired registration can cost a fine.",
        effort: Effort::Easy,
        needs: &[],
        steps: Cow::Borrowed(&[
            Step { text: Cow::Borrowed("Find the end date on the registration card, on the sticker or in the letter from your state."), place: None },
            Step {
                text: Cow::Borrowed("Check what your state wants to see first. It may be an inspection, an emissions test or proof of insurance."),
                place: None,
            },
            Step { text: Cow::Borrowed("Renew it on your state’s website, by mail or at the office, and pay the fee."), place: None },
            Step { text: Cow::Borrowed("Keep the new card in the car. If a sticker comes with it, the letter says where it goes."), place: None },
        ]),
        careful: Cow::Borrowed(&[Cow::Borrowed(
            "Some websites look official and charge extra for the same form. The address of the real one usually ends in .gov.",
        )]),
        signs: Cow::Borrowed(&["The month and year on the sticker or the registration card", "You moved to another state"]),
        places: Cow::Borrowed(&[]),
        every: None,
        drives: None,
        bodies: None,
    },
    Job {
        id: "inspection",
        group: JobGroup::Papers,
        name: "Get the inspection or emissions test",
        done: "Inspection or emissions test passed",
        short: "State inspection",
        words: &["smog check", "smog", "emissions", "e-check", "safety inspection", "obd test", "sticker"],
        why: "Many states test now and then whether a car is safe and clean. Without the test you can get a fine, and often you can’t renew the registration.",
        effort: Effort::Easy,
        needs: &[],
        steps: Cow::Borrowed(&[
            Step { text: Cow::Borrowed("Look up on your state’s website whether your car needs a test, how often and where."), place: None },
            Step { text: Cow::Borrowed("Run a check-up a week or two before. With the check engine light on, a car fails the emissions test."), place: None },
            Step {
                text: Cow::Borrowed(
                    "If codes were erased or the battery was disconnected, drive normally for a week or two first. The car has to finish its self-tests before the station can measure.",
                ),
                place: None,
            },
            Step {
                text: Cow::Borrowed("Check the lights, the wipers, the horn, the tires and the seat belts. A safety inspection looks at all of them."),
                place: None,
            },
            Step { text: Cow::Borrowed("Take the registration card and the proof of insurance with you."), place: None },
        ]),
        careful: Cow::Borrowed(&[Cow::Borrowed(
            "Erasing the codes right before the test doesn’t help. The station sees that the self-tests are not finished.",
        )]),
        signs: Cow::Borrowed(&[
            "The month on the inspection sticker",
            "The renewal notice for the registration asks for it",
            "You moved here from another state",
        ]),
        places: Cow::Borrowed(&[]),
        every: None,
        drives: None,
        bodies: None,
    },
    Job {
        id: "insurance",
        group: JobGroup::Papers,
        name: "Renew the insurance",
        done: "Insurance renewed",
        short: "Insurance",
        words: &["policy", "liability", "premium", "coverage", "full coverage", "comprehensive", "collision"],
        why: "Almost every state requires insurance, and a crash without it can cost more than the car.",
        effort: Effort::Easy,
        needs: &[],
        steps: Cow::Borrowed(&[
            Step { text: Cow::Borrowed("Look at the end date of the policy. Most run for six or twelve months."), place: None },
            Step {
                text: Cow::Borrowed("Get offers from two or three other companies for the same coverage. Prices for the same car differ a lot."),
                place: None,
            },
            Step { text: Cow::Borrowed("Tell the company how many miles you drive now and who drives the car, because both change the price."), place: None },
            Step { text: Cow::Borrowed("Keep the new insurance card in the car or on your phone."), place: None },
        ]),
        careful: Cow::Borrowed(&[Cow::Borrowed(
            "Start the new policy before the old one ends. Even one day without insurance can cost a fine and raise the price.",
        )]),
        signs: Cow::Borrowed(&["The end date on the insurance card", "You moved, drive less than before or added a driver"]),
        places: Cow::Borrowed(&[]),
        every: None,
        drives: None,
        bodies: None,
    },
    Job {
        id: "recall",
        group: JobGroup::Papers,
        name: "Look for recalls and get them fixed",
        done: "Recalls taken care of",
        short: "Recalls",
        words: &["safety recall", "open recall", "recall repair", "nhtsa", "campaign", "service campaign", "takata"],
        why: "A recall means that the maker has to fix a safety problem. The repair is free, even if you bought the car used.",
        effort: Effort::Easy,
        needs: &[],
        steps: Cow::Borrowed(&[
            Step {
                text: Cow::Borrowed(
                    "Find the VIN, the 17-character number of the car. It is on the registration card and at the lower edge of the windshield on the driver’s side.",
                ),
                place: None,
            },
            Step {
                text: Cow::Borrowed(
                    "Enter it at nhtsa.gov/recalls. The page shows the open recalls of this car, but not those older than 15 years. For an older car, ask a dealer too.",
                ),
                place: None,
            },
            Step {
                text: Cow::Borrowed(
                    "Call any dealer of the brand, tell them the recall number and make an appointment. If the brand no longer exists, a sister brand does it, such as Chevrolet for a Pontiac. Ask whether they have the part.",
                ),
                place: None,
            },
            Step { text: Cow::Borrowed("Keep the paper from the repair with the car’s other papers."), place: None },
        ]),
        careful: Cow::Borrowed(&[
            Cow::Borrowed(
                "Some recalls say not to drive the car or to park it outside. Follow that from the first day, and ask the dealer to pick the car up.",
            ),
            Cow::Borrowed("If the car was first sold more than 15 years before the recall, the maker doesn’t have to pay. Ask the dealer before the repair."),
        ]),
        signs: Cow::Borrowed(&[
            "A letter from the maker arrives",
            "Half a year has passed since you last looked",
            "You bought the car used, so the letters went to someone else",
        ]),
        places: Cow::Borrowed(&[]),
        every: None,
        drives: None,
        bodies: None,
    },
];
bridge! {"JOBS"=>|g|{let mut all=serde_json::Map::new();for one in JOBS{let mut value=say(one)?;if let Some(fields)=value.as_object_mut(){fields.remove("id");}all.insert(one.id.into(),value);}say(all)},}
