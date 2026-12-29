/** Puts what stands on a paper into plain words: 'RPLCD FRT BRK PAD5' becomes 'replace front brake pad'. */

export interface Plain {
  /** Small letters, one space between two words, and marks such as ',' or '/' standing alone. */
  text: string;
  /** Where the word at this place of `text` begins in the line. */
  at(index: number): number;
  /** Where the word before this place of `text` ends in the line. */
  end(index: number): number;
}

/** Each plain word with whatever shops write for it. Endings such as -s, -ed and -ing need no word of their own. */
const WORDS = `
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
`;

/** Words a receipt also has. They look a little like others here, and stay what they are. */
const OTHERS = `pull adjuster cleaner painter installer sealer heater spacer balancer sprayer detailer welder blender polisher trimmer loader filler cooler charger changer washers rotary notation bolt boost bearing banner better butter barrel charged chance challenge clamp cleared closed condition cover customer
engineer fitter fitting flange grade hour house installer light mister month motors noted parts paid pipe plate price print rail referred relay replica retail road route seal service
spring state stater store tail tax tight title total trailer trans unit valve value wheeler wiped wiring worker works states status tester tread trade brand grand brace additional latest topped transfer radio radios bought
absorbent actuator additive ballast booster bracket carriage conditioner connection controller cylinder emergency gauge hardware harness linkage manifold master nozzle parking protector pulley reservoir runner sealant separator solenoid tensioner thermostat transmitter treatment
mounts motorcraft member batter recheck rechecked retorque injection injector inspector instead instant rotating shift shield shipping stem steel`;

/** Words that the rules for jobs ask for as they are, to find them again in pieces: 'OIL C AP'. */
const SOUGHT = `advance after again alarm alone already also apart ball beam because before bent bigger binding black blanket blew blower board both bottle box broken buckle build built bumper burnt but bypass came camera can cap car card carpet carrier case caused causing cell
chain champion chassis clip clips clock clunk cluster clutch coconut coffee cold comes concern corn correct cowl crank dark date dead decal declined depth did different dirty dodge does done dot down draw dress dressing drift drop duct due during dust duty each eight elbow
emblem end enough entire erratic fail fault fell fender few field fine five flap flat float flow for force found frame freeze fresh from frozen fully fuse gates general getting glass glow goes going gold gone good got grille grind grinding guard guide gun half halogen
hand handle hatch heavy her him his hit hitch hoist hook horn hot how hub idler inlet inline inner inside into iron issue item its jack jerk jet job jobs keep kept kind knob labor laptop larger last leather led lens lid lift lifter lighter liner link little load look loose loss
loud low lower map maps mark massage mat matching micro minute mirror missing mixed mixing moon more most mower named needed never next noise noisy normal not noticed now nut off okay old olive one ones only onto out outer outlet output over own owner oxygen pack pair pan panel
part peanut pedal phone ping piston plan plus pocket pool port post pound power pulsate pushrod quarter radar range regular relief report reward rib ride rim rivet rocker rod rough routine rust rusty same saver scrap screw sender several shaft shake she shine shop shroud side
signal since six skid slave sleeve slip smaller smell socket soft some sometimes soon spare speaker spec speed spill spin splash squeak squeal stain stereo stop strap streak stuck stud sun support swollen tech temp tender that the their them then these they thin thing this those
thread three threw tie today toe together too took tool top torn tracker tray trim tube twice two type under unlimited until upper using usual vent version via vibrate visit visor wander warm warmer was watch weak weight well were wet when where which while white whole will winch
window without womens won words worn year yearly yes yoke`;

/** The longer ones are also found with a wrong letter. */
const LONGER = `accumulator aftermarket alkaline amplifier antenna camshaft carburetor catalyst compartment complete completed component console consumption contaminated contamination converter corrected correctly corrosion crankshaft crossmember crossover dipstick discolored
disconnect distributor electronics essential expansion factory fastener finished flywheel furnace generator genuine headliner humidifier immediately indicator inflator infotainment insulator intercooler interstate isolator lifetime metallic navigation original overflow
overhaul overnight performed platinum plenum position problem professionally properly quality recommended refrigerator refurbished regulator remanufactured reported residue resistor resonator retainer retractor schedule shifter shudder snorkel stabilizer storage striker
subwoofer successfully suggested sunroof supercharger technician temperature thoroughly traction trouble tumbler vacuum ventilation vibration voltage warning`;

/** Ordinary words that also look a little like others. No rule asks for them, so no other word is taken for a misread one of these. */
const ORDINARY = `reail holder folder colder older bolder spider spilled spline cutter putting clearing bending sending spending lending vending waited waiter waiver reused writing walking option season setting string silent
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
billings butler caliber charles collins cooper freeman heather miller primacy tanner turner walter`;

/** What stands for several words, or only means something with its marks. Nothing gets longer here, so that every place in the line stays where it is. */
const SHORT: readonly [short: RegExp, plain: string][] = [
  [/(?<=\d ?)m m\b/g, 'mm'],
  [/(?<=\b(?:of|add|added|replaced?|installed))\.(?=\d)|(?<=\btop(?:ped)?)\.(?=off\b)/g, ' '],
  [/\bignition c[ -]?oil/g, 'ignition coil'],
  // With a letter missing, some things turn into others: 'IGNITION OIL', 'R&R OILS CYL 3', 'key ob battery', 'syn bled', 'Pad 09/24/2024 with check'.
  [/\bignition oil\b/g, 'ign coil'],
  [/\boils(?= cyl)/g, 'coil'],
  [/\bkey (?:fo|fb|ob)\b/g, 'fob'],
  [/(?<=\bsyn(?:th(?:etic)?)? )bled\b/g, 'xx'],
  [/\bpad(?= (?:\d{1,2}[/.-]\d|on \d|by\b|in full\b|with (?:check|cash|card|visa)\b))/g, 'xx'],
  [/\bcamp aign/g, 'campaign'],
  [/\bf[ -]rot\b/g, 'front'],
  // 'PAGE 1OF 2' is no lube, oil and filter.
  [/\b(?:page\W{0,2}\w{0,2}|1) ?of(?= ?\d{1,2}(?!\w))/g, 'xx'],
  [/(?<=[a-z])\(e?s\)/g, ''],
  [/\bac[ -]?delco\b/g, 'acdelco'],
  [/\ba ?[/.] ?c\b\.?|\bair[ -]?cond(?:itioning|itioner|itioned|\.)?(?![a-z])/g, 'ac'],
  [/\br ?(?:&|\+|\/|and) ?r\b|\brem(?:oved?)?\.? ?(?:&|\+|\/|and) ?repl(?:aced?)?\b/g, 'rnr'],
  // The same part goes in again, unless they say that it is a new one.
  [/\br ?(?:&|\+|\/) ?i\b|\brem(?:oved?|oving|oval)?\.? ?(?:&|\+|\/|,|and) ?re-?inst(?:all(?:ed|ing|ation)?)?\b|\brem(?:oved?|oving|oval)?\.? ?(?:&|\+|\/|and) ?inst(?:all(?:ed|ing|ation)?)?\b(?!(?: [\w-]+){0,2} (?:new|another|reman\w*|rebuilt|used)\b)/g, 'rni'],
  [/\bre-?inst(?:all(?:s|ed|ing|ation)?)?\b/g, 'reinst'],
  // 'Plugs look new' and 'air filter is new' are praise.
  [/\b(?:looks?|looked|looking|is|are|was|were|still|nearly|almost|like) (?:like |still |almost |nearly |as good as )?new\b/g, 'good'],
  // 'Topped the coolant off' and 'aired them up'
  [/\b(?:aired|pumped)(?= (?:[a-z/&,-]+ ){1,6}?up\b)/g, 'set'],
  [/(?<=\b(?:topped|set|filled) (?:[a-z/&,-]+ ){1,6})(?:off|up)\b/g, ''],
  [/\btopped\b(?! ?-?(?:off|up)\b)/g, 'topoff'],
  // 'Battery 94R incl. recycling fee' and 'tires, disposal included' are new ones.
  [/(?:\b(?:incl\b\.?|includ(?:es|ed|ing)|with|plus) |\bw\/ ?|\+ ?)(?:(?:the|all|old|battery|batt|tires?|core|env|environmental|state|recycling|disposal) )*(?:fees?|recycling|disposal|deposit)\b(?! of\b)/g, ''],
  [/[,;(-] ?(?:(?:battery|batt|tires?|core|env|environmental|state|recycling|disposal) )*(?:fees?|recycling|disposal|deposit) (?:is |are )?incl(?:uded)?\b\.?/g, ''],
  // 'PS-10-004' is the number of a job, and 'PS' alone the short name of many things.
  [/\bps\b(?=[ -]?\d|(?!.{0,25}\b(?:fl|fld|flds|fluids?|flush|flsh|pump|pmp|hoses?|system|sys|rack|lines?|leak|belts?|svc|service|reservoir|res|cooler)\b))(?<!\b(?:flush|flushed|bleed|bled|service|serviced|topped off|top off|check|checked|chk|fill|filled|drain) (?:the )?ps)/g, 'xx'],
  [/\bp ?\/ ?s\b|\bpwr\.? ?(?:strg|steer(?:ing)?|str)\b/g, 'ps'],
  [/\bt[ /-]?case\b|\b(?:x-?fer|tfr|trf|trans) ?case\b/g, 'tcase'],
  [/\bt[ -]belt\b/g, 'tbelt'],
  // '1 L OF WATER' is no such service.
  [/\bl(?:\. ?o\. ?|\.?o\.?|o )f\b\.?|\bl ?\/ ?o ?\/ ?f\b/g, 'lof'],
  [/\bm ?[&/] ?b\b/g, 'mnb'],
  [/\bd ?[&/] ?f\b/g, 'dnf'],
  [/\ba\/t(?= ?(?:fl|trans|filter|serv|svc|drain))/g, 'atx'],
  [/\bm\/t(?= ?(?:fl|trans|serv|svc|drain))/g, 'mtx'],
  [/\bw\/s\b/g, 'wsh'],
  [/\bn\/c\b|\bno charge\b/g, 'noc'],
  [/\bf ?[&/] ?r\b/g, 'fnr'],
  [/\bl\/f\b/g, 'lf'],
  [/\br\/f\b/g, 'rf'],
  [/\bl\/r\b/g, 'lr'],
  [/\bw\/(?=\w)/g, 'w'],
  [/\banti[ -]freeze\b/g, 'antifreeze'],
  [/\btop(?:ped|ping|s)?[ -]?(?:off|up)\b/g, 'topoff'],
  // The test for the emissions in Ohio, and not the end of a word before a check or a way to pay.
  [/(?<!\b(?:by|via|with|paid) )(?:\be-?checks?\b|(?<=(?:^|[,;:.&(-] ?|\b(?:ohio|the|an|passed|annual|yearly|state|emissions?) ))e checks?\b)/g, 'smog'],
  // A tire that is bald is worn, but 'ROT & BALD' means balanced.
  [/\bbald\b(?! (?:all|four|4)\b)(?<!\b(?:mount|mounted|mnt|mntd|rot|rotate|rotated|rotation)\W{1,3}(?:and )?bald)/g, 'worn'],
  // Old rubber rots. Only 'ROT TIRES' and 'TIRE ROT' are about wheels that change places.
  [/\b(?:dry|wood|weather|sidewall|frame|floor|rust|rusty|rusted)(?: ?(?:and|&|\/|,|-))? ?rot(?:s|ted|ting|ten)?\b|\brot(?:ted|ting|ten)\b|\brot(?= (?:in|on|at|around|under|through|holes?|repair)\b)/g, 'bad'],
  // 'Headlight out, replaced bulb' and 'wipers inop'.
  [/(?<=\b(?:lights?|headlights?|taillights?|bulbs?|lamps?|headlamps?|beams?|blinkers?|signals?)) (?:(?:is|was|are|were) )?(?:burn(?:ed|t) out|out|blown|dim)\b(?=\s*(?:[,;.&-]|$|(?:and|replaced|installed|repl)\b))/g, ' bad'],
  [/\binop(?:erative|erable)?\b|\b(?:not|isn'?t|aren'?t|won'?t|don'?t|doesn'?t|do not|does not) (?:work(?:ing)?|function(?:ing)?)\b/g, 'bad'],
  // 'Wipers stay on, replaced switch': nobody has put them on.
  [/\b(?:stays?|stayed|comes?|came|turns?|turned|goes|remains?) on\b/g, 'bad'],
  // It loses its charge, and nobody has drained it.
  [/(?<=\bbattery )(?:drain|draw)\b/g, 'weak'],
  // The look at the finished work: 'Quality checked and welded exhaust pipe', 'performed inspection and replaced fuel pump'.
  [/\bquality[ -]?(?:check|control|inspect)(?:ed|ion|s)?\b|\bverif(?:y|ied) (?:(?:all|the|proper|correct|customers?|cust) )*(?:repairs?|fix|operations?|work|concerns?|complaints?)\b|\b(?:performed|completed|did|finished) (?:(?:an?|the|our|your|requested) )*inspections?(?= ?(?:[,;.&-]|and\b|$))/g, 'good'],
  // It checks nothing but how the car drives: 'Test drove, left rear shock is seeping'.
  [/\b(?:test|road)[ -]?dr[io]v(?:e|en|ing)\b|\b(?:road|rad|rod|oad|roa)[ -]?test(?:ed|ing|s)?\b/g, 'tstdrv'],
  [/\bunder[ -](?:body|carriage|chassis)\b/g, 'underbody'],
  // Nobody has put anything on, and nobody has serviced anything: 'TRANS PULLED, SEE SERVICE NOTES'.
  [/\bspin[ -]?on\b|\b(?:e[ -])?service(?= (?:manuals?|notes?|bulletins?|info(?:rmation)?|advis[eo]rs?|writers?|dep(?:artmen)?t|histor(?:y|ies)|records?|cent(?:er|re)|contracts?|agreements?)\b)|\be[ -]service\b/g, 'xx'],
];

/** Letters and digits that look alike in print become the same sign. */
export const alike = (text: string): string => text.replace(/[01|!568$29]/g, (sign) => ({ '0': 'o', '1': 'l', '|': 'l', '!': 'l', '5': 's', '$': 's', '6': 'g', '8': 'b', '2': 'z', '9': 'g' })[sign] ?? sign).replaceAll('i', 'l');

/** Keeps what was made of a text, because every rule asks about the same lines again. */
export function remembered<T>(make: (text: string) => T): (text: string) => T {
  const known = new Map<string, T>();
  return (text) => {
    if (known.has(text)) return known.get(text)!;
    if (known.size > 3000) known.clear();
    const made = make(text);
    known.set(text, made);
    return made;
  };
}

/** Finds longer words again when one of their letters was misread, is missing or is one too many. `least`: how many letters have to be left. */
export function speller(least = 6) {
  const known = new Map<string, string>();
  const ordinary = new Map<string, string>();
  let almost = remembered(search);
  /** Every longer word without one of its letters. */
  const nearly = new Map<string, string>();
  function search(shape: string): string | undefined {
    if (shape.length < least) return undefined;
    const near = nearly.get(shape);
    if (near) return known.get(near);
    if (shape.length < 6) return undefined;
    for (let at = 0; at < shape.length; at += 1) {
      const less = shape.slice(0, at) + shape.slice(at + 1);
      const same = less.length > 5 ? known.get(less) : undefined;
      if (same) return same;
      const other = nearly.get(less);
      if (other && other.length === shape.length && differ(other, shape)) return known.get(other);
    }
    return undefined;
  }
  return {
    learn(word: string, means = word): void {
      almost = remembered(search);
      const shape = alike(word);
      if (!known.has(shape)) known.set(shape, means);
      if (shape.length < 6) return;
      for (let at = 0; at < shape.length; at += 1) {
        const less = shape.slice(0, at) + shape.slice(at + 1);
        if (!nearly.has(less)) nearly.set(less, shape);
      }
    },
    /** A word that is right as it is, and that nothing else is corrected to. */
    keep: (word: string): unknown => ordinary.set(alike(word), word),
    /** What a word means that was read letter by letter. */
    exact: (shape: string) => known.get(shape) ?? ordinary.get(shape),
    /** What it means with one letter wrong, missing, too many or swapped with the next one. */
    almost: (shape: string) => almost(shape),
    /** Whether it is a longer word without one of its letters, as in 'cange'. */
    isCut: (shape: string) => nearly.has(shape),
  };
}

function differ(a: string, b: string): boolean {
  const wrong = [...a].flatMap((sign, at) => (sign === b[at] ? [] : [at]));
  const [first = 0, second = 0] = wrong;
  return wrong.length === 1 || (wrong.length === 2 && second === first + 1 && a[first] === b[second] && a[second] === b[first]);
}

const plain = new Map<string, string>();
const spelling = speller(5);

function learn(word: string, means: string): void {
  if (!plain.has(word)) plain.set(word, means);
  spelling.learn(word, means);
}
for (const line of WORDS.trim().split('\n')) {
  const [means = '', others = ''] = line.split(':');
  for (const word of [...(means.includes(' ') ? [] : [means]), ...others.split(' ').filter(Boolean)]) learn(word, means);
}
for (const word of OTHERS.split(/\s+/)) learn(word, word);
for (const word of LONGER.split(/\s+/)) learn(word, word);
for (const word of ORDINARY.split(/\s+/)) spelling.keep(word);
/** Words that have nothing to do with the trade. */
const common = new Set<string>();
for (const word of `${SOUGHT} ${LONGER} ${ORDINARY}`.split(/\s+/)) {
  if (!plain.has(word)) plain.set(word, word);
  common.add(alike(word));
}

const ENDINGS: readonly [ending: RegExp, instead: string][] = [
  [/(?<!s)s$/, ''], [/es$/, ''], [/ies$/, 'y'], [/(?<=e)d$/, ''], [/ed$/, ''], [/(.)\1ed$/, '$1'], [/ing$/, ''], [/ing$/, 'e'], [/(.)\1ing$/, '$1'],
];

/** What is found for a word or, if there is nothing, for the same one without its ending. */
function endingOff<T>(word: string, find: (word: string) => T | undefined): T | undefined {
  const known = find(word);
  if (known !== undefined) return known;
  for (const [ending, instead] of ENDINGS) {
    const less = word.replace(ending, instead);
    const found = less !== word && less.length > 2 ? find(less) : undefined;
    if (found !== undefined) return found;
  }
  return undefined;
}

/** Whether a word is one that shops use, as it is. */
export const isKnown = (shape: string): boolean => endingOff(shape, spelling.exact) !== undefined;
/** The same, but not for ordinary words. A shop can be called by one: 'Mission Tire & Auto'. */
export const isTradeWord = (shape: string): boolean => endingOff(shape, (one) => (common.has(one) ? undefined : spelling.exact(one))) !== undefined;
/** Whether shops use a word that nobody has changed yet, letter by letter. */
export const isWritten = (word: string): boolean => plain.has(word) || (word.length > 2 && endingOff(word, (one) => plain.get(one)) !== undefined);
/** The same for one that may have letters which only look alike. */
export const isUsed = (word: string): boolean => isWritten(word) || (word.length > 2 && isKnown(alike(word)));

/** What is short for something, as 'trans', 'ins' and 'st' are, can also be a piece of a word. */
function isShort(word: string): boolean {
  const means = plain.get(word) ?? '';
  let at = -1;
  return means.length > word.length && [...word].every((letter) => (at = means.indexOf(letter, at + 1)) >= 0);
}

/** A text with its spaces put right. */
interface Mended {
  text: string;
  /** Where the sign at this place of `text` stood before. */
  place(index: number): number;
}

interface Letters {
  word: string;
  places: readonly number[];
}

const RUN = /(?<![a-z\d'’])[a-z]+(?:[ -][a-z]+)*(?![a-z'’])/gi;
/** Words this short can be anything, but these turn around what a sentence says: 'n ot needed', 'customer sa id no'. */
const TURNS = /^(?:not?|said|decl|ok|of)$/;
/** 'LINE D' of a repair order is right as it is. */
const APART = /^(?:lined|bat|cat)$/;
/** Words that are right although no rule asks for them. */
const LITTLE = /^(?:[ai]|a[nst]|be|by|do|go|he|i[fnst]|m[ey]|no|o[fnr]|so|to|u[ps]|we)$/;
/** The only words this short that are looked for in 'NEWOILFILTER'. More of them would come out of any name. */
const SMALL = /^(?:abs|add|air|all|and|bad|cap|car|fan|for|gas|key|kit|new|not|off|oil|old|pad|pan|set|the|top|two|was)$/;
/** Behind these comes how many it were: 'REPLACED4 TIRES'. After others it can be a code, as in 'COUPON LUBE10'. */
const COUNTED = /^(?:add(?:ed)?|balanced?|declined|install(?:ed)?|mount(?:ed)?|needs?|of|replaced?|rotated?|set|with)$/;
/** Other words begin with these: an 'underinflated' tire hasn't been inflated by anybody. */
const BEGINNINGS = /^(?:com|con|dis|inter|man|mis|non|out|over|pan|per|pre|sub|super|trans|under)$/;

/**
 * Text recognition sees gaps inside of words and misses the ones between them: 'FI LTER', 'BLADE SINSTALLED', 'werenot'.
 * Only what is no word of a shop or of `rules` is put together or cut, and only if such words come out of it. `areApart`
 * tells which ones nobody writes as one, because a 'deadline' is no dead line.
 */
export function mender(rules: Pick<ReturnType<typeof speller>, 'exact'>, areApart: (words: readonly string[]) => boolean): (text: string) => Mended {
  const isWord = (word: string): boolean => isWritten(word) || (word.length > 2 && endingOff(word, (one) => (rules.exact(alike(one)) === one ? one : undefined)) !== undefined);
  /** The same if some of its letters only look alike. */
  const isLike = (word: string): boolean => isUsed(word) || (word.length > 2 && endingOff(alike(word), rules.exact) !== undefined);
  /** One of the words that were written without a space. 'Discovered' has nothing to do with a disc, so the only ending here is a plural. */
  const isPart = (word: string): boolean =>
    word.length === 3 ? SMALL.test(word) : !BEGINNINGS.test(word) && !isShort(word) && [word, word.replace(/(?<!s)s$/, '')].some((one) => plain.has(one) || rules.exact(alike(one)) === one);
  /** The words that some letters are made of, as few as possible. A letter alone can be the code of a service, so none may be left over. */
  const cut = remembered((letters: string): readonly string[] | undefined => {
    if (letters.length < 7) return undefined;
    const ways: (readonly string[] | undefined)[] = [[]];
    for (let end = 3; end <= letters.length; end += 1) {
      for (let from = Math.max(0, end - 14); from <= end - 3; from += 1) {
        const [way, other, word] = [ways[from], ways[end], letters.slice(from, end)];
        if (way && (!other || way.length + 1 < other.length) && isPart(word)) ways[end] = [...way, word];
      }
    }
    const words = ways[letters.length];
    return words && areApart(words) ? words : undefined;
  });
  const isFine = remembered((word: string): boolean => word.length > 1 && !isShort(word) && (isWord(word) || isLike(word)));
  const isNothing = remembered((word: string): boolean => !isFine(word) && cut(word) === undefined);
  const apart = ({ word, places }: Letters): Letters[] => {
    let to = 0;
    return (isFine(word) ? undefined : cut(word))?.map((part) => ({ word: part, places: places.slice(to, (to += part.length)) })) ?? [{ word, places }];
  };
  /** The gap between two words may stand at the wrong place. Short ones would come out of anything: 'tests hows' of 'test shows'. */
  const isMoved = (some: readonly Letters[], whole: string, isAlone: boolean): boolean =>
    cut(whole)?.length === 2 && cut(whole)!.some((word) => word.length > 6) && (isAlone || (some.length === 2 && some.some(({ word }) => word.length > 6 && isNothing(word))));
  function isWhole(some: readonly Letters[], whole: string, isAlone: boolean): boolean {
    // 'L O F' is a service, and '1 L OF WATER' isn't.
    if (whole === 'lof') return some.length === 3;
    if (TURNS.test(whole) || APART.test(whole)) return isAlone && !APART.test(whole);
    const isLittle = some.map(({ word }) => LITTLE.test(word));
    // Right words can also make another one: 'a part', 'no w', 'and so on'. The longer it is, the less that happens.
    const least = isAlone ? (isLittle.every(Boolean) ? 5 : isLittle[0] ? 4 : 3) : some.every(({ word }, at) => isLittle[at] || isFine(word)) ? 7 : 5;
    return !some.every(({ word }) => isFine(word)) && whole.length >= least && (isWord(whole) || (isAlone && whole.length > 4 && isLike(whole)));
  }
  function together(words: Letters[]): Letters[] {
    // 'REAR S HOES' has to become shoes before the S can go to the rear.
    for (const isAlone of [true, false]) {
      for (let at = 0; at < words.length; at += 1) {
        for (let many = 2; many <= 4 && at + many <= words.length; many += 1) {
          const some = words.slice(at, at + many);
          if (isAlone && !some.every(({ word }) => isNothing(word))) continue;
          const whole = { word: some.map(({ word }) => word).join(''), places: some.flatMap(({ places }) => places) };
          if (!isWhole(some, whole.word, isAlone) && !isMoved(some, whole.word, isAlone)) continue;
          words.splice(at, many, whole);
          break;
        }
      }
    }
    return words.flatMap(apart);
  }
  return remembered((text) => {
    let [right, done] = ['', 0];
    const places: number[] = [];
    const add = (word: string, from: readonly number[]) => {
      right += word;
      places.push(...from);
    };
    const upTo = (end: number) => add(text.slice(done, end), Array.from({ length: end - done }, (_, at) => done + at));
    for (const { 0: run, index } of text.matchAll(RUN)) {
      const words = [...run.matchAll(/[a-z]+/gi)].map(({ 0: word, index: from }): Letters => ({ word: word.toLowerCase(), places: Array.from(word, (_, at) => index + from + at) }));
      const [last, next = ''] = [words.at(-1)!.word, /^\d+/.exec(text.slice(index + run.length))?.[0]];
      const isGlued = next !== '' && COUNTED.test(last);
      if (next !== '' && !isGlued) words.pop();
      const mended = together([...words]);
      if (mended.length === words.length && !isGlued && mended.every(({ places: own }, at) => own === words[at]!.places)) continue;
      upTo(index);
      mended.forEach(({ places: own }, at) => {
        if (at > 0) add(text[own[0]! - 1] === '-' ? '-' : ' ', [own[0]!]);
        add(own.map((place) => text[place]).join(''), own);
      });
      done = next !== '' && !isGlued ? (words.at(-1)?.places.at(-1) ?? index - 1) + 1 : index + run.length;
      if (isGlued) add(' ', [done]);
    }
    if (done === 0) return { text, place: (index) => index };
    upTo(text.length);
    return { text: right, place: (index) => places[index] ?? text.length };
  });
}

/** 'OILCHANGE' and 'CABINAIRFILTER', because text recognition often misses the space. */
function apart(shape: string): string | undefined {
  if (shape.length < 7) return undefined;
  const number = /^\d{1,2}(?=[a-z]{6})/.exec(shape)?.[0] ?? '';
  const ways: (string | undefined)[] = [number];
  const letters = shape.slice(number.length);
  for (let end = 3; end <= letters.length; end += 1) {
    for (let from = Math.max(0, end - 14); from <= end - 3; from += 1) {
      const before = from === 0 ? number : ways[from];
      if (before === undefined) continue;
      const word = endingOff(letters.slice(from, end), spelling.exact);
      if (word === undefined) continue;
      const way = `${before} ${word}`.trim();
      const other = ways[end];
      if (other === undefined || way.split(' ').length < other.split(' ').length) ways[end] = way;
    }
  }
  return ways[letters.length];
}

/** 'Cabin' with one letter wrong or missing. Other words are too short for that, but without this one its filter would be the engine's. */
const CABIN = /^(?:.?abln|c.?bln|ca.?ln|cab.?n|cabl.?)$/;

/** What a word stands for, and the word itself if nobody knows it. */
const wordOf = remembered((word: string): string => {
  if (!/[a-z]/.test(word)) return word;
  const shape = alike(word);
  // 'b12', 'b1b' and '5w30' are no words, however much they look like some.
  const isWord = word.replace(/[^a-z]/g, '').length * 2 >= word.length && word.length > 2 && !/^[ab]\d+[ab]$/.test(word);
  return endingOff(word, (one) => plain.get(one)) ?? (isWord ? (endingOff(shape, spelling.exact) ?? (CABIN.test(shape) ? 'cabin' : undefined) ?? (shape.length > 8 ? spelling.almost(shape) : undefined) ?? apart(shape) ?? spelling.almost(shape)) : undefined) ?? word;
});

const MARKS: Readonly<Record<string, string>> = { '+': '&', '\t': '|', '[': '(', ']': ')', '–': '-', '—': '-', '•': ';', '·': ';', '*': '' };

export const respaced = mender(spelling, (words) => words.some((word) => word.length > 3 && spelling.exact(alike(word)) !== undefined));

export const plainOf = remembered((line: string): Plain => {
  const { text: right, place } = respaced(line.toLowerCase().replaceAll('’', "'"));
  let short = right;
  for (const [words, instead] of SHORT) short = short.replace(words, (found) => instead.padEnd(found.length));
  // Cameras see a dot where dirt is: 'ROT•OR'.
  const parts = [...short.matchAll(/[a-z0-9]+(?:[•·][a-z0-9]+|\.\d+)*|[^\sa-z0-9]|\t/g)].map((found) => ({ text: found[0].replace(/(?<=.)[•·]/g, ''), from: found.index, to: found.index + found[0].length }));
  const words: Word[] = [];
  parts.forEach(({ text, from, to }, index) => {
    const isWord = /[a-z0-9]/.test(text);
    const next = parts[index + 1];
    const isInside = !isWord && words.at(-1)?.to === from && next?.from === to;
    if (isWord) return words.push({ text: wordOf(text), from, to });
    const mark = MARKS[text] ?? text;
    // 'Multi-point' is one thing, and 'pads - front' two.
    if (mark === '' || (isInside && /^['.-]$/.test(mark)) || !/^[,;.|/:()&-]$/.test(mark)) return undefined;
    return words.push({ text: mark, from, to });
  });
  let text = '';
  const starts = words.map((word) => {
    const start = text === '' ? 0 : text.length + 1;
    text += (text === '' ? '' : ' ') + word.text;
    return start;
  });
  const wordAt = (index: number) => words[Math.max(0, starts.findLastIndex((start) => start <= index))];
  const endOf = (word: Word | undefined) => (word ? place(word.to - 1) + 1 : line.length);
  return { text, at: (index) => place(wordAt(index)?.from ?? 0), end: (index) => endOf(wordAt(Math.max(0, index - 1))) };
});

interface Word {
  text: string;
  from: number;
  to: number;
}
