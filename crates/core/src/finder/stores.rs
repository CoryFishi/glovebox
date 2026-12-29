/// Where to buy parts. Glovebox only opens the store's own search in the browser. It asks for no prices itself.
#[serde_with::skip_serializing_none]
#[derive(Clone, Copy, Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Store {
    pub id: &'static str,
    /// 'RockAuto'
    pub name: &'static str,
    /// What it is good for, in a few words: 'Large choice, ships to your door'.
    pub what: &'static str,
    /// What to do there first, so that it shows only what fits.
    pub tip: Option<&'static str>,
    /// Of which country its shelves are: 'US'. Missing if it ships almost everywhere.
    pub country: Option<&'static str>,
    /// Only for cars of these makes, in lower case.
    pub makes: Option<&'static [&'static str]>,
    /// The address of its search, with the car and the part filled in as far as the store can take them. `null` if it has nothing for this.
    #[serde(serialize_with = "serialize_link")]
    pub link: fn(&Wanted) -> Option<String>,
}
fn serialize_link<S: serde::Serializer>(_: &fn(&Wanted) -> Option<String>, s: S) -> Result<S::Ok, S::Error> {
    s.collect_map([("$fn", true)])
}
pub static STORES: &[Store] = &[
    Store {
        id: "discount-tire",
        name: "Discount Tire",
        what: "Tires, put on at one of its shops",
        tip: Some("Compare the size with the label on the driver’s door."),
        country: Some("US"),
        makes: None,
        link: discount_tire,
    },
    Store {
        id: "rockauto",
        name: "RockAuto",
        what: "Large catalog sorted by car, ships to your door",
        tip: None,
        country: None,
        makes: None,
        link: link_rockauto,
    },
    Store {
        id: "autozone",
        name: "AutoZone",
        what: "Pick it up today at a store near you",
        tip: Some("If it asks for your car, choose it. Then it shows only what fits."),
        country: Some("US"),
        makes: None,
        link: link_autozone,
    },
    Store {
        id: "oreilly",
        name: "O’Reilly Auto Parts",
        what: "Pick it up today at a store near you",
        tip: Some("Choose your car there, so that it shows only what fits."),
        country: Some("US"),
        makes: None,
        link: oreilly,
    },
    Store {
        id: "napa",
        name: "NAPA",
        what: "Pick it up today at a store near you",
        tip: Some("Choose your car there, so that it shows only what fits."),
        country: Some("US"),
        makes: None,
        link: napa,
    },
    Store {
        id: "amazon",
        name: "Amazon",
        what: "Many brands, ships to your door",
        tip: Some("Let it filter the results by your vehicle. Otherwise it shows parts for other cars too."),
        country: Some("US"),
        makes: None,
        link: amazon,
    },
    Store {
        id: "ebay",
        name: "eBay",
        what: "New and used, also for old and rare cars",
        tip: Some("Each offer has a list of the cars it fits. Look for your year and engine."),
        country: None,
        makes: None,
        link: ebay,
    },
    Store {
        id: "gm-parts",
        name: "GM Parts",
        what: "Original parts, from a GM dealer",
        tip: Some("Choose your car there, so that it shows only what fits."),
        country: Some("US"),
        makes: Some(&["buick", "cadillac", "chevrolet", "chevy", "gmc", "hummer", "oldsmobile", "pontiac", "saturn"]),
        link: gm_parts,
    },
    Store {
        id: "honda-parts",
        name: "HondaPartsNow",
        what: "Original Honda parts, shipped to your door",
        tip: None,
        country: Some("US"),
        makes: Some(&["honda"]),
        link: honda_parts,
    },
    Store {
        id: "hollander",
        name: "Hollander",
        what: "Used parts from junkyards, sorted by car",
        tip: None,
        country: Some("US"),
        makes: None,
        link: link_hollander,
    },
];
fn full(id: &str) -> Option<&'static str> {
    match id {
        "chevy" => Some("Chevrolet"),
        "vw" => Some("Volkswagen"),
        "mercedes" => Some("Mercedes-Benz"),
        _ => None,
    }
}
/// The group, the kind of part and its number in the catalog of RockAuto. It has nothing for what is missing here.
fn rockauto(id: &str) -> Option<&'static str> {
    match id {
        "oil-filter" => Some("engine,oil+filter,5340"),
        "drain-washer" => Some("engine,oil+drain+plug+gasket,5428"),
        "coolant" => Some("cooling+system,coolant+/+antifreeze,11393"),
        "brake-fluid" => Some("brake+&+wheel+hub,brake+fluid,11389"),
        "transmission-fluid" => Some("transmission-automatic,transmission+fluid,11387"),
        "steering-fluid" => Some("steering,power+steering+fluid,11395"),
        "axle-fluid" => Some("drivetrain,gear+oil,11394"),
        "transfer-fluid" => Some("drivetrain,transfer+case+fluid,14226"),
        "air-filter" => Some("fuel+&+air,air+filter,6192"),
        "cabin-filter" => Some("heat+&+air+conditioning,cabin+air+filter,6832"),
        "fuel-filter" => Some("fuel+&+air,fuel+filter,6200"),
        "spark-plugs" => Some("ignition,spark+plug,7212"),
        "ignition-coil" => Some("ignition,ignition+coil,7060"),
        "drive-belt" => Some("belt+drive,belt,8900"),
        "belt-tensioner" => Some("belt+drive,belt+tensioner,11659"),
        "timing-belt" => Some("engine,timing+belt,5716"),
        "crank-sensor" => Some("ignition,crankshaft+position+sensor,7196"),
        "cam-sensor" => Some("ignition,camshaft+position+sensor,7192"),
        "valve-timing-solenoid" => Some("engine,variable+valve+timing+(vvt)+solenoid+/+actuator,12910"),
        "knock-sensor" => Some("exhaust+&+emission,knock+/+detonation+sensor,5108"),
        "oil-sensor" => Some("electrical-switch+&+relay,oil+pressure+sender+/+switch,4588"),
        "air-flow-sensor" => Some("exhaust+&+emission,mass+air+flow+(maf)+sensor,5128"),
        "throttle-body" => Some("fuel+&+air,throttle+body,6472"),
        "intake-gasket" => Some("engine,intake+manifold+gasket,5424"),
        "pressure-sensor" => Some("exhaust+&+emission,manifold+pressure+(map)+sensor,11207"),
        "gas-cap" => Some("fuel+&+air,fuel+tank+cap,5900"),
        "fuel-pump" => Some("fuel+&+air,fuel+pump+&+housing+assembly,10147"),
        "fuel-injector" => Some("fuel+&+air,fuel+injector,6224"),
        "purge-valve" => Some("exhaust+&+emission,vapor+canister+purge+valve+/+solenoid,4936"),
        "vapor-canister" => Some("exhaust+&+emission,vapor+canister,5180"),
        "front-oxygen-sensor" => Some("exhaust+&+emission,oxygen+(o2)+sensor,5132"),
        "rear-oxygen-sensor" => Some("exhaust+&+emission,oxygen+(o2)+sensor,5132"),
        "catalytic-converter" => Some("exhaust+&+emission,catalytic+converter,5808"),
        "muffler" => Some("exhaust+&+emission,muffler,5872"),
        "recirculation-valve" => Some("exhaust+&+emission,egr+valve,4968"),
        "thermostat" => Some("cooling+system,thermostat,2200"),
        "coolant-sensor" => Some("cooling+system,temperature+sender+/+sensor,4748"),
        "water-pump" => Some("cooling+system,water+pump,2208"),
        "radiator" => Some("cooling+system,radiator,2172"),
        "radiator-hose" => Some("cooling+system,radiator+hose,10068"),
        "coolant-tank" => Some("cooling+system,coolant+reservoir,10457"),
        "cooling-fan" => Some("cooling+system,radiator+fan+assembly,2181"),
        "battery" => Some("electrical,battery,2476"),
        "battery-terminals" => Some("electrical,battery+terminal,154"),
        "alternator" => Some("electrical,alternator+/+generator,2412"),
        "starter" => Some("electrical,starter+motor,4152"),
        "fuses" => Some("electrical,fuse,2676"),
        "headlight-bulb" => Some("electrical-bulb+&+socket,headlamp+bulb,11701"),
        "front-signal-bulb" => Some("electrical-bulb+&+socket,turn+signal+lamp+bulb,13675"),
        "taillight-bulb" => Some("electrical-bulb+&+socket,tail+lamp+bulb,13662"),
        "side-marker-bulb" => Some("electrical-bulb+&+socket,side+marker+light+bulb,13676"),
        "plate-bulb" => Some("electrical-bulb+&+socket,license+plate+lamp+bulb,13661"),
        "front-pads" => Some("brake+&+wheel+hub,brake+pad,1684"),
        "front-rotors" => Some("brake+&+wheel+hub,rotor,1896"),
        "rear-pads" => Some("brake+&+wheel+hub,brake+pad,1684"),
        "rear-rotors" => Some("brake+&+wheel+hub,rotor,1896"),
        "brake-caliper" => Some("brake+&+wheel+hub,caliper,1704"),
        "tire-sensor" => Some("wheel,tire+pressure+monitoring+system+(tpms)+sensor,12036"),
        "wheel-nuts" => Some("wheel,lug+nut,7676"),
        "wheel-speed-sensor" => Some("brake+&+wheel+hub,abs+wheel+speed+sensor,1912"),
        "wheel-bearing" => Some("brake+&+wheel+hub,wheel+bearing+&+hub,1636"),
        "front-struts" => Some("suspension,shock+/+strut,7556"),
        "rear-shocks" => Some("suspension,shock+/+strut,7556"),
        "stabilizer-links" => Some("suspension,sway+bar+link,7580"),
        "control-arm" => Some("suspension,control+arm,10401"),
        "tie-rod-end" => Some("steering,tie+rod+end,7428"),
        "cv-axle" => Some("drivetrain,cv+axle,2288"),
        "wiper-blades" => Some("wiper+&+washer,wiper+blade,8852"),
        "rear-wiper" => Some("wiper+&+washer,wiper+blade,8852"),
        "washer-pump" => Some("wiper+&+washer,washer+pump,8840"),
        _ => None,
    }
}
/// Its numbers for the cars that have a manual here. Any other car opens one step earlier, at the choice of its engine.
fn rockauto_engines(id: &str) -> Option<&'static str> {
    match id {
        "2008 pontiac torrent 3.4" => Some("3.4l+v6,1441011"),
        "2008 pontiac torrent 3.6" => Some("3.6l+v6,1441015"),
        "2026 honda civic hybrid" => Some("2.0l+l4+electric/gas,3459115"),
        _ => None,
    }
}
/// Its pages that already show only what fits a car.
fn autozone(id: &str) -> Option<&'static str> {
    match id {
        "oil-filter" => Some("filters-and-pcv/oil-filter"),
        "air-filter" => Some("filters-and-pcv/air-filter"),
        "cabin-filter" => Some("filters-and-pcv/cabin-air-filter"),
        "ignition-coil" => Some("ignition-tune-up-and-routine-maintenance/ignition-coil"),
        "drive-belt" => Some("cooling-heating-and-climate-control/belt"),
        "front-oxygen-sensor" => Some("engine-management/oxygen-sensor"),
        "rear-oxygen-sensor" => Some("engine-management/oxygen-sensor"),
        "thermostat" => Some("cooling-heating-and-climate-control/thermostat"),
        "water-pump" => Some("cooling-heating-and-climate-control/water-pump"),
        "cooling-fan" => Some("cooling-heating-and-climate-control/radiator-fan-assembly"),
        "battery" => Some("batteries-starting-and-charging/battery"),
        "alternator" => Some("batteries-starting-and-charging/alternator"),
        "starter" => Some("batteries-starting-and-charging/starter"),
        "front-pads" => Some("brakes-and-traction-control/brake-pads"),
        "front-rotors" => Some("brakes-and-traction-control/brake-rotor"),
        "rear-pads" => Some("brakes-and-traction-control/brake-pads"),
        "rear-rotors" => Some("brakes-and-traction-control/brake-rotor"),
        "wheel-bearing" => Some("suspension-steering-tire-and-wheel/wheel-bearing-hub-assembly-front"),
        "front-struts" => Some("suspension-steering-tire-and-wheel/shock-strut"),
        "rear-shocks" => Some("suspension-steering-tire-and-wheel/shock-strut-rear"),
        "stabilizer-links" => Some("suspension-steering-tire-and-wheel/sway-bar-link"),
        "control-arm" => Some("suspension-steering-tire-and-wheel/control-arms"),
        "tie-rod-end" => Some("suspension-steering-tire-and-wheel/tie-rod-end"),
        "cv-axle" => Some("drivetrain/cv-axle"),
        "wiper-blades" => Some("ignition-tune-up-and-routine-maintenance/wiper-blade-windshield"),
        _ => None,
    }
}
/// Its pages for one kind of part and one car. Hybrids are models of their own there.
fn honda(id: &str) -> Option<&'static str> {
    match id {
        "oil-filter" => Some("oil_filter"),
        "drain-washer" => Some("drain_plug_washer"),
        "air-filter" => Some("air_filter"),
        "cabin-filter" => Some("cabin_air_filter"),
        "spark-plugs" => Some("spark_plug"),
        "ignition-coil" => Some("ignition_coil"),
        "battery" => Some("car_batteries"),
        "coolant-sensor" => Some("coolant_temperature_sensor"),
        "front-pads" => Some("brake_pad_set"),
        "rear-pads" => Some("brake_pad_set"),
        "brake-caliper" => Some("brake_caliper"),
        "wheel-bearing" => Some("wheel_bearing"),
        "control-arm" => Some("control_arm"),
        "cv-axle" => Some("axle_shaft"),
        "wiper-blades" => Some("wiper_blade"),
        "rear-wiper" => Some("wiper_blade"),
        _ => None,
    }
}
/// Only what is worth buying used. Brakes, belts, hoses, struts and whatever else wears out stay off this list.
fn hollander(id: &str) -> Option<&'static str> {
    match id {
        "air-flow-sensor" => Some("air-and-fuel/336-air-flow-meter"),
        "throttle-body" => Some("air-and-fuel/337-throttle-body"),
        "fuel-pump" => Some("air-and-fuel/323-fuel-pump"),
        "vapor-canister" => Some("air-and-fuel/375-fuel-vapor-canister"),
        "recirculation-valve" => Some("engine-accessories/608-egr"),
        "ignition-coil" => Some("engine-accessories/610-coil-ignitor"),
        "radiator" => Some("cooling-and-heating/675-radiator"),
        "coolant-tank" => Some("cooling-and-heating/671-coolant-reservoir"),
        "cooling-fan" => Some("cooling-and-heating/674-radiator-fan-motor"),
        "alternator" => Some("electrical/601-alternator"),
        "starter" => Some("engine-accessories/604-starter-motor"),
        "control-arm" => Some("suspension-steering/512-lower-control-arm-front"),
        "cv-axle" => Some("axle/447-axle-shaft"),
        "washer-pump" => Some("front-body/622-windshield-washer-motor"),
        _ => None,
    }
}
use crate::js::text::{slice, trim, without_accents};

/// What goes into the address. Nothing else about the car or its owner ever does.
#[derive(Default)]
pub struct Wanted<'a> {
    /// A model without a make can be a nickname, so it stays out of every address.
    pub year: Option<&'a str>,
    pub make: Option<&'a str>,
    pub model: Option<&'a str>,
    /// '3.4-liter V6'
    pub engine: Option<&'a str>,
    /// 'Oil filter', or what the owner typed.
    pub part: &'a str,
    /// With it, some stores open the right shelf instead of a search.
    pub supply: Option<&'a str>,
    /// 'ACDelco PF47', if it is known what fits.
    pub fits: Option<&'a str>,
}
/// Without the characters that break an address, and not endlessly long.
fn clean(text: &str) -> String {
    let text = re!(r"\p{C}", "gu").replace(slice(text, 0, Some(80)), " ");
    re!(r"\s+", "g").replace(trim(&text), " ").into_owned()
}
fn encode(text: &str) -> String {
    use std::fmt::Write;
    let mut out = String::new();
    for b in text.bytes() {
        if b.is_ascii_alphanumeric() || b"-_.!~*'()".contains(&b) {
            out.push(b as char)
        } else {
            let _ = write!(out, "%{b:02X}");
        }
    }
    out
}
fn asked(words: &[&str]) -> String {
    encode(&words.iter().map(|s| clean(s)).filter(|s| !s.is_empty()).collect::<Vec<_>>().join(" "))
}
/// One piece of a path: 'Silverado 1500' as 'silverado-1500'
fn piece(text: &str, gap: &str) -> String {
    without_accents(&clean(text)).to_lowercase().split(' ').map(encode).collect::<Vec<_>>().join(gap)
}
fn path(text: &str) -> String {
    piece(text, "-")
}
/// The car as the stores know it, or None if its name doesn't say enough.
fn known<'a>(w: &Wanted<'a>) -> Option<(&'a str, &'a str, String)> {
    let (year, make, model) = (w.year?, w.make?, w.model?);
    if year.is_empty() || make.is_empty() || model.is_empty() {
        return None;
    }
    // Most stores have a hybrid as one of the engines of the plain model.
    Some((year, full(&make.to_lowercase()).unwrap_or(make), re!(r" hybrid$", "i").replace(&clean(model), "").into_owned()))
}
fn in_words(w: &Wanted) -> String {
    match (w.make, w.model) {
        (Some(make), Some(model)) if !make.is_empty() && !model.is_empty() => format!("{} {make} {model}", w.year.unwrap_or_default()),
        _ => String::new(),
    }
}
/// 'PF47' out of 'ACDelco PF47'. Oil grades and lengths are no numbers to look for.
fn number_in(w: &Wanted) -> Option<String> {
    Some(re!(r"(?:^| )((?=.*\d.*\d)(?!\d+W)[A-Z\d][A-Z\d-]{2,})$").exec(&clean(w.fits?))?.or(1).into())
}

fn discount_tire(w: &Wanted) -> Option<String> {
    if w.supply != Some("tires") {
        return None;
    }
    if let Some(m) = re!(r"(\d{3})\/(\d{2}) ?Z?R(\d{2})", "i").exec(w.fits.unwrap_or_default()) {
        return Some(format!("https://www.discounttire.com/fitmentresult/tires/size/{}-{}-{}", m.or(1), m.or(2), m.or(3)));
    }
    let (year, make, model) = known(w)?;
    Some(format!("https://www.discounttire.com/vehicle-tires/{}/{}/{}", path(make), path(&model), path(year)))
}
fn link_rockauto(w: &Wanted) -> Option<String> {
    let shelf = w.supply.and_then(rockauto);
    if w.supply.is_some() && shelf.is_none() {
        return None;
    }
    if let Some(n) = number_in(w) {
        return Some(format!("https://www.rockauto.com/en/partsearch/?partnum={}", encode(&n)));
    }
    let (year, make, model) = known(w)?;
    let size = re!(r"\d\.\d").exec(w.engine.unwrap_or_default()).map_or("", |m| m.or(0));
    let engine = rockauto_engines(&trim(&format!("{} {size}", in_words(w))).to_lowercase());
    let page = format!("https://www.rockauto.com/en/catalog/{},{},{}", piece(make, "+"), path(year), piece(&model, "+"));
    Some(match (engine, shelf) {
        (Some(e), Some(s)) => format!("{page},{e},{s}"),
        _ => page,
    })
}
fn link_autozone(w: &Wanted) -> Option<String> {
    if w.supply == Some("tires") {
        return None;
    }
    // It writes F-150 as 'f150' and CR-V as 'crv' or 'cr-v', so only plain names are sure to be right.
    if let (Some((year, make, model)), Some(shelf)) = (known(w), w.supply.and_then(autozone))
        && re!(r"^[a-z]+$", "i").test(&model)
    {
        return Some(format!("https://www.autozone.com/{shelf}/{}/{}/{}", path(make), path(&model), path(year)));
    }
    Some(format!("https://www.autozone.com/searchresult?searchText={}", asked(&[&in_words(w), w.part])))
}
fn oreilly(w: &Wanted) -> Option<String> {
    (w.supply != Some("tires")).then(|| format!("https://www.oreillyauto.com/search?q={}", asked(&[&in_words(w), w.part])))
}
// It finds less with every word more, so it gets only the part.
fn napa(w: &Wanted) -> Option<String> {
    (w.supply != Some("tires")).then(|| format!("https://www.napaonline.com/en/search?text={}&referer=v2", asked(&[w.part])))
}
fn search(w: &Wanted) -> String {
    match w.fits {
        Some(f) if !f.is_empty() => asked(&[f]),
        _ => asked(&[&in_words(w), w.part]),
    }
}
fn amazon(w: &Wanted) -> Option<String> {
    Some(format!("https://www.amazon.com/s?k={}&i=automotive", search(w)))
}
fn ebay(w: &Wanted) -> Option<String> {
    Some(format!("https://www.ebay.com/sch/6028/i.html?_nkw={}", search(w)))
}
fn gm_parts(w: &Wanted) -> Option<String> {
    (w.supply != Some("tires")).then(|| format!("https://parts.gmparts.com/search?query={}", asked(&[number_in(w).as_deref().unwrap_or(w.part)])))
}
fn honda_parts(w: &Wanted) -> Option<String> {
    let shelf = honda(w.supply?)?;
    let (year, make, model) = (w.year?, w.make?, w.model?);
    if year.is_empty() || make.is_empty() || model.is_empty() {
        return None;
    }
    Some(format!("https://www.hondapartsnow.com/oem-{}-{}-{}-{shelf}.html", path(year), path(make), piece(&model.replace('-', " "), "_")))
}
fn link_hollander(w: &Wanted) -> Option<String> {
    let (year, make, model) = known(w)?;
    let shelf = hollander(w.supply?)?;
    Some(format!("https://www.hollanderparts.com/used-auto-parts/{}/{}/{}/{shelf}", path(year), path(make), path(&model)))
}

#[test]
fn store_addresses() {
    let w = Wanted { make: Some("Chevy"), model: Some("Cañon Hybrid"), year: Some("2020"), part: "Oil & filter", ..Default::default() };
    assert_eq!(link_rockauto(&w).as_deref(), Some("https://www.rockauto.com/en/catalog/chevrolet,2020,canon"));
    assert_eq!(napa(&w).as_deref(), Some("https://www.napaonline.com/en/search?text=Oil%20%26%20filter&referer=v2"));
    assert!(discount_tire(&w).is_none());
}
bridge! {
    "STORES" => |g| say(STORES),
    "linkTo" => |g| {
        let (id, wanted): (String, serde_json::Value) = (g.get(0)?, g.get(1)?);
        let (car, text) = (&wanted["car"], |name: &str| wanted[name].as_str());
        let wanted = Wanted {
            year: car["year"].as_str(),
            make: car["make"].as_str(),
            model: car["model"].as_str(),
            engine: text("engine"),
            part: text("part").unwrap_or_default(),
            supply: text("supply"),
            fits: text("fits"),
        };
        say(STORES.iter().find(|store| store.id == id).and_then(|store| (store.link)(&wanted)))
    },
}
