//! The cars in one Glovebox folder. Every tool gets to them through here.
use crate::{
    finding::{car_named, key_of},
    pen::{Pen, Step, opposite},
};
use glovebox_core::{
    format::Units,
    now::{CarNow, car_now},
    records::{GloveboxRecord as Record, Paper, Writer, cars_in, merge, only, papers_in},
    versions::same_records,
};
use glovebox_files::{
    Done, Trouble,
    papers::{Arrived, SETTLED, are_new, in_words, is_aside, is_at, is_in_inbox, read_inbox, remove_file},
    records::read_folder,
};
use std::{
    collections::{HashMap, HashSet},
    ops::Deref,
    path::PathBuf,
    thread::sleep,
    time::Duration,
};

/// What the folder has, of all cars.
pub struct Everything {
    pub root: PathBuf,
    pub records: Vec<Record>,
    /// Files that nobody has filed yet, the first that came in first.
    pub inbox: Vec<Arrived>,
    /// Files of Glovebox that can't be read.
    pub unreadable: Vec<String>,
}
/// A car as it is now, and what else is in the folder.
pub struct Found {
    pub now: CarNow,
    pub all: Everything,
    pub units: Units,
    /// The version in a browser keeps a copy of everything, and puts back what is gone from the folder.
    pub copied: bool,
}
impl Deref for Found {
    type Target = CarNow;
    fn deref(&self) -> &CarNow {
        &self.now
    }
}
impl Found {
    /// Another car from the same look into the folder.
    pub fn cars_now(&self, id: &str) -> Done<CarNow> {
        if self.car.id == id {
            return Ok(self.now.clone());
        }
        let car = cars_in(&self.all.records).into_iter().find(|c| c.id == id).unwrap_or_else(|| self.car.clone());
        Ok(car_now(&car, &self.all.records, self.units, None)?)
    }
}
/// What to say about a change once the folder was read again, because only then is it certain.
pub type Tell = Box<dyn FnOnce(&Found, &Found) -> Done<String>>;
pub fn say(text: String) -> Done<Tell> {
    Ok(Box::new(move |_, _| Ok(text)))
}
/// What one tool wrote in one go.
struct Call {
    car: String,
    steps: Vec<Step>,
    /// Papers that have no entry any more because of it.
    freed: Vec<String>,
}
pub struct Garage {
    pub root: PathBuf,
    pub units: Units,
    pub copied: bool,
    /// What the tools have written since the program started.
    calls: Vec<Call>,
}
/// Folder reads used to report Node's scandir errors, independent of the system language.
fn scandir_error(trouble: Trouble) -> String {
    use std::io::ErrorKind;
    if let Trouble::System { error, path } = &trouble {
        let reason = match error.kind() {
            ErrorKind::NotFound => "ENOENT: no such file or directory",
            ErrorKind::NotADirectory => "ENOTDIR: not a directory",
            ErrorKind::PermissionDenied => "EACCES: permission denied",
            _ => return trouble.to_string(),
        };
        return format!("{reason}, scandir '{}'", path.display());
    }
    trouble.to_string()
}

#[test]
fn missing_folder_names_the_directory_that_could_not_be_scanned() {
    let root = PathBuf::from("missing");
    let error = Trouble::at(&root)(std::io::ErrorKind::NotFound.into());
    assert_eq!(scandir_error(error), "ENOENT: no such file or directory, scandir 'missing'");
}

impl Garage {
    pub fn new(root: PathBuf, units: Units, copied: bool) -> Self {
        Self { root, units, copied, calls: vec![] }
    }
    pub fn load(&self) -> Done<Everything> {
        let found = read_folder(&self.root).map_err(|e| format!("The Glovebox folder {} can’t be read: {}", self.root.display(), scandir_error(e)))?;
        // A sync program that couldn't decide leaves two versions of one record. The newer one counts.
        let inbox = read_inbox(&self.root).map_err(scandir_error)?;
        Ok(Everything { root: self.root.clone(), records: merge(vec![], found.records), inbox, unreadable: found.unreadable })
    }
    pub fn find(&self, wanted: impl Fn(&Everything) -> Done<Option<String>>) -> Done<Found> {
        let all = self.load()?;
        let name = wanted(&all)?;
        let car = car_named(name.as_deref(), &cars_in(&all.records), &self.root)?;
        Ok(Found { now: car_now(&car, &all.records, self.units, None)?, all, units: self.units, copied: self.copied })
    }
    /// Whoever files a paper writes that first, and what is made from it right after. In between, it looks as if it had no entry.
    fn find_settled(&self, wanted: impl Fn(&Everything) -> Done<Option<String>>) -> Done<Found> {
        let now = self.find(&wanted)?;
        let filed: HashSet<_> = now.all.records.iter().flat_map(named_by).collect();
        let mine: HashSet<_> = self.calls.iter().flat_map(|c| &c.steps).filter_map(|s| s.after.as_ref().map(Record::id)).collect();
        let papers = only::<Paper>(&now.all.records);
        let others = papers.iter().filter(|p| p.kept != Some(true) && !filed.contains(&p.id) && !mine.contains(p.id.as_str()));
        if !are_new(&self.root, others.map(|p| &**p)) {
            return Ok(now);
        }
        sleep(Duration::from_millis(SETTLED));
        self.find(wanted)
    }

    /// Lets a tool write, all of it or nothing. One after the other, so that two calls can't undo each other's work.
    pub fn write(&mut self, wanted: impl Fn(&Everything) -> Done<Option<String>>, write: impl FnOnce(&Found, &mut Pen) -> Done<Tell>) -> Done<String> {
        let now = self.find_settled(wanted)?;
        let mut call = Call { car: now.car.id.clone(), steps: vec![], freed: vec![] };
        let tell = write(&now, &mut Pen { root: &self.root, car: &call.car, steps: &mut call.steps });
        let tell = match tell {
            Ok(t) => t,
            Err(e) => return self.give_up(call, in_words(e)),
        };
        // The app may be reading the same paper, and hears a moment too late that this one was faster.
        if call.steps.iter().any(is_filing) {
            sleep(Duration::from_millis(SETTLED));
        }
        let after = match self.check(&call.car, &call.steps) {
            Ok(a) => a,
            Err(e) => {
                if !call.steps.is_empty() {
                    self.calls.push(call);
                }
                return Err(e);
            }
        };
        if let Some(double) = double_of(&call.steps, &now.all, &after.all) {
            return self.give_up(call,format!("Nothing was saved, because the app or somebody else filed the same paper at the same moment (key {}). Look at the log with get_log before you try again.",key_of(double.id())).into());
        }
        if !call.steps.is_empty() {
            let filed: HashSet<_> = after.all.records.iter().flat_map(named_by).collect();
            call.freed = call.steps.iter().filter_map(|s| s.before.as_ref()).flat_map(named_by).filter(|id| !filed.contains(id)).cloned().collect();
            self.calls.push(call);
        }
        tell(&now, &after)
    }
    /// Takes back what a call wrote before something went wrong.
    fn give_up(&mut self, mut call: Call, error: Trouble) -> Done<String> {
        let mut back = vec![];
        if self.take_back(&mut call.steps, &mut back, self.calls.len()).is_err() {
            let key = call.steps.iter().flat_map(names_of).next_back().unwrap_or("undefined").to_string();
            self.calls.push(call);
            return Err(format!("{error} A part of this was written before that and couldn’t be taken back either. Use undo ({key}) in a moment, and look at the log with get_log before you try again.").into());
        }
        // Copies that nobody has asked for any more.
        for s in back {
            if let Some(file) = s.file
                && is_aside(&file.to)
            {
                let _ = remove_file(&self.root, &file.to);
            }
        }
        Err(error)
    }

    /// Takes back the last call that wrote something with this key, and everything else it did.
    pub fn undo(&mut self, key: &str) -> Done<Option<(Found, Found, Vec<Step>)>> {
        let Some(index) = self.calls.iter().rposition(|c| c.steps.iter().flat_map(names_of).any(|n| n == key)) else { return Ok(None) };
        let before = self.find(|_| Ok(Some(self.calls[index].car.clone())))?;
        expect_as_left(&mut self.calls[index], &before.all)?;
        let mut call = self.calls.remove(index);
        let mut steps = vec![];
        if let Err(e) = self.take_back(&mut call.steps, &mut steps, index) {
            let restored = self.take_back(&mut steps, &mut call.steps, index);
            self.calls.insert(index, call);
            let e = in_words(e);
            return Err(if restored.is_err() {
                format!("{e} A part of it was taken back before that. Look at the log with get_log, and correct what is still wrong with the other tools.")
                    .into()
            } else {
                e
            });
        }
        Ok(Some((before, self.check(&call.car, &steps)?, steps)))
    }

    /// Takes steps back, the last one first. One by one, so that the rest can still be taken back if something goes wrong.
    fn take_back(&mut self, steps: &mut Vec<Step>, done: &mut Vec<Step>, index: usize) -> Done<()> {
        while let Some(step) = steps.last() {
            let back = opposite(&self.root, step)?;
            steps.pop();
            // What is taken back gets a new time. The call that wrote it has to know that one.
            if let Some(record) = &back.after {
                let (older, newer) = self.calls.split_at_mut(index);
                if let Some(step) = older
                    .iter_mut()
                    .flat_map(|c| &mut c.steps)
                    .chain(steps.iter_mut())
                    .chain(newer.iter_mut().flat_map(|c| &mut c.steps))
                    .rfind(|s| s.after.as_ref().is_some_and(|a| a.id() == record.id()))
                {
                    step.after = Some(record.clone());
                }
            }
            done.push(back);
        }
        Ok(())
    }
    /// Reads the folder again and makes sure that everything got there.
    fn check(&self, car: &str, steps: &[Step]) -> Done<Found> {
        let now = self.find(|_| Ok(Some(car.into())))?;
        for s in steps {
            let id = s.after.as_ref().or(s.before.as_ref()).map_or("", Record::id);
            let there = now.all.records.iter().find(|r| r.id() == id);
            let right = if let Some(after) = &s.after {
                there.is_some_and(|r| r.at() >= after.at()) && s.file.as_ref().is_none_or(|f| is_at(&self.root, &f.to))
            } else {
                there.is_none()
            };
            if !right {
                return Err(format!("This was written to {}, but the folder doesn’t have it. Another program may be changing it at the moment. Look at the log with get_log before you try again.",self.root.display()).into());
            }
        }
        Ok(now)
    }
}

/// Taking back what somebody has gone on with since then would take that along.
fn expect_as_left(call: &mut Call, all: &Everything) -> Done<()> {
    let there: HashMap<_, _> = all.records.iter().map(|r| (r.id(), r)).collect();
    for step in &mut call.steps {
        if let Some(after) = &step.after {
            catch_up(step, there.get(after.id()).copied());
        }
    }
    // A record it wrote twice counts with its last version.
    let left: HashMap<_, _> =
        call.steps.iter().filter_map(|s| Some((s.after.as_ref().or(s.before.as_ref())?.id(), s.after.as_ref().map(Record::at)))).collect();
    if left.iter().any(|(id, at)| there.get(id).map(|r| r.at()) != *at) {
        return Err(CHANGED_SINCE.into());
    }
    let mut papers = call.freed.clone();
    for s in &call.steps {
        if s.before.is_none()
            && let Some(Record::Paper(p)) = &s.after
        {
            papers.push(p.id.clone());
        }
    }
    if let Some(other) = all.records.iter().find(|r| !left.contains_key(r.id()) && named_by(r).iter().any(|id| papers.contains(id))) {
        return Err(format!("Another entry has the same paper by now (key {}), so nothing was taken back. Take that one back first, or take the paper off it with change_entry (clear).",key_of(other.id())).into());
    }
    for file in call.steps.iter().filter_map(|s| s.file.as_ref()) {
        if !is_at(&all.root, &file.to) {
            return Err(if is_aside(&file.to) { THROWN_AWAY } else { CHANGED_SINCE }.into());
        }
    }
    Ok(())
}
/// What `undo` takes for a step: the key of the record, or the name that its file had in the inbox.
fn names_of(step: &Step) -> impl DoubleEndedIterator<Item = &str> {
    [
        step.after.as_ref().or(step.before.as_ref()).map(|r| key_of(r.id())),
        step.file.as_ref().and_then(|f| f.from.as_deref()).and_then(|s| s.strip_prefix("Inbox/")),
    ]
    .into_iter()
    .flatten()
}
/// The papers behind a record.
fn named_by(record: &Record) -> &[String] {
    record.entry().map(papers_in).unwrap_or_default()
}
/// Whether a paper leaves the inbox or gets an entry with this.
fn is_filing(s: &Step) -> bool {
    s.after.as_ref().is_some_and(|a| {
        s.file.as_ref().and_then(|f| f.from.as_deref()).is_some_and(is_in_inbox)
            || named_by(a).iter().any(|id| !s.before.as_ref().is_some_and(|b| named_by(b).contains(id)))
    })
}

/// What somebody else made from the same file while this was written. Of two that do so at the same moment, at least one sees the other here.
fn double_of<'a>(steps: &[Step], before: &Everything, after: &'a Everything) -> Option<&'a Record> {
    let hashes: HashMap<_, _> =
        before.records.iter().chain(&after.records).filter_map(|r| if let Record::Paper(p) = r { Some((&p.id, &p.hash)) } else { None }).collect();
    let files_of = |record: &Record| {
        if let Record::Paper(p) = record {
            vec![p.hash.clone()]
        } else {
            named_by(record).iter().map(|id| hashes.get(id).copied().unwrap_or(id).clone()).collect()
        }
    };
    let mine: HashSet<_> = steps.iter().filter_map(|s| s.after.as_ref().map(Record::id)).collect();
    let mut files = HashSet::new();
    for step in steps {
        let had = step.before.as_ref().map(files_of).unwrap_or_default();
        files.extend(step.after.iter().flat_map(files_of).filter(|file| !had.contains(file)));
    }
    if files.is_empty() {
        return None;
    }
    let had: HashMap<_, _> = before.records.iter().map(|r| (r.id(), files_of(r))).collect();
    // A paper of another connector doesn't count before it has an entry. That one gives it up by itself if it finds the file gone from the inbox.
    after.records.iter().find(|r| {
        !mine.contains(r.id())
            && !matches!(r,Record::Paper(p)if p.by==Writer::Claude)
            && files_of(r).iter().any(|file| files.contains(file) && !had.get(r.id()).is_some_and(|h| h.contains(file)))
    })
}

/// The app reads a new paper whenever it gets to it. That is no reason not to take something back, and what it read stays.
fn catch_up(step: &mut Step, there: Option<&Record>) {
    let (Some(Record::Paper(current)), Some(Record::Paper(after))) = (there, &step.after) else {
        return;
    };
    let found = |p: &mut Paper| {
        p.pages = current.pages;
        p.turned.clone_from(&current.turned);
        p.read.clone_from(&current.read);
        p.preview.clone_from(&current.preview);
    };
    let latest = after.with(|p| {
        found(p);
        p.at.clone_from(&current.at);
        // It can also have found several receipts, or the second page of another one.
        if step.before.is_none() {
            p.open.clone_from(&current.open);
            p.with.clone_from(&current.with);
        }
    });
    if !same_records(&Record::Paper(latest), &Record::Paper(current.clone())) {
        return;
    }
    step.after = there.cloned();
    if let Some(Record::Paper(before)) = &mut step.before {
        *before = before.with(found);
    }
}
const CHANGED_SINCE: &str = "Something that this wrote was changed or deleted since then, by the owner or by another tool, so nothing was taken back. Look at the log with get_log, and correct what is still wrong with the other tools.";
const THROWN_AWAY: &str =
    "Nothing was taken back, because the app has put the file into the Recycle Bin by now. The owner can restore it there and put it into the inbox again.";
