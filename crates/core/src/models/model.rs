/// What the owner's manual of one model says about its care.
#[serde_with::skip_serializing_none]
#[derive(Clone, Copy, Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Model {
    /// '2008 Pontiac Torrent'
    pub name: &'static str,
    /// A car is one of these if all words and one of the years are in its name.
    pub words: &'static [&'static str],
    pub years: &'static [f64],
    pub manual: Manual,
    /// The engines it came with, if there were several.
    pub engines: &'static [ModelEngine],
    /// How the car itself asks for service.
    pub display: Display,
    /// What the manual counts as a hard life: 'towing often, or …'
    pub hard: &'static str,
    pub care: &'static [CareLine],
    /// What to buy and what to set, by job.
    #[serde(serialize_with = "serialize_facts")]
    pub facts: &'static [(&'static str, &'static [Fact])],
    /// Good to know, in the words of an owner.
    pub tips: &'static [&'static str],
}
fn serialize_facts<S: serde::Serializer>(facts: &&[(&str, &[Fact])], s: S) -> Result<S::Ok, S::Error> {
    s.collect_map(facts.iter().copied())
}
#[serde_with::skip_serializing_none]
#[derive(Clone, Copy, Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Manual {
    pub name: &'static str,
    pub url: &'static str,
}
#[serde_with::skip_serializing_none]
#[derive(Clone, Copy, Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModelEngine {
    pub id: &'static str,
    /// '3.4-liter V6'
    pub name: &'static str,
    /// How to tell which one it is.
    pub tell: &'static str,
}
#[serde_with::skip_serializing_none]
#[derive(Clone, Copy, Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Display {
    /// 'Maintenance Minder'
    pub name: &'static str,
    /// What it does, in one or two sentences.
    pub what: &'static str,
    pub codes: &'static [DisplayCode],
    /// How to set it back once the work is done.
    pub reset: &'static [&'static str],
}
#[serde_with::skip_serializing_none]
#[derive(Clone, Copy, Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DisplayCode {
    /// What the display shows: 'A', '1'. An id for a light without a code.
    pub id: &'static str,
    /// 'Code A' or 'Change engine oil'
    pub name: &'static str,
    /// What the manual wants done then.
    pub means: &'static str,
    pub jobs: &'static [&'static str],
}
#[serde_with::skip_serializing_none]
#[derive(Clone, Copy, Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CareLine {
    pub job: &'static str,
    /// Whichever comes first.
    pub every: Option<Interval>,
    /// Instead of `every` for a car with a hard life.
    pub hard: Option<Interval>,
    /// Along with every oil change, or with every second one.
    pub with_oil: Option<f64>,
    /// Ids of the display's codes that ask for it.
    pub codes: Option<&'static [&'static str]>,
    /// Where the manual says so. `null` if it doesn't, and this is a rule of thumb.
    #[serialize_always]
    pub page: Option<&'static str>,
    pub note: Option<&'static str>,
}
#[serde_with::skip_serializing_none]
#[derive(Clone, Copy, Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Interval {
    pub km: Option<f64>,
    pub months: Option<f64>,
}
#[serde_with::skip_serializing_none]
#[derive(Clone, Copy, Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Fact {
    /// 'Amount with a new filter'
    pub name: &'static str,
    pub value: &'static str,
    /// Only for this engine.
    pub engine: Option<&'static str>,
    /// Only with all-wheel drive.
    pub drive: Option<Drive>,
    /// What gets bought by it. Missing for what only has to be set or known.
    pub supply: Option<OneOrMany>,
    /// What the value says about the supply, if it isn't what the store has to be asked for. `amount`: how much the car
    /// takes. `new`: the job takes a new one every time. `where`: where it stands on the car. `none`: there is nothing to buy.
    pub tells: Option<Tells>,
}
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum Drive {
    TwoWheel,
    FourWheel,
}
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum Tells {
    Amount,
    New,
    Where,
    None,
}
#[derive(Clone, Copy, Debug, serde::Serialize)]
#[serde(untagged)]
pub enum OneOrMany {
    One(&'static str),
    Many(&'static [&'static str]),
}
impl OneOrMany {
    pub fn list(&self) -> &[&'static str] {
        match self {
            Self::One(one) => std::slice::from_ref(one),
            Self::Many(all) => all,
        }
    }
}
bridge! {}
