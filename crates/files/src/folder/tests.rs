//! The files of the desktop app, without the app around them.

use super::*;
use crate::inbox::Inbox;
use glovebox_core::records::{Entry, Kept, Work, Writer, changed, new_car, new_entry};
use std::thread::sleep;

const PHOTO: &[u8] = b"a photo";
const PDF: &[u8] = b"%PDF";

struct Place {
    _temp: tempfile::TempDir,
    data: PathBuf,
    cars: PathBuf,
    folder: RecordFolder,
    news: Arc<Mutex<Vec<Where>>>,
}
fn somewhere() -> Place {
    let temp = tempfile::Builder::new().prefix("glovebox-folder-").tempdir().unwrap();
    let data = temp.path().to_owned();
    let cars = data.join("Cars");
    fs::create_dir(&cars).unwrap();
    let news = Arc::new(Mutex::new(vec![]));
    let folder = RecordFolder::open(&data, {
        let news = news.clone();
        move |place| news.lock().unwrap().push(place)
    });
    Place { _temp: temp, data, cars, folder, news }
}
fn at(text: &str) -> Date {
    Date::parse(text).unwrap()
}
fn torrent() -> GloveboxRecord {
    new_car("2008 Pontiac Torrent", Some(at("2026-12-01T12:00:00Z"))).into_record()
}
const TORRENT: &str = "2008-pontiac-torrent";
fn receipt() -> Paper {
    new_entry(TORRENT, Paper { type_: "image/jpeg".into(), hash: "a".repeat(32), ..Paper::default() }, Some(at("2026-12-03T12:00:00Z")))
}
fn invoice() -> Paper {
    new_entry(TORRENT, Paper { type_: "application/pdf".into(), hash: "b".repeat(32), ..Paper::default() }, Some(at("2026-12-04T12:00:00Z")))
}
fn oil_change() -> GloveboxRecord {
    let work = Work { on: "2026-12-03".into(), jobs: vec!["oil".into()], papers: Some(vec![receipt().id]), ..Work::default() };
    new_entry(TORRENT, work, Some(at("2026-12-03T12:00:00Z"))).into_record()
}
fn added(records: impl IntoIterator<Item = GloveboxRecord>) -> Vec<Change> {
    records.into_iter().map(|after| Change { before: None, after }).collect()
}
fn sorted(folder: &Path) -> Vec<String> {
    let mut names: Vec<_> = fs::read_dir(folder).unwrap().map(|one| one.unwrap().file_name().into_string().unwrap()).collect();
    names.sort();
    names
}
fn no_bin(_: &Path) -> Result<(), String> {
    Err("No bin".into())
}

#[test]
fn a_reused_inbox_name_is_not_permission_to_throw_away_an_original() {
    let Place { folder, cars, .. } = &somewhere();
    let inbox = Inbox::default();
    let path = folder.inbox().join("scan.pdf");
    inbox.put(&folder.inbox(), "scan.pdf", PDF).unwrap();
    fs::write(&path, b"new original").unwrap();
    inbox.done(&folder.inbox(), "scan.pdf", &no_bin).unwrap();
    assert_eq!(fs::read(cars.join(REMOVED).join("Inbox/scan.pdf")).unwrap(), b"new original");
    fs::write(&path, PDF).unwrap();
    inbox
        .done(&folder.inbox(), "scan.pdf", &|path| {
            fs::remove_file(path).unwrap();
            fs::write(path, b"next original").unwrap();
            Ok(())
        })
        .unwrap();
    assert_eq!(fs::read(path).unwrap(), b"next original");
    fs::remove_dir_all(cars).unwrap();
    inbox.done(&folder.inbox(), "gone.pdf", &no_bin).unwrap();
    assert!(!cars.exists());
}

#[test]
fn the_file_of_a_paper_lies_next_to_its_record_and_comes_back_with_it() {
    let Place { folder, cars, .. } = &somewhere();
    assert!(folder.keep(&receipt(), PHOTO).unwrap());
    folder.save(&added([torrent(), receipt().into_record(), oil_change()])).unwrap();
    let all = ["20261203T120000Z-paper.jpg", "20261203T120000Z-paper.json", "20261203T120000Z-work.json", "car.json"];
    assert_eq!(sorted(&cars.join(TORRENT)), all);
    assert_eq!(folder.file(&receipt()).unwrap().as_deref(), Some(PHOTO));

    // Another paper of the same second, no matter what kind of file it is.
    assert!(!folder.keep(&Paper { type_: "application/pdf".into(), ..receipt() }, PDF).unwrap());
    assert_eq!(folder.file(&receipt()).unwrap().as_deref(), Some(PHOTO));

    folder.remove(&[receipt().id]).unwrap();
    assert_eq!(sorted(&cars.join(TORRENT)), all[2..]);
    assert_eq!(folder.file(&receipt()).unwrap(), None);
    folder.save(&added([receipt().into_record()])).unwrap();
    assert_eq!(sorted(&cars.join(TORRENT)), all);
    assert_eq!(folder.file(&receipt()).unwrap().as_deref(), Some(PHOTO));

    folder.remove(&[TORRENT.into(), receipt().id, oil_change().id().into()]).unwrap();
    assert_eq!(sorted(cars), [".removed"]);
}

#[test]
fn a_deleted_file_goes_into_the_recycle_bin_a_day_later() {
    let Place { folder, cars, .. } = &somewhere();
    folder.keep(&receipt(), PHOTO).unwrap();
    folder.save(&added([torrent(), receipt().into_record()])).unwrap();
    folder.remove(&[receipt().id]).unwrap();
    let aside = cars.join(REMOVED).join(TORRENT).join("20261203T120000Z-paper.jpg");
    let bin = Arc::new(Mutex::new(vec![]));
    let to_bin = {
        let bin = bin.clone();
        move |path: &Path| {
            bin.lock().unwrap().push(path.to_owned());
            fs::remove_file(path).map_err(|error| error.to_string())
        }
    };
    folder.empty_removed(&to_bin);
    assert!(bin.lock().unwrap().is_empty());
    assert_eq!(fs::read(&aside).unwrap(), PHOTO);

    let later = now() + 25.0 * 3_600_000.0;
    // A stick has none.
    folder.empty_removed_at(later, &no_bin);
    assert_eq!(fs::read(&aside).unwrap(), PHOTO);
    folder.empty_removed_at(later, &to_bin);
    assert_eq!(*bin.lock().unwrap(), [aside]);
    assert_eq!(sorted(cars), [TORRENT]);
}

#[test]
fn moving_cannot_pair_a_receipt_with_another_original() {
    let Place { folder, cars, data, .. } = &somewhere();
    folder.keep(&receipt(), PHOTO).unwrap();
    folder.save(&added([torrent(), receipt().into_record()])).unwrap();
    let other = data.join("Elsewhere");
    fs::create_dir_all(other.join(TORRENT)).unwrap();
    let original = file_of(&other, &receipt());
    fs::write(&original, b"other receipt").unwrap();
    assert!(folder.move_to(&other).is_err());
    assert_eq!(folder.path(), *cars);
    assert_eq!(fs::read(original).unwrap(), b"other receipt");
    assert!(!path_of(&other, &receipt().id).exists());
}

#[test]
fn invalid_utf8_in_a_record_is_never_replaced_with_guesswork() {
    let Place { folder, cars, data, .. } = &somewhere();
    folder.save(&added([torrent()])).unwrap();
    let file = path_of(cars, TORRENT);
    let mut bytes = fs::read(&file).unwrap();
    let at = bytes.windows(7).position(|w| w == b"Pontiac").unwrap();
    bytes[at] = 0xff;
    fs::write(&file, &bytes).unwrap();
    assert_eq!(folder.save(&added([torrent()])).unwrap(), [TORRENT]);
    let other = data.join("Elsewhere");
    fs::create_dir(&other).unwrap();
    folder.move_to(&other).unwrap();
    assert_eq!(fs::read(path_of(&other, TORRENT)).unwrap(), bytes);
}

#[test]
fn papers_come_along_into_another_folder() {
    let Place { folder, cars, data, .. } = &somewhere();
    folder.keep(&receipt(), PHOTO).unwrap();
    folder.keep(&invoice(), PDF).unwrap();
    folder.save(&added([torrent(), receipt().into_record(), invoice().into_record()])).unwrap();
    fs::create_dir(cars.join("Inbox")).unwrap();
    fs::write(cars.join("Inbox/scan.pdf"), "new").unwrap();
    let theirs = data.join("Elsewhere");
    fs::create_dir_all(theirs.join("Inbox")).unwrap();
    fs::create_dir(theirs.join(TORRENT)).unwrap();
    fs::write(theirs.join("Inbox/scan.pdf"), "theirs").unwrap();
    // The same paper is there already, for example because this folder was used before.
    fs::write(theirs.join(TORRENT).join("20261204T120000Z-paper.pdf"), PDF).unwrap();

    folder.move_to(&theirs).unwrap();
    assert_eq!(folder.path(), theirs);
    assert_eq!(folder.file(&receipt()).unwrap().as_deref(), Some(PHOTO));
    assert_eq!(folder.file(&invoice()).unwrap().as_deref(), Some(PDF));
    let all = ["20261203T120000Z-paper.jpg", "20261203T120000Z-paper.json", "20261204T120000Z-paper.json", "20261204T120000Z-paper.pdf", "car.json"];
    assert_eq!(sorted(&theirs.join(TORRENT)), all);
    assert_eq!(sorted(&theirs.join("Inbox")), ["scan (2).pdf", "scan.pdf"]);
    assert_eq!(fs::read(theirs.join("Inbox/scan (2).pdf")).unwrap(), b"new");
    assert_eq!(sorted(&cars.join(TORRENT)), all);
    // The next start finds it there.
    assert_eq!(RecordFolder::open(data, |_| {}).path(), theirs);
}

#[test]
fn tells_whether_something_is_new_in_a_car_or_in_the_inbox() {
    let Place { folder, cars, news, .. } = &somewhere();
    folder.save(&added([torrent()])).unwrap();
    folder.load().unwrap();
    sleep(Duration::from_millis(300));
    news.lock().unwrap().clear();
    let heard = |change: &dyn Fn()| {
        change();
        sleep(Duration::from_millis(400));
        let mut heard = std::mem::take(&mut *news.lock().unwrap());
        heard.dedup();
        heard
    };
    assert_eq!(heard(&|| fs::create_dir(cars.join(".removed")).unwrap()), []);
    let GloveboxRecord::Car(car) = torrent() else { panic!() };
    let renamed = changed(&*car, |car| car.name = "Torrent".into(), None).into_record();
    assert_eq!(heard(&|| fs::write(cars.join(TORRENT).join("car.json"), text_of(&renamed).unwrap()).unwrap()), [Where::Records]);
    assert_eq!(heard(&|| fs::create_dir(cars.join("Inbox")).unwrap()), [Where::Inbox]);
    assert_eq!(heard(&|| fs::write(cars.join("Inbox/scan.pdf"), "new").unwrap()), [Where::Inbox]);
    // Nobody may take it for a car.
    let records = folder.load().unwrap().records;
    assert!(matches!(records.as_slice(), [GloveboxRecord::Car(_)]));
}

fn named(inbox: &Inbox, folder: &Path) -> Vec<String> {
    inbox.list(folder).files.into_iter().map(|one| one.name).collect()
}

#[test]
fn the_inbox_shows_what_is_finished_the_oldest_first() {
    let Place { cars, data, .. } = &somewhere();
    let (inbox, folder) = (Inbox::default(), cars.join("Inbox"));
    assert!(named(&inbox, &folder).is_empty());
    fs::create_dir_all(folder.join("folder")).unwrap();
    // A scanner may still be writing. On a computer that was busy for too long in between, the first one is finished already.
    let first = loop {
        let start = Instant::now();
        for name in ["b.pdf", "a.jpg", "Thumbs.db", "desktop.ini", "~$book.xlsx", ".hidden", "c.pdf.crdownload"] {
            fs::write(folder.join(name), name).unwrap();
            sleep(Duration::from_millis(20));
        }
        let first = inbox.list(&folder);
        if start.elapsed() < Duration::from_millis(600) {
            break first;
        }
    };
    assert!(first.files.is_empty() && first.look_again);
    sleep(Duration::from_millis(900));
    let ready = inbox.list(&folder);
    assert!(!ready.look_again);
    assert_eq!(ready.files.iter().map(|one| (one.name.as_str(), one.size)).collect::<Vec<_>>(), [("b.pdf", 5), ("a.jpg", 5)]);

    // An old file that was only moved here now is new.
    fs::write(data.join("old.pdf"), "old").unwrap();
    fs::rename(data.join("old.pdf"), folder.join("old.pdf")).unwrap();
    sleep(Duration::from_millis(900));
    assert_eq!(named(&inbox, &folder), ["b.pdf", "a.jpg", "old.pdf"]);
    assert_eq!(read_if_there(&folder.join("a.jpg")).unwrap().as_deref(), Some(b"a.jpg".as_slice()));
    assert_eq!(read_if_there(&folder.join("nothing.jpg")).unwrap(), None);
}

#[test]
fn the_inbox_breaks_ties_in_the_same_millisecond_by_name() {
    let Place { folder, .. } = &somewhere();
    let inbox = Inbox::default();
    let path = folder.inbox();
    // Ahead of the file's change time, as when a scanner's clock runs fast.
    let second = std::time::UNIX_EPOCH + Duration::from_secs((now() / 1000.0) as u64 + 10);
    for (name, micros) in [("b.pdf", 0), ("a.pdf", 300)] {
        inbox.put(&path, name, PDF).unwrap();
        fs::File::options().write(true).open(path.join(name)).unwrap().set_modified(second + Duration::from_micros(micros)).unwrap();
    }
    assert_eq!(named(&inbox, &path), ["a.pdf", "b.pdf"]);
}

#[test]
fn the_inbox_takes_every_name_and_the_same_file_only_once() {
    let Place { cars, .. } = &somewhere();
    let (inbox, folder) = (Inbox::default(), cars.join("Inbox"));
    let put = |name: &str, content: &str| inbox.put(&folder, name, content.as_bytes()).unwrap();
    let named_so = |name: &str| put(name, name);
    assert_eq!(put("image.jpg", "first"), "image.jpg");
    assert_eq!(put("image.jpg", "second"), "image (2).jpg");
    assert_eq!(put("image.jpg", "second"), "image (2).jpg");
    assert_eq!(named_so("Invoice 3/4: \"brakes\"?.pdf"), "Invoice 3 4 brakes.pdf");
    assert_eq!(named_so("CON.pdf"), "CON paper.pdf");
    assert_eq!(named_so(".pdf"), "pdf");
    assert_eq!(named_so(""), "Paper");
    assert!(named_so(&format!("{}.pdf", "long ".repeat(60))).len() < 110);
    // What Glovebox has put there itself is finished at once.
    assert_eq!(inbox.list(&folder).files.len(), 7);
}

#[test]
fn the_inbox_throws_away_only_its_own_copies() {
    let Place { data, cars, .. } = &somewhere();
    let (inbox, folder) = (Inbox::default(), cars.join("Inbox"));
    let bin = Arc::new(Mutex::new(vec![]));
    let to_bin = {
        let (bin, data) = (bin.clone(), data.clone());
        move |path: &Path| {
            fs::rename(path, data.join("bin")).map_err(|error| error.to_string())?;
            bin.lock().unwrap().push(path.to_owned());
            Ok(())
        }
    };
    inbox.put(&folder, "mine.jpg", PHOTO).unwrap();
    fs::write(folder.join("theirs.jpg"), PHOTO).unwrap();
    for name in ["mine.jpg", "theirs.jpg", "gone.jpg"] {
        inbox.done(&folder, name, &to_bin).unwrap();
    }
    assert!(sorted(&folder).is_empty());
    assert_eq!(*bin.lock().unwrap(), [folder.join("theirs.jpg")]);

    // Without a Recycle Bin it is put aside.
    fs::write(folder.join("theirs.jpg"), PHOTO).unwrap();
    inbox.done(&folder, "theirs.jpg", &no_bin).unwrap();
    assert!(sorted(&folder).is_empty());
    assert_eq!(fs::read(cars.join(REMOVED).join("Inbox/theirs.jpg")).unwrap(), PHOTO);

    // A link to a folder can be thrown away but not read, like a file that is still only in the cloud.
    fs::create_dir(data.join("cloud")).unwrap();
    link(&data.join("cloud"), &folder.join("cloud.jpg"));
    assert!(inbox.done(&folder, "cloud.jpg", &no_bin).is_err());
    assert_eq!(sorted(&folder), ["cloud.jpg"]);
}

#[cfg(windows)]
fn link(folder: &Path, from: &Path) {
    // Without rights of an administrator, only this kind can be made.
    let made = std::process::Command::new("cmd").args(["/c", "mklink", "/J"]).args([from, folder]).output().unwrap();
    assert!(made.status.success(), "{made:?}");
}
#[cfg(unix)]
fn link(folder: &Path, from: &Path) {
    std::os::unix::fs::symlink(folder, from).unwrap();
}

/// Everything below isn't in the tests of the page, because there a second program could only be pretended.
#[test]
fn a_file_that_cannot_be_read_is_never_written_over() {
    let Place { folder, cars, data, .. } = &somewhere();
    folder.save(&added([torrent()])).unwrap();
    let file = cars.join(TORRENT).join("20261203T120000Z-work.json");
    fs::write(&file, "{ broken").unwrap();
    assert_eq!(folder.save(&added([oil_change()])).unwrap(), [oil_change().id()]);
    assert!(folder.remove(&[oil_change().id().into()]).is_err());
    assert_eq!(fs::read(&file).unwrap(), b"{ broken");
    assert_eq!(folder.load().unwrap().unreadable, [format!("{TORRENT}/20261203T120000Z-work.json")]);

    let theirs = data.join("Elsewhere");
    fs::create_dir_all(theirs.join(TORRENT)).unwrap();
    fs::write(theirs.join(TORRENT).join("car.json"), "{ broken").unwrap();
    assert!(folder.move_to(&theirs).is_err());
    assert_eq!(folder.path(), *cars);
}

#[cfg(windows)]
#[test]
fn a_paper_stays_with_a_record_that_windows_wont_let_go_of() {
    use std::os::windows::fs::OpenOptionsExt;
    let Place { folder, cars, .. } = &somewhere();
    folder.keep(&receipt(), PHOTO).unwrap();
    folder.save(&added([torrent(), receipt().into_record()])).unwrap();
    let path = path_of(cars, &receipt().id);
    let held = fs::OpenOptions::new().read(true).share_mode(1).open(&path).unwrap();
    assert!(folder.remove(&[receipt().id]).is_err());
    assert_eq!(folder.file(&receipt()).unwrap().as_deref(), Some(PHOTO));
    assert!(path.exists());
    drop(held);
    folder.remove(&[receipt().id]).unwrap();
    assert!(!path.exists());
}

#[test]
fn two_entries_of_the_same_second_both_stay() {
    let Place { folder, .. } = &somewhere();
    let GloveboxRecord::Entry(Entry::Work(owners)) = oil_change() else { panic!() };
    let claudes = owners.with(|work| (work.by, work.jobs) = (Writer::Claude, vec!["battery".into()]));
    folder.save(&added([torrent(), oil_change()])).unwrap();
    folder.save(&added([GloveboxRecord::Entry(Entry::Work(claudes))])).unwrap();
    let ids: Vec<_> = folder.load().unwrap().records.iter().map(|record| record.id().to_owned()).collect();
    assert!(ids.contains(&format!("{TORRENT}/20261203T120000Z-work")) && ids.contains(&format!("{TORRENT}/20261203T120001Z-work")), "{ids:?}");
}
