use crate::js::text;
use indexmap::IndexMap;
use std::sync::LazyLock;
/// The most common cars in North America: to know a name again that a paper has misread or cut off, and to suggest it to somebody who types.
pub static MODELS: LazyLock<IndexMap<&str, &str>> = LazyLock::new(|| {
    IndexMap::from([
        ("Acura", "ILX,Integra,MDX,RDX,RLX,RSX,TL,TLX,TSX,ZDX"),
        ("Audi", "A3,A4,A5,A6,Q3,Q5,Q7,e-tron"),
        ("BMW", "328i,330i,528i,530i,X1,X3,X5"),
        ("Buick", "Century,Enclave,Encore,Envision,LaCrosse,LeSabre,Lucerne,Regal,Rendezvous,Verano"),
        ("Cadillac", "ATS,CTS,DeVille,DTS,Escalade,SRX,XT4,XT5,XT6,XTS"),
        (
            "Chevrolet",
            "Avalanche,Aveo,Blazer,Bolt,Camaro,Cobalt,Colorado,Corvette,Cruze,Equinox,Express,HHR,Impala,Malibu,Monte Carlo,Silverado,Silverado 1500,Silverado 2500,Silverado 3500,Sonic,Spark,Suburban,Tahoe,Trailblazer,Traverse,Trax,Uplander,Volt",
        ),
        ("Chrysler", "200,300,Pacifica,PT Cruiser,Sebring,Town & Country,Voyager"),
        (
            "Dodge",
            "Avenger,Caliber,Caravan,Grand Caravan,Challenger,Charger,Dakota,Dart,Durango,Hornet,Journey,Magnum,Neon,Nitro,Ram,Ram 1500,Ram 2500,Ram 3500,Stratus",
        ),
        ("Fiat", "500"),
        (
            "Ford",
            "Bronco,C-Max,Crown Victoria,E-150,E-250,Edge,Escape,EcoSport,Expedition,Explorer,F-150,F-250,F-350,Fiesta,Five Hundred,Flex,Focus,Freestyle,Fusion,Maverick,Mustang,Ranger,Taurus,Transit,Transit Connect",
        ),
        ("Genesis", "G70,G80,GV70,GV80"),
        ("Hummer", "H2,H3"),
        ("Isuzu", "Ascender,Rodeo,Trooper"),
        ("Jaguar", "F-Pace,XE,XF,XJ"),
        ("GMC", "Acadia,Canyon,Envoy,Jimmy,Savana,Sierra,Sierra 1500,Sierra 2500,Sierra 3500,Terrain,Yukon,Yukon XL"),
        ("Honda", "Accord,Civic,Civic Hybrid,Clarity,CR-V,CR-Z,Element,Fit,HR-V,Insight,Odyssey,Passport,Pilot,Prologue,Ridgeline,S2000"),
        ("Hyundai", "Accent,Azera,Elantra,Ioniq,Kona,Palisade,Santa Fe,Sonata,Tucson,Veloster,Venue"),
        ("Infiniti", "FX35,G35,G37,Q50,QX50,QX60,QX80"),
        ("Jeep", "Cherokee,Grand Cherokee,Commander,Compass,Gladiator,Liberty,Patriot,Renegade,Wrangler"),
        ("Kia", "Carnival,Forte,K5,Niro,Optima,Rio,Sedona,Seltos,Sorento,Soul,Spectra,Sportage,Stinger,Telluride"),
        ("Land Rover", "Defender,Discovery,Discovery Sport,Range Rover,Range Rover Sport"),
        ("Lexus", "CT200h,ES350,GX460,GX470,IS250,NX200t,RX330,RX350,RX400h"),
        ("Lincoln", "Aviator,Corsair,MKC,MKX,MKZ,Nautilus,Navigator,Town Car"),
        ("Mazda", "CX-3,CX-30,CX-5,CX-50,CX-7,CX-9,CX-90,Mazda3,Mazda5,Mazda6,Miata,Tribute"),
        ("Mercedes-Benz", "C300,E350,GLC300,GLE350,ML350,Sprinter"),
        ("Mercury", "Grand Marquis,Mariner,Milan,Mountaineer,Sable"),
        ("Mini", "Cooper,Countryman"),
        ("Mitsubishi", "Eclipse,Eclipse Cross,Galant,Lancer,Mirage,Outlander,Outlander Sport"),
        ("Nissan", "350Z,Altima,Armada,Cube,Frontier,Juke,Kicks,Leaf,Maxima,Murano,Pathfinder,Quest,Rogue,Sentra,Titan,Versa,Xterra"),
        ("Oldsmobile", "Alero,Bravada,Intrigue"),
        ("Plymouth", "Breeze,Grand Voyager"),
        ("Pontiac", "Aztek,Bonneville,G5,G6,G8,Grand Am,Grand Prix,Montana,Solstice,Sunfire,Torrent,Vibe"),
        ("Porsche", "911,Boxster,Cayenne,Macan"),
        ("Ram", "1500,2500,3500,ProMaster"),
        ("Rivian", "R1S,R1T"),
        ("Saab", "9-3,9-5"),
        ("Saturn", "Aura,Ion,Outlook,Relay,Sky,Vue"),
        ("Scion", "FR-S,tC,xA,xB,xD"),
        ("Subaru", "Ascent,Baja,BRZ,Crosstrek,Forester,Impreza,Legacy,Outback,Solterra,Tribeca,WRX"),
        ("Suzuki", "Forenza,Grand Vitara,SX4"),
        ("Tesla", "Model 3,Model S,Model X,Model Y"),
        (
            "Toyota",
            "4Runner,Avalon,Camry,Celica,Corolla,Corolla Cross,Echo,FJ Cruiser,GR86,Highlander,Land Cruiser,Matrix,Prius,RAV4,Sequoia,Sienna,Solara,Tacoma,Tundra,Venza,Yaris",
        ),
        ("Volkswagen", "Atlas,Beetle,Eos,Golf,GTI,ID.4,Jetta,Passat,Rabbit,Taos,Tiguan,Touareg"),
        ("Volvo", "S40,S60,V60,XC40,XC60,XC70,XC90"),
    ])
});
/// What owners often type for them.
const OTHER_NAMES: &[(&str, &str)] = &[("chevy", "Chevrolet"), ("vw", "Volkswagen"), ("mercedes", "Mercedes-Benz")];
pub static MAKE_NAMES: LazyLock<Vec<&str>> = LazyLock::new(|| MODELS.keys().copied().collect());
/// The common models of a make, however it is written. None if nobody has listed them.
pub fn models_of(make: &str) -> Vec<&'static str> {
    let typed = text::trim(make).to_lowercase();
    let known = OTHER_NAMES.iter().find(|p| p.0 == typed).map(|p| p.1).or_else(|| MAKE_NAMES.iter().copied().find(|one| one.eq_ignore_ascii_case(&typed)));
    known.and_then(|name| MODELS.get(name)).map(|models| models.split(',').collect()).unwrap_or_default()
}
bridge! {"MODELS"=>|_g|say(&*MODELS),"makeNames"=>|_g|say(&*MAKE_NAMES),"modelsOf"=>|g|say(models_of(&g.get::<String>(0)?)),}
