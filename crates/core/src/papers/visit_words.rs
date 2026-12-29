//! Puts what stands on a paper into plain words: 'RPLCD FRT BRK PAD5' becomes 'replace front brake pad'.
use crate::{
    js::{
        Re,
        text::{len, trim},
    },
    same::Same,
};
use serde::{Deserialize, Serialize};
use std::{
    borrow::Borrow,
    collections::{HashMap, HashSet},
    sync::{LazyLock, Mutex},
};

pub type Plain = Same<PlainWords>;
#[derive(Clone, Default, Debug, PartialEq, Serialize, Deserialize)]
pub struct PlainWords {
    /// Small letters, one space between two words, and marks such as ',' or '/' standing alone.
    pub text: String,
    #[serde(skip)]
    places: Vec<(usize, usize, usize)>,
    #[serde(skip)]
    length: usize,
}
impl PlainWords {
    fn word_at(&self, index: usize) -> Option<&(usize, usize, usize)> {
        self.places.get(self.places.partition_point(|p| p.0 <= index).saturating_sub(1))
    }
    /// Where the word at this place of the text begins in the line.
    pub fn at(&self, index: usize) -> usize {
        self.word_at(index).map_or(0, |p| p.1)
    }
    /// Where the word before this place of the text ends in the line.
    pub fn end(&self, index: usize) -> usize {
        self.word_at(index.saturating_sub(1)).map_or(self.length, |p| p.2)
    }
}
/// Each plain word with whatever shops write for it. Endings such as -s, -ed and -ing need no word of their own.
const WORDS: &str = r"
replace: repl replc rplc rplcd rplace rpl repld replcd replacement replaced change chg chng chge chngd chgd chang chgs changed changeout install installation installed inst instl instld instal instll fit new rnr
exchange: exch exchg xchange exchng
flush: flsh flushd flushed
drain: drained drn
fill: refill filled refilled
bleed: bled purge
service: svc svcs serv srvc srv svce servicing servcie servc serviced
check: chk ck chck chkd ckd checked inspect inspection inspected insp inspct inspt inspctn inspec test tst tested diagnose diagnosis diagnostic diagnosed diag verify verified measure evaluate examine
clean: cln clnd cleaned decarbonize
repair: rep repaired fix mend plugged patched
patch:
rebuild: rebuilt
resurface: machine turned
weld:
set: adjust adjustment adjusted adj
inflate: inflation inflated
pump:
reset:
relearn:
calibrate: recalibrate calibration recalibration recal
rotate: rotation rotated rot rotat rotn rotte
balance: bal balnce balanced
align: alignment aligned algn algnmt alignmt alignmnt alignement aligment allignment tracking
mount: mnt mounting mounted
swap: swapped
changeover:
topoff:
add:
grease: lubricate lubrication lubricated
lube: lub
lubrication system:
wash:
rinse:
charge: recharge recharged
evac: evacuate evacuation
fee: charge charges fees
recover: recovery
update: upgrade
program: reprogram programming reprogramming
reflash: flash reflashed
renew: renewal
put:
remove: rem removed
remove and replace: remreplace
oil: oils
filter: fltr flt filt filtr filtre filters fliter filer ilter
element: elem
leak: leaks leaked leaking
no: noopen
cleaner: clnr
air:
cabin: cab
pollen:
hvac:
interior: inter
fuel:
gas: gasoline
diesel:
engine: eng engin
motor: mtr
fluid: fld flds flu fluids
coolant: clnt coolnt antifreeze antifrz antifreez
cooling:
radiator: rad radiatr
hybrid:
inverter:
transmission: trans tran tranny trany xmission xmsn transaxle gearbox transm trns atx mtx
automatic: automatic auto-trans
manual: man
atf:
cvt: cvtf
dct:
mtf:
differential: diff differntial
axle:
transfer case: tcase
power transfer unit:
gear:
power steering: ps psf
steering: strg steer
belt: blt
serpentine: serp serpintine serpantine serpentin
timing: tmg
timing belt: tbelt
drive:
accessory: acc
alternator: alt
fan:
seat:
safety: safty
plug: plgs plg
spark plug: sparkplug splug
spark: sprk spk
iridium:
wire: wires
coil:
boot:
ignition: ign
battery: batt bat btry batry battry batteries
charging:
starting:
starter:
wiper: wpr wipr iper wper
blade: blde
insert:
bulb: blb
light: lamp lite
head light: headlight headlamp hdlt hdlp hdlmp
tail light: taillight taillamp
fog light: foglight foglamp
turn signal: turnsignal
license: licence lic
plate:
throttle: thrtl throt throttlebody
body: bdy
induction:
intake:
brake: brk brks brke brakes braking
break: breaks
pad: pads
shoe: shoes
lining:
rotor: rtr rtrs rotors
disc: disk
drum:
caliper: calliper clpr
hydraulic: hyd hydr
tire: tyre tires
wheel: whl whls
snow:
winter:
summer:
seasonal:
front: frt frnt fnt fr frnts lf rf
rear: rr rears lr
front and rear: fnr
left: lft lh
right: rgt rh
driver:
passenger: pass
compartment: compt
all:
four:
ceramic: cer
tpms:
pressure: press pres psi pressures
monitor:
sensor: sens snsr sensors
kit:
hood:
door:
hinge:
latch:
lock:
trunk:
underbody: undercarriage underchassis
ac:
refrigerant: refrig
freon:
compressor: comp compr
condenser: cond
evaporator:
key:
fob: keyfob
remote:
smart:
software: sftwr softwr
firmware:
pcm:
ecm:
tcm:
bcm:
ecu:
module: mod
computer:
key fob:
washer:
windshield: windscreen wdshld wsh wndshld
solvent:
hose:
leak: leakage seep weep drip
pan:
gasket: gskt
suspension: susp
strut:
shock:
ball joint: balljoint
joint:
tie rod: tierod
control:
arm:
bushing:
sway:
exhaust: exh
muffler:
line:
multi:
point: pt pts
courtesy: crtsy
complimentary: comp'd
vehicle: veh vehicles
health:
digital:
visual:
state: st
emission: emissions emiss emis
smog:
annual:
sticker:
certificate: certification
registration:
tag:
undercoat: undercoating
recycle:
insurance: ins
premium:
policy:
recall: recal
campaign:
open:
maintenance: maint maintnance mtce mntnce
minder: mindr
honda:
acura:
code: codes
package: pkg pkge
synthetic: syn synth synt snthtc syntetic
blend: bld
conventional: conv
full:
mileage: mlg
high: hi
lof:
quick:
express:
mount and balance: mnb
dnf:
system: sys syst
assembly: assy asmbly assby asy
terminal: term
cable:
switch: swtch
housing: hsg
water:
pump: pmp
level: lvl
life:
disposal: disp
used:
waste:
core:
wear:
hazard:
protection:
warranty: warr wrnty
restoration: restore
free: noc
and:
with: w
quart: qt qts quarts
gallon: gal gals
liter: ltr ltrs litre
";

/// Words a receipt also has. They look a little like others here, and stay what they are.
const OTHERS: &str = r"pull adjuster cleaner painter installer sealer heater spacer balancer sprayer detailer welder blender polisher trimmer loader filler cooler charger changer washers rotary notation bolt boost bearing banner better butter barrel charged chance challenge clamp cleared closed condition cover customer
engineer fitter fitting flange grade hour house installer light mister month motors noted parts paid pipe plate price print rail referred relay replica retail road route seal service
spring state stater store tail tax tight title total trailer trans unit valve value wheeler wiped wiring worker works states status tester tread trade brand grand brace additional latest topped transfer radio radios bought
absorbent actuator additive ballast booster bracket carriage conditioner connection controller cylinder emergency gauge hardware harness linkage manifold master nozzle parking protector pulley reservoir runner sealant separator solenoid tensioner thermostat transmitter treatment
mounts motorcraft member batter recheck rechecked retorque injection injector inspector instead instant rotating shift shield shipping stem steel";

/// Words that the rules for jobs ask for as they are, to find them again in pieces: 'OIL C AP'.
const SOUGHT: &str = r"advance after again alarm alone already also apart ball beam because before bent bigger binding black blanket blew blower board both bottle box broken buckle build built bumper burnt but bypass came camera can cap car card carpet carrier case caused causing cell
chain champion chassis clip clips clock clunk cluster clutch coconut coffee cold comes concern corn correct cowl crank dark date dead decal declined depth did different dirty dodge does done dot down draw dress dressing drift drop duct due during dust duty each eight elbow
emblem end enough entire erratic fail fault fell fender few field fine five flap flat float flow for force found frame freeze fresh from frozen fully fuse gates general getting glass glow goes going gold gone good got grille grind grinding guard guide gun half halogen
hand handle hatch heavy her him his hit hitch hoist hook horn hot how hub idler inlet inline inner inside into iron issue item its jack jerk jet job jobs keep kept kind knob labor laptop larger last leather led lens lid lift lifter lighter liner link little load look loose loss
loud low lower map maps mark massage mat matching micro minute mirror missing mixed mixing moon more most mower named needed never next noise noisy normal not noticed now nut off okay old olive one ones only onto out outer outlet output over own owner oxygen pack pair pan panel
part peanut pedal phone ping piston plan plus pocket pool port post pound power pulsate pushrod quarter radar range regular relief report reward rib ride rim rivet rocker rod rough routine rust rusty same saver scrap screw sender several shaft shake she shine shop shroud side
signal since six skid slave sleeve slip smaller smell socket soft some sometimes soon spare speaker spec speed spill spin splash squeak squeal stain stereo stop strap streak stuck stud sun support swollen tech temp tender that the their them then these they thin thing this those
thread three threw tie today toe together too took tool top torn tracker tray trim tube twice two type under unlimited until upper using usual vent version via vibrate visit visor wander warm warmer was watch weak weight well were wet when where which while white whole will winch
window without womens won words worn year yearly yes yoke";

/// The longer ones are also found with a wrong letter.
const LONGER: &str = r"accumulator aftermarket alkaline amplifier antenna camshaft carburetor catalyst compartment complete completed component console consumption contaminated contamination converter corrected correctly corrosion crankshaft crossmember crossover dipstick discolored
disconnect distributor electronics essential expansion factory fastener finished flywheel furnace generator genuine headliner humidifier immediately indicator inflator infotainment insulator intercooler interstate isolator lifetime metallic navigation original overflow
overhaul overnight performed platinum plenum position problem professionally properly quality recommended refrigerator refurbished regulator remanufactured reported residue resistor resonator retainer retractor schedule shifter shudder snorkel stabilizer storage striker
subwoofer successfully suggested sunroof supercharger technician temperature thoroughly traction trouble tumbler vacuum ventilation vibration voltage warning";

/// Ordinary words that also look a little like others. No rule asks for them, so no other word is taken for a misread one of these.
const ORDINARY: &str = r"reail holder folder colder older bolder spider spilled spline cutter putting clearing bending sending spending lending vending waited waiter waiver reused writing walking option season setting string silent
marker marking marked market matter matched logged leased lifted liners jumper pumper packed booked hooked cooked basket counted country ground gravel patrol nights fields filing filling paints
stopped stopping tables tracks trained trusted rested rotten reveal scanner remover seating faster camper hummer stratus denali mirage preston casper carter surrey mission missions omission omissions infinity infinite
ticking shorter shorten sorted warmed wrecked slipped spongy hissing halves closer clearer opener hearing leaving cooking stating easter aiming aimed tilted accent police speedy speeds lumber discovery snapped chipped nicked receiver milled cranks
disconnected disconnecting reconnected reconnecting unplugged unhooked unbolted unclipped reinstalled reattached refitted reseated repositioned relocated relocation removal moved raised pulled secured tightened tighten retightened torqued loosened loosen released rerouted routed gapped regapped
saved returned discarded tossed recycled disposed stored jumped boosted isolated insulated accessed ordered quoted located sanded scuffed shimmed polished buffed centered straightened wiped dried sprayed transferred vacuumed tapped collected captured salvaged photographed documented notified oiled start starts started
supplied supplying enable enabled usable coding coded calling capped capping carries carried clipping cranked dipping dismount dismounts dismounted dropping expect expects expected folded gripping keeping kicked leading leaned leaning letting mending milling pasted plating played prevent prevents prevented punched reseat retaining roading saving sitting stacking stayed strapped sweeping
tasted tearing tending tilting tracing trace traces tracked tripped tripping unloaded walked wanting warned wasting watched wetting rewired wished chamber chambers dowel dowels gutter gutters levers towers bitter safely thorough though lookup closes applies apply counting planted beating regaining retried hanged unloading
avoided baking bashed beeping binder bleeder bleeders bolster braze brazed brazing bumped burned burped caller camping canned cinched coiling cowling crack cracks cracked cracking crated creak creaks creaking creased derailed dotted dumped dusted examiner feeding finder fish fished fishing fits fluted framed gasses gearing hanger hangers header headers hitting inability interchange jetting jotted
keypad keypads killed latter leaded leader leasing lightened lugged mailing melded misting molded mopped nearing nested netting news notate notated padlock padlocks paused peaked peaking pigtail pigtails pitched pitting pliable popped ported potted preformed primes pushing racked racking railing rained raking recline reclined recoil remitted replied ripping rushed rushing
scoped scoured seeing seeking seeming senior seniors sensed sensing served serves serving shavings sleeping sliced softer sopped steaks stowed streaming streams striped summarized tainted texted tipped tooling trucking undated viable whiskey winner winners
failed billed close place placed space piece pieces round size sized score digit enter begin write lease owing goodyear goodwrench shall city funnel wrench seep seeps seeping campaign campaigns allow allows allowed allowing although system systems brought ought sought river radius ratio ratios stats tuned wider latent inset inert vested filed filer flier checker checkers repairer rack racks rake rakes tank tanks pint pints wave waves seize sweat topper miter drier diver elder eater senor
reg camp camps bit bits bib bibs bid bids pig pigs mig tig
billings butler caliber charles collins cooper freeman heather miller primacy tanner turner walter";

/// What stands for several words, or only means something with its marks. Nothing gets longer here, so that every place in the line stays where it is.
/// Each rule needs at least one of these fragments. Most lines need very few of the rules.
type Short = (&'static [&'static str], Re, &'static str);
static SHORT: LazyLock<Vec<Short>> = LazyLock::new(|| {
    vec![
        (&["m m"], Re::new(r"(?<=\d ?)m m\b", "g"), "mm"),
        (&["."], Re::new(r"(?<=\b(?:of|add|added|replaced?|installed))\.(?=\d)|(?<=\btop(?:ped)?)\.(?=off\b)", "g"), " "),
        (&["ignition"], Re::new(r"\bignition c[ -]?oil", "g"), "ignition coil"),
        // With a letter missing, some things turn into others: 'IGNITION OIL', 'R&R OILS CYL 3', 'key ob battery', 'syn bled', 'Pad 09/24/2024 with check'.
        (&["ignition"], Re::new(r"\bignition oil\b", "g"), "ign coil"),
        (&["oils"], Re::new(r"\boils(?= cyl)", "g"), "coil"),
        (&["key "], Re::new(r"\bkey (?:fo|fb|ob)\b", "g"), "fob"),
        (&["bled"], Re::new(r"(?<=\bsyn(?:th(?:etic)?)? )bled\b", "g"), "xx"),
        (&["pad"], Re::new(r"\bpad(?= (?:\d{1,2}[/.-]\d|on \d|by\b|in full\b|with (?:check|cash|card|visa)\b))", "g"), "xx"),
        (&["camp"], Re::new(r"\bcamp aign", "g"), "campaign"),
        (&["rot"], Re::new(r"\bf[ -]rot\b", "g"), "front"),
        // 'PAGE 1OF 2' is no lube, oil and filter.
        (&["of"], Re::new(r"\b(?:page\W{0,2}\w{0,2}|1) ?of(?= ?\d{1,2}(?!\w))", "g"), "xx"),
        (&["("], Re::new(r"(?<=[a-z])\(e?s\)", "g"), ""),
        (&["delco"], Re::new(r"\bac[ -]?delco\b", "g"), "acdelco"),
        (&["/", ".", "air"], Re::new(r"\ba ?[/.] ?c\b\.?|\bair[ -]?cond(?:itioning|itioner|itioned|\.)?(?![a-z])", "g"), "ac"),
        (&["&", "+", "/", "and"], Re::new(r"\br ?(?:&|\+|\/|and) ?r\b|\brem(?:oved?)?\.? ?(?:&|\+|\/|and) ?repl(?:aced?)?\b", "g"), "rnr"),
        // The same part goes in again, unless they say that it is a new one.
        (
            &["&", "+", "/", ",", "and"],
            Re::new(
                r"\br ?(?:&|\+|\/) ?i\b|\brem(?:oved?|oving|oval)?\.? ?(?:&|\+|\/|,|and) ?re-?inst(?:all(?:ed|ing|ation)?)?\b|\brem(?:oved?|oving|oval)?\.? ?(?:&|\+|\/|and) ?inst(?:all(?:ed|ing|ation)?)?\b(?!(?: [\w-]+){0,2} (?:new|another|reman\w*|rebuilt|used)\b)",
                "g",
            ),
            "rni",
        ),
        (&["inst"], Re::new(r"\bre-?inst(?:all(?:s|ed|ing|ation)?)?\b", "g"), "reinst"),
        // 'Plugs look new' and 'air filter is new' are praise.
        (
            &["new"],
            Re::new(r"\b(?:looks?|looked|looking|is|are|was|were|still|nearly|almost|like) (?:like |still |almost |nearly |as good as )?new\b", "g"),
            "good",
        ),
        // 'Topped the coolant off' and 'aired them up'
        (&["up"], Re::new(r"\b(?:aired|pumped)(?= (?:[a-z/&,-]+ ){1,6}?up\b)", "g"), "set"),
        (&["off", "up"], Re::new(r"(?<=\b(?:topped|set|filled) (?:[a-z/&,-]+ ){1,6})(?:off|up)\b", "g"), ""),
        (&["topped"], Re::new(r"\btopped\b(?! ?-?(?:off|up)\b)", "g"), "topoff"),
        // 'Battery 94R incl. recycling fee' and 'tires, disposal included' are new ones.
        (
            &["fee", "recycling", "disposal", "deposit"],
            Re::new(
                r"(?:\b(?:incl\b\.?|includ(?:es|ed|ing)|with|plus) |\bw\/ ?|\+ ?)(?:(?:the|all|old|battery|batt|tires?|core|env|environmental|state|recycling|disposal) )*(?:fees?|recycling|disposal|deposit)\b(?! of\b)",
                "g",
            ),
            "",
        ),
        (
            &["incl"],
            Re::new(
                r"[,;(-] ?(?:(?:battery|batt|tires?|core|env|environmental|state|recycling|disposal) )*(?:fees?|recycling|disposal|deposit) (?:is |are )?incl(?:uded)?\b\.?",
                "g",
            ),
            "",
        ),
        // 'PS-10-004' is the number of a job, and 'PS' alone the short name of many things.
        (
            &["ps"],
            Re::new(
                r"\bps\b(?=[ -]?\d|(?!.{0,25}\b(?:fl|fld|flds|fluids?|flush|flsh|pump|pmp|hoses?|system|sys|rack|lines?|leak|belts?|svc|service|reservoir|res|cooler)\b))(?<!\b(?:flush|flushed|bleed|bled|service|serviced|topped off|top off|check|checked|chk|fill|filled|drain) (?:the )?ps)",
                "g",
            ),
            "xx",
        ),
        (&["/", "pwr"], Re::new(r"\bp ?\/ ?s\b|\bpwr\.? ?(?:strg|steer(?:ing)?|str)\b", "g"), "ps"),
        (&["case"], Re::new(r"\bt[ /-]?case\b|\b(?:x-?fer|tfr|trf|trans) ?case\b", "g"), "tcase"),
        (&["belt"], Re::new(r"\bt[ -]belt\b", "g"), "tbelt"),
        // '1 L OF WATER' is no such service.
        (&["l"], Re::new(r"\bl(?:\. ?o\. ?|\.?o\.?|o )f\b\.?|\bl ?\/ ?o ?\/ ?f\b", "g"), "lof"),
        (&["&", "/"], Re::new(r"\bm ?[&/] ?b\b", "g"), "mnb"),
        (&["&", "/"], Re::new(r"\bd ?[&/] ?f\b", "g"), "dnf"),
        (&["a/t"], Re::new(r"\ba\/t(?= ?(?:fl|trans|filter|serv|svc|drain))", "g"), "atx"),
        (&["m/t"], Re::new(r"\bm\/t(?= ?(?:fl|trans|serv|svc|drain))", "g"), "mtx"),
        (&["w/s"], Re::new(r"\bw\/s\b", "g"), "wsh"),
        (&["n/c", "no charge"], Re::new(r"\bn\/c\b|\bno charge\b", "g"), "noc"),
        (&["&", "/"], Re::new(r"\bf ?[&/] ?r\b", "g"), "fnr"),
        (&["l/f"], Re::new(r"\bl\/f\b", "g"), "lf"),
        (&["r/f"], Re::new(r"\br\/f\b", "g"), "rf"),
        (&["l/r"], Re::new(r"\bl\/r\b", "g"), "lr"),
        (&["w/"], Re::new(r"\bw\/(?=\w)", "g"), "w"),
        (&["freeze"], Re::new(r"\banti[ -]freeze\b", "g"), "antifreeze"),
        (&["top"], Re::new(r"\btop(?:ped|ping|s)?[ -]?(?:off|up)\b", "g"), "topoff"),
        // The test for the emissions in Ohio, and not the end of a word before a check or a way to pay.
        (
            &["check"],
            Re::new(
                r"(?<!\b(?:by|via|with|paid) )(?:\be-?checks?\b|(?<=(?:^|[,;:.&(-] ?|\b(?:ohio|the|an|passed|annual|yearly|state|emissions?) ))e checks?\b)",
                "g",
            ),
            "smog",
        ),
        // A tire that is bald is worn, but 'ROT & BALD' means balanced.
        (&["bald"], Re::new(r"\bbald\b(?! (?:all|four|4)\b)(?<!\b(?:mount|mounted|mnt|mntd|rot|rotate|rotated|rotation)\W{1,3}(?:and )?bald)", "g"), "worn"),
        // Old rubber rots. Only 'ROT TIRES' and 'TIRE ROT' are about wheels that change places.
        (
            &["rot"],
            Re::new(
                r"\b(?:dry|wood|weather|sidewall|frame|floor|rust|rusty|rusted)(?: ?(?:and|&|\/|,|-))? ?rot(?:s|ted|ting|ten)?\b|\brot(?:ted|ting|ten)\b|\brot(?= (?:in|on|at|around|under|through|holes?|repair)\b)",
                "g",
            ),
            "bad",
        ),
        // 'Headlight out, replaced bulb' and 'wipers inop'.
        (
            &["out", "blown", "dim"],
            Re::new(
                r"(?<=\b(?:lights?|headlights?|taillights?|bulbs?|lamps?|headlamps?|beams?|blinkers?|signals?)) (?:(?:is|was|are|were) )?(?:burn(?:ed|t) out|out|blown|dim)\b(?=\s*(?:[,;.&-]|$|(?:and|replaced|installed|repl)\b))",
                "g",
            ),
            " bad",
        ),
        (
            &["inop", "work", "function"],
            Re::new(r"\binop(?:erative|erable)?\b|\b(?:not|isn'?t|aren'?t|won'?t|don'?t|doesn'?t|do not|does not) (?:work(?:ing)?|function(?:ing)?)\b", "g"),
            "bad",
        ),
        // 'Wipers stay on, replaced switch': nobody has put them on.
        (&[" on"], Re::new(r"\b(?:stays?|stayed|comes?|came|turns?|turned|goes|remains?) on\b", "g"), "bad"),
        // It loses its charge, and nobody has drained it.
        (&["battery"], Re::new(r"(?<=\bbattery )(?:drain|draw)\b", "g"), "weak"),
        // The look at the finished work: 'Quality checked and welded exhaust pipe', 'performed inspection and replaced fuel pump'.
        (
            &["quality", "verif", "inspection"],
            Re::new(
                r"\bquality[ -]?(?:check|control|inspect)(?:ed|ion|s)?\b|\bverif(?:y|ied) (?:(?:all|the|proper|correct|customers?|cust) )*(?:repairs?|fix|operations?|work|concerns?|complaints?)\b|\b(?:performed|completed|did|finished) (?:(?:an?|the|our|your|requested) )*inspections?(?= ?(?:[,;.&-]|and\b|$))",
                "g",
            ),
            "good",
        ),
        // It checks nothing but how the car drives: 'Test drove, left rear shock is seeping'.
        (&["dr", "test"], Re::new(r"\b(?:test|road)[ -]?dr[io]v(?:e|en|ing)\b|\b(?:road|rad|rod|oad|roa)[ -]?test(?:ed|ing|s)?\b", "g"), "tstdrv"),
        (&["under"], Re::new(r"\bunder[ -](?:body|carriage|chassis)\b", "g"), "underbody"),
        // Nobody has put anything on, and nobody has serviced anything: 'TRANS PULLED, SEE SERVICE NOTES'.
        (
            &["spin", "service"],
            Re::new(
                r"\bspin[ -]?on\b|\b(?:e[ -])?service(?= (?:manuals?|notes?|bulletins?|info(?:rmation)?|advis[eo]rs?|writers?|dep(?:artmen)?t|histor(?:y|ies)|records?|cent(?:er|re)|contracts?|agreements?)\b)|\be[ -]service\b",
                "g",
            ),
            "xx",
        ),
    ]
});
/// Letters and digits that look alike in print become the same sign.
pub fn alike(text: &str) -> String {
    text.chars()
        .map(|c| match c {
            '0' => 'o',
            '1' | '|' | '!' | 'i' => 'l',
            '5' | '$' => 's',
            '6' | '9' => 'g',
            '8' => 'b',
            '2' => 'z',
            _ => c,
        })
        .collect()
}

/// Keeps what was made of a text, because every rule asks about the same lines again.
pub struct Cache<T>(Mutex<HashMap<String, T>>);
impl<T: Clone> Cache<T> {
    pub fn get(&self, text: &str, make: impl FnOnce(&str) -> T) -> T {
        {
            let mut known = self.0.lock().unwrap_or_else(|e| e.into_inner());
            if let Some(value) = known.get(text) {
                return value.clone();
            }
            if known.len() > 3000 {
                known.clear()
            }
        }
        let made = make(text);
        self.0.lock().unwrap_or_else(|e| e.into_inner()).insert(text.into(), made.clone());
        made
    }
}
impl<T> Default for Cache<T> {
    fn default() -> Self {
        Self(Mutex::default())
    }
}
pub fn remembered<T: Clone>(make: impl Fn(&str) -> T) -> impl Fn(&str) -> T {
    let cache = Cache::default();
    move |text| cache.get(text, &make)
}

/// Finds longer words again when one of their letters was misread, is missing or is one too many. Least: how many letters have to be left.
pub struct Speller {
    least: usize,
    known: HashMap<String, String>,
    ordinary: HashMap<String, String>,
    almost: Cache<Option<String>>,
    /// Every longer word without one of its letters.
    nearly: HashMap<String, String>,
}
pub fn speller(least: Option<usize>) -> Speller {
    Speller { least: least.unwrap_or(6), known: HashMap::new(), ordinary: HashMap::new(), almost: Cache::default(), nearly: HashMap::new() }
}
fn shorter(shape: &str) -> impl Iterator<Item = String> + '_ {
    shape.char_indices().map(move |(at, c)| {
        let mut s = String::with_capacity(shape.len());
        s.push_str(&shape[..at]);
        s.push_str(&shape[at + c.len_utf8()..]);
        s
    })
}
impl Speller {
    fn search(&self, shape: &str) -> Option<String> {
        let size = len(shape);
        if size < self.least {
            return None;
        }
        if let Some(near) = self.nearly.get(shape) {
            return self.known.get(near).cloned();
        }
        if size < 6 {
            return None;
        }
        for less in shorter(shape) {
            if len(&less) > 5
                && let Some(same) = self.known.get(&less).filter(|s| !s.is_empty())
            {
                return Some(same.clone());
            }
            if let Some(other) = self.nearly.get(&less)
                && len(other) == size
                && differ(other, shape)
            {
                return self.known.get(other).cloned();
            }
        }
        None
    }
    pub fn learn(&mut self, word: &str, means: Option<&str>) {
        self.almost.0.get_mut().unwrap_or_else(|e| e.into_inner()).clear();
        let shape = alike(word);
        self.known.entry(shape.clone()).or_insert_with(|| means.unwrap_or(word).into());
        if len(&shape) < 6 {
            return;
        }
        for less in shorter(&shape) {
            self.nearly.entry(less).or_insert_with(|| shape.clone());
        }
    }
    /// A word that is right as it is, and that nothing else is corrected to.
    pub fn keep(&mut self, word: &str) {
        self.ordinary.insert(alike(word), word.into());
    }
    /// What a word means that was read letter by letter.
    pub fn exact(&self, shape: &str) -> Option<&str> {
        self.known.get(shape).or_else(|| self.ordinary.get(shape)).map(String::as_str)
    }
    /// What it means with one letter wrong, missing, too many or swapped with the next one.
    pub fn almost(&self, shape: &str) -> Option<String> {
        self.almost.get(shape, |s| self.search(s))
    }
    /// Whether it is a longer word without one of its letters, as in 'cange'.
    pub fn is_cut(&self, shape: &str) -> bool {
        self.nearly.contains_key(shape)
    }
}
fn differ(a: &str, b: &str) -> bool {
    let mut wrong = a.chars().zip(b.chars()).enumerate().filter(|(_, (x, y))| x != y);
    match (wrong.next(), wrong.next(), wrong.next()) {
        (Some(_), None, _) => true,
        (Some((i, (a, b))), Some((j, (c, d))), None) => i + 1 == j && a == d && b == c,
        _ => false,
    }
}
struct Dictionary {
    plain: HashMap<&'static str, &'static str>,
    spelling: Speller,
    /// Words that have nothing to do with the trade.
    common: HashSet<String>,
}
static DICT: LazyLock<Dictionary> = LazyLock::new(|| {
    let mut plain = HashMap::new();
    let mut spelling = speller(Some(5));
    for line in WORDS.trim().lines() {
        let (means, others) = line.split_once(':').unwrap_or((line, ""));
        for word in (!means.contains(' ')).then_some(means).into_iter().chain(others.split_ascii_whitespace()) {
            plain.entry(word).or_insert(means);
            spelling.learn(word, Some(means))
        }
    }
    for word in [OTHERS, LONGER].into_iter().flat_map(str::split_ascii_whitespace) {
        plain.entry(word).or_insert(word);
        spelling.learn(word, None)
    }
    for word in ORDINARY.split_ascii_whitespace() {
        spelling.keep(word)
    }
    let mut common = HashSet::new();
    for word in [SOUGHT, LONGER, ORDINARY].into_iter().flat_map(str::split_ascii_whitespace) {
        plain.entry(word).or_insert(word);
        common.insert(alike(word));
    }
    Dictionary { plain, spelling, common }
});
static ENDINGS: LazyLock<Vec<(Re, &str)>> = LazyLock::new(|| {
    vec![
        (Re::new(r"(?<!s)s$", ""), ""),
        (Re::new(r"es$", ""), ""),
        (Re::new(r"ies$", ""), "y"),
        (Re::new(r"(?<=e)d$", ""), ""),
        (Re::new(r"ed$", ""), ""),
        (Re::new(r"(.)\1ed$", ""), "$1"),
        (Re::new(r"ing$", ""), ""),
        (Re::new(r"ing$", ""), "e"),
        (Re::new(r"(.)\1ing$", ""), "$1"),
    ]
});
/// What is found for a word or, if there is nothing, for the same one without its ending.
fn ending_off<T>(word: &str, find: impl Fn(&str) -> Option<T>) -> Option<T> {
    if let Some(found) = find(word) {
        return Some(found);
    }
    let endings = if word.ends_with('s') {
        &ENDINGS[..3]
    } else if word.ends_with("ed") {
        &ENDINGS[3..6]
    } else if word.ends_with("ing") {
        &ENDINGS[6..]
    } else {
        return None;
    };
    for (ending, instead) in endings {
        let less = ending.replace(word, instead);
        if less != word
            && len(&less) > 2
            && let Some(found) = find(&less)
        {
            return Some(found);
        }
    }
    None
}
/// Whether a word is one that shops use, as it is.
pub fn is_known(shape: &str) -> bool {
    ending_off(shape, |s| DICT.spelling.exact(s)).is_some()
}
/// The same, but not for ordinary words. A shop can be called by one: 'Mission Tire & Auto'.
pub fn is_trade_word(shape: &str) -> bool {
    ending_off(shape, |s| if DICT.common.contains(s) { None } else { DICT.spelling.exact(s) }).is_some()
}
/// Whether shops use a word that nobody has changed yet, letter by letter.
pub fn is_written(word: &str) -> bool {
    ending_off(word, |s| DICT.plain.get(s)).is_some()
}
/// The same for one that may have letters which only look alike.
pub fn is_used(word: &str) -> bool {
    is_written(word) || (len(word) > 2 && is_known(&alike(word)))
}
/// What is short for something, as 'trans', 'ins' and 'st' are, can also be a piece of a word.
fn is_short(word: &str) -> bool {
    let means = DICT.plain.get(word).copied().unwrap_or_default();
    let mut letters = means.chars();
    means.len() > word.len() && word.chars().all(|c| letters.any(|x| x == c))
}
/// A text with its spaces put right.
pub type Mended = Same<MendedWords>;
#[derive(Clone, Default, Debug, PartialEq, Serialize, Deserialize)]
pub struct MendedWords {
    pub text: String,
    #[serde(skip)]
    places: Option<Vec<usize>>,
    #[serde(skip)]
    length: usize,
}
impl MendedWords {
    /// Where the sign at this place of the text stood before.
    pub fn place(&self, index: usize) -> usize {
        self.places.as_ref().map_or(index, |p| p.get(index).copied().unwrap_or(self.length))
    }
}
#[derive(Clone)]
struct Letters {
    word: String,
    places: Vec<usize>,
}
static RUN: LazyLock<Re> = LazyLock::new(|| Re::new(r"(?<![a-z\d'’])[a-z]+(?:[ -][a-z]+)*(?![a-z'’])", "gi"));
/// Words this short can be anything, but these turn around what a sentence says: 'n ot needed', 'customer sa id no'.
static TURNS: LazyLock<Re> = LazyLock::new(|| Re::new(r"^(?:not?|said|decl|ok|of)$", ""));
/// 'LINE D' of a repair order is right as it is.
static APART: LazyLock<Re> = LazyLock::new(|| Re::new(r"^(?:lined|bat|cat)$", ""));
/// Words that are right although no rule asks for them.
static LITTLE: LazyLock<Re> = LazyLock::new(|| Re::new(r"^(?:[ai]|a[nst]|be|by|do|go|he|i[fnst]|m[ey]|no|o[fnr]|so|to|u[ps]|we)$", ""));
/// The only words this short that are looked for in 'NEWOILFILTER'. More of them would come out of any name.
static SMALL: LazyLock<Re> =
    LazyLock::new(|| Re::new(r"^(?:abs|add|air|all|and|bad|cap|car|fan|for|gas|key|kit|new|not|off|oil|old|pad|pan|set|the|top|two|was)$", ""));
/// Behind these comes how many it were: 'REPLACED4 TIRES'. After others it can be a code, as in 'COUPON LUBE10'.
static COUNTED: LazyLock<Re> =
    LazyLock::new(|| Re::new(r"^(?:add(?:ed)?|balanced?|declined|install(?:ed)?|mount(?:ed)?|needs?|of|replaced?|rotated?|set|with)$", ""));
/// Other words begin with these: an 'underinflated' tire hasn't been inflated by anybody.
static BEGINNINGS: LazyLock<Re> = LazyLock::new(|| Re::new(r"^(?:com|con|dis|inter|man|mis|non|out|over|pan|per|pre|sub|super|trans|under)$", ""));
/// Text recognition sees gaps inside of words and misses the ones between them: 'FI LTER', 'BLADE SINSTALLED', 'werenot'.
/// Only what is no word of a shop or of the rules is put together or cut, and only if such words come out of it.
/// Which ones nobody writes as one matters, because a 'deadline' is no dead line.
pub struct Mender<S = &'static Speller> {
    pub(super) rules: S,
    are_apart: fn(&[String]) -> bool,
    cut: Cache<Option<Same<Vec<String>>>>,
    fine: Cache<bool>,
    nothing: Cache<bool>,
    mended: Cache<Mended>,
}
pub fn mender<S: Borrow<Speller>>(rules: S, are_apart: fn(&[String]) -> bool) -> Mender<S> {
    Mender { rules, are_apart, cut: Cache::default(), fine: Cache::default(), nothing: Cache::default(), mended: Cache::default() }
}
impl<S: Borrow<Speller>> Mender<S> {
    fn is_word(&self, word: &str) -> bool {
        is_written(word) || (word.len() > 2 && ending_off(word, |one| (self.rules.borrow().exact(&alike(one)) == Some(one)).then_some(())).is_some())
    }
    /// The same if some of its letters only look alike.
    fn is_like(&self, word: &str) -> bool {
        is_used(word) || (word.len() > 2 && ending_off(&alike(word), |s| self.rules.borrow().exact(s)).is_some())
    }
    /// One of the words that were written without a space. 'Discovered' has nothing to do with a disc, so the only ending here is a plural.
    fn is_part(&self, word: &str) -> bool {
        if word.len() == 3 {
            return SMALL.test(word);
        }
        let yes = |s: &str| DICT.plain.contains_key(s) || self.rules.borrow().exact(&alike(s)) == Some(s);
        !BEGINNINGS.test(word) && !is_short(word) && (yes(word) || word.strip_suffix('s').is_some_and(|s| !s.ends_with('s') && yes(s)))
    }
    /// The words that some letters are made of, as few as possible. A letter alone can be the code of a service, so none may be left over.
    fn cut(&self, letters: &str) -> Option<Same<Vec<String>>> {
        if letters.len() < 7 {
            return None;
        }
        self.cut.get(letters, |letters| {
            // Keep the number of words and the start of the last one. Only the winning split needs the words themselves.
            let mut ways = vec![None; letters.len() + 1];
            ways[0] = Some((0usize, 0usize));
            for end in 3..=letters.len() {
                for from in end.saturating_sub(14)..=end - 3 {
                    if let Some((count, _)) = ways[from]
                        && ways[end].is_none_or(|(other, _)| count + 1 < other)
                        && self.is_part(&letters[from..end])
                    {
                        ways[end] = Some((count + 1, from))
                    }
                }
            }
            let mut end = letters.len();
            let mut words = Vec::with_capacity(ways[end]?.0);
            while end > 0 {
                let from = ways[end]?.1;
                words.push(letters[from..end].to_owned());
                end = from;
            }
            words.reverse();
            (self.are_apart)(&words).then(|| Same::new(words))
        })
    }
    fn fine(&self, w: &str) -> bool {
        self.fine.get(w, |w| w.len() > 1 && !is_short(w) && (self.is_word(w) || self.is_like(w)))
    }
    fn nothing(&self, w: &str) -> bool {
        self.nothing.get(w, |w| !self.fine(w) && self.cut(w).is_none())
    }
    /// The gap between two words may stand at the wrong place. Short ones would come out of anything: 'tests hows' of 'test shows'.
    fn moved(&self, some: &[Letters], whole: &str, alone: bool) -> bool {
        (alone || (some.len() == 2 && some.iter().any(|s| s.word.len() > 6 && self.nothing(&s.word))))
            && self.cut(whole).is_some_and(|w| w.len() == 2 && w.iter().any(|s| s.len() > 6))
    }
    fn whole(&self, some: &[Letters], whole: &str, alone: bool) -> bool {
        // 'L O F' is a service, and '1 L OF WATER' isn't.
        if whole == "lof" {
            return some.len() == 3;
        }
        if TURNS.test(whole) || APART.test(whole) {
            return alone && !APART.test(whole);
        }
        // Right words can also make another one: 'a part', 'no w', 'and so on'. The longer it is, the less that happens.
        let least = if alone {
            if some.iter().all(|s| LITTLE.test(&s.word)) {
                5
            } else if LITTLE.test(&some[0].word) {
                4
            } else {
                3
            }
        } else if some.iter().all(|s| LITTLE.test(&s.word) || self.fine(&s.word)) {
            7
        } else {
            5
        };
        whole.len() >= least && !some.iter().all(|s| self.fine(&s.word)) && (self.is_word(whole) || (alone && whole.len() > 4 && self.is_like(whole)))
    }
    fn together(&self, mut words: Vec<Letters>) -> (Vec<Letters>, bool) {
        let mut changed = false;
        // 'REAR S HOES' has to become shoes before the S can go to the rear.
        for alone in [true, false] {
            let mut at = 0;
            while at < words.len() {
                for many in 2..=4.min(words.len() - at) {
                    let some = &words[at..at + many];
                    if alone && !some.iter().all(|s| self.nothing(&s.word)) {
                        break;
                    }
                    // A gap between known words stays put. The single letters of 'L O F' aren't words here.
                    if !alone && some.iter().all(|s| self.fine(&s.word)) {
                        continue;
                    }
                    let word = some.iter().map(|s| s.word.as_str()).collect::<String>();
                    if !self.whole(some, &word, alone) && !self.moved(some, &word, alone) {
                        continue;
                    }
                    let places = some.iter().flat_map(|s| s.places.iter().copied()).collect();
                    words.splice(at..at + many, [Letters { word, places }]);
                    changed = true;
                    break;
                }
                at += 1
            }
        }
        let mut out = Vec::new();
        for w in words {
            if !self.fine(&w.word)
                && let Some(parts) = self.cut(&w.word)
            {
                let mut at = 0;
                changed = true;
                for part in parts.iter() {
                    let end = at + part.len();
                    out.push(Letters { word: part.clone(), places: w.places[at..end].to_vec() });
                    at = end
                }
            } else {
                out.push(w)
            }
        }
        (out, changed)
    }
    pub fn mend(&self, text: &str) -> Mended {
        self.mended.get(text, |text| {
            let (mut right, mut done, mut places) = (String::new(), 0, vec![]);
            let mut units = 0;
            for run in RUN.all(text) {
                let index = run.start();
                let mut words: Vec<_> = re!(r"[a-z]+", "gi")
                    .all(run.all())
                    .map(|w| Letters { word: w.all().to_ascii_lowercase(), places: (index + w.start()..index + w.end()).collect() })
                    .collect();
                let next = text.as_bytes().get(run.end()).is_some_and(u8::is_ascii_digit);
                let glued = next && words.last().is_some_and(|w| COUNTED.test(&w.word));
                if next && !glued {
                    words.pop();
                }
                let end = if next && !glued { words.last().and_then(|w| w.places.last()).map_or(index, |i| i + 1) } else { run.end() };
                let (mended, changed) = self.together(words);
                if !changed && !glued {
                    continue;
                }
                right.push_str(&text[done..index]);
                let start = units + len(&text[done..index]);
                places.extend(units..start);
                for (at, w) in mended.iter().enumerate() {
                    let first = w.places[0];
                    if at > 0 {
                        right.push(if text.as_bytes()[first - 1] == b'-' { '-' } else { ' ' });
                        places.push(start + (first - index));
                    }
                    for &i in &w.places {
                        right.push(text.as_bytes()[i] as char);
                        places.push(start + (i - index))
                    }
                }
                done = end;
                units = start + (end - index);
                if glued {
                    right.push(' ');
                    places.push(units)
                }
            }
            let length = len(text);
            if done == 0 {
                return Mended::new(MendedWords { text: text.into(), places: None, length });
            }
            right.push_str(&text[done..]);
            places.extend(units..length);
            Mended::new(MendedWords { text: right, places: Some(places), length })
        })
    }
}
/// 'OILCHANGE' and 'CABINAIRFILTER', because text recognition often misses the space.
fn apart(shape: &str) -> Option<String> {
    if shape.len() < 7 {
        return None;
    }
    let number = re!(r"^\d{1,2}(?=[a-z]{6})").exec(shape).map_or("", |m| m.all());
    let letters = &shape[number.len()..];
    let mut ways = vec![None; letters.len() + 1];
    ways[0] = Some(number.to_owned());
    for end in 3..=letters.len() {
        for from in end.saturating_sub(14)..=end - 3 {
            let Some(before) = &ways[from] else { continue };
            let Some(word) = ending_off(&letters[from..end], |w| DICT.spelling.exact(w)) else { continue };
            let way = trim(&format!("{before} {word}")).to_owned();
            if ways[end].as_ref().is_none_or(|other| way.split(' ').count() < other.split(' ').count()) {
                ways[end] = Some(way)
            }
        }
    }
    ways.pop().flatten()
}
/// 'Cabin' with one letter wrong or missing. Other words are too short for that, but without this one its filter would be the engine's.
static CABIN: LazyLock<Re> = LazyLock::new(|| Re::new(r"^(?:.?abln|c.?bln|ca.?ln|cab.?n|cabl.?)$", ""));
/// What a word stands for, and the word itself if nobody knows it.
fn word_of(word: &str) -> String {
    static CACHE: LazyLock<Cache<String>> = LazyLock::new(Cache::default);
    CACHE.get(word, |word| {
        let letters = word.bytes().filter(u8::is_ascii_lowercase).count();
        if letters == 0 {
            return word.into();
        }
        if let Some(known) = ending_off(word, |s| DICT.plain.get(s)) {
            return (*known).into();
        }
        // 'b12', 'b1b' and '5w30' are no words, however much they look like some.
        if letters * 2 < word.len() || word.len() <= 2 || re!(r"^[ab]\d+[ab]$").test(word) {
            return word.into();
        }
        let shape = alike(word);
        let spelling = &DICT.spelling;
        ending_off(&shape, |s| spelling.exact(s))
            .or_else(|| CABIN.test(&shape).then_some("cabin"))
            .map(str::to_owned)
            .or_else(|| (shape.len() > 8).then(|| spelling.almost(&shape)).flatten())
            .or_else(|| apart(&shape))
            .or_else(|| spelling.almost(&shape))
            .unwrap_or_else(|| word.into())
    })
}
pub fn respaced(line: &str) -> Mended {
    static MEND: LazyLock<Mender> =
        LazyLock::new(|| mender(&DICT.spelling, |words| words.iter().any(|w| w.len() > 3 && DICT.spelling.exact(&alike(w)).is_some())));
    MEND.mend(line)
}
pub fn plain_of(line: &str) -> Plain {
    static CACHE: LazyLock<Cache<Plain>> = LazyLock::new(Cache::default);
    CACHE.get(line, |line| {
        let right = respaced(&line.to_lowercase().replace('’', "'"));
        let mut short = right.text.clone();
        for (fragments, words, instead) in SHORT.iter() {
            if !fragments.iter().any(|&s| short.contains(s)) {
                continue;
            }
            if let std::borrow::Cow::Owned(s) = words.replace_by(&short, |m| format!("{instead:width$}", width = len(m.all()))) {
                short = s
            }
        }
        // Cameras see a dot where dirt is: 'ROT•OR'.
        let mut parts = re!(r"[a-z0-9]+(?:[•·][a-z0-9]+|\.\d+)*|[^\sa-z0-9]|\t", "g").all(&short).peekable();
        let mut plain = PlainWords { length: len(line), ..Default::default() };
        let (mut last, mut units, mut done, mut size) = (None, 0, 0, 0);
        while let Some(part) = parts.next() {
            let from = units + len(&short[done..part.start()]);
            done = part.end();
            units = from + len(part.all());
            let piece = if part.all().is_ascii() { std::borrow::Cow::Borrowed(part.all()) } else { re!(r"(?<=.)[•·]", "g").replace(part.all(), "") };
            let word = if piece.bytes().any(|c| c.is_ascii_alphanumeric()) {
                word_of(&piece)
            } else {
                let inside = last == Some(part.start()) && parts.peek().is_some_and(|m| m.start() == done);
                let mark = match piece.as_ref() {
                    "+" => "&",
                    "\t" => "|",
                    "[" => "(",
                    "]" => ")",
                    "–" | "—" => "-",
                    "•" | "·" => ";",
                    s => s,
                };
                // 'Multi-point' is one thing, and 'pads - front' two.
                if (inside && matches!(mark, "'" | "." | "-")) || !re!(r"^[,;.|/:()&-]$").test(mark) {
                    continue;
                }
                mark.into()
            };
            if size > 0 {
                plain.text.push(' ');
                size += 1
            }
            plain.places.push((size, right.place(from), right.place(units - 1) + 1));
            plain.text.push_str(&word);
            size += len(&word);
            last = Some(done)
        }
        plain.into()
    })
}

bridge! {
"alike"=>|g|say(alike(&g.get::<String>(0)?)),
"isKnown"=>|g|say(is_known(&g.get::<String>(0)?)),
"isTradeWord"=>|g|say(is_trade_word(&g.get::<String>(0)?)),
"isWritten"=>|g|say(is_written(&g.get::<String>(0)?)),
"isUsed"=>|g|say(is_used(&g.get::<String>(0)?)),
"respaced"=>|g|say(respaced(&g.get::<String>(0)?)),
"plainOf"=>|g|say(plain_of(&g.get::<String>(0)?)),
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn remembers_even_a_miss() {
        let calls = std::cell::Cell::new(0);
        let lookup = remembered(|word| {
            calls.set(calls.get() + 1);
            word.strip_suffix('s').map(str::to_owned)
        });
        assert_eq!(lookup("motor"), None);
        assert_eq!(lookup("motor"), None);
        assert_eq!(lookup("motors").as_deref(), Some("motor"));
        assert_eq!(calls.get(), 2);
    }
    #[test]
    fn knows_words_with_misread_letters() {
        assert!(is_written("replaced"));
        assert!(!is_written("f1lters"));
        assert!(is_used("f1lters"));
        let p = plain_of("🚗 FI LTER OILCHANGE");
        assert_eq!(p.text, "filter oil replace");
        assert_eq!((p.at(0), p.end(6), p.at(7)), (3, 10, 11));
    }
    #[test]
    fn remembers_until_taught() {
        let mut s = speller(Some(5));
        assert_eq!(s.almost("cange"), None);
        s.learn("change", Some("replace"));
        assert!(s.is_cut("cange"));
        assert_eq!(s.almost("cange").as_deref(), Some("replace"));
        s.keep("charger");
        assert_eq!(s.exact("charger"), Some("charger"));
    }
    #[test]
    fn puts_spaces_back() {
        let line = "É FI LTER OILCHANGE";
        let p = plain_of(line);
        assert_eq!(p.text, "filter oil replace");
        assert_eq!((p.at(0), p.end(6)), (2, 9));
        assert_eq!(respaced("REPLACED4 TIRES").text, "REPLACED 4 TIRES");
    }
}
