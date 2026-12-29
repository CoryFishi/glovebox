use glovebox_core::{
    checkup::{CheckUpOptions, run_check_up},
    compare::{findings_of, headline_of},
    demo::{demo_link, demo_records},
    elm::Link,
    format::Units,
    js::Date,
    records::{cars_in, check_ups_of, parse_record},
};
use pollster::block_on;
#[test]
fn the_pretend_cars_tell_the_story_they_are_made_for() {
    let now = Date::parse("2026-12-27T12:00:00").unwrap();
    let records = block_on(demo_records(Some(now))).unwrap();
    let mut given = glovebox_core::bridge::Given::new(vec![serde_json::to_value(now).unwrap()]);
    assert_eq!(glovebox_core::demo::call("demoRecords", &mut given).unwrap().unwrap(), serde_json::to_value(&records).unwrap());
    assert_eq!(records.len(), 53);
    for r in &records {
        assert!(parse_record(serde_json::to_value(r).unwrap()).is_some(), "{}", r.id())
    }
    let cars = cars_in(&records);
    assert_eq!(cars.len(), 2);
    let torrent = check_ups_of(&records, "2008-pontiac-torrent");
    let civic = check_ups_of(&records, "2026-honda-civic-hybrid");
    for (visits, wanted) in [
        (&torrent, vec!["1 stored code, warning light on", "1 pending code, no warning light yet", "No codes, nothing unusual", "No codes, nothing unusual"]),
        (&civic, vec!["No codes, nothing unusual"; 3]),
    ] {
        let story: Vec<_> = visits.iter().enumerate().map(|(i, v)| headline_of(v, &visits[i + 1..], Units::Us).text).collect();
        assert_eq!(story, wanted);
    }
    assert!(findings_of(&civic[0], &civic[1..], Units::Metric).iter().any(|f| f.text.contains("software in the car’s computers has changed")));
    assert_eq!(torrent[0].vin_end.as_deref(), Some("1234"));
    assert_eq!(civic[0].vin_end.as_deref(), Some("5678"));
}
#[test]
fn the_last_visit_is_the_one_on_the_link() {
    for (id, vin) in [("2026-honda-civic-hybrid", "5678"), ("2008-pontiac-torrent", "1234"), ("other", "1234")] {
        let link = demo_link(id).unwrap();
        let c = block_on(run_check_up(&link, CheckUpOptions { car: id, pretend: true, ..Default::default() })).unwrap();
        assert_eq!(c.vin_end.as_deref(), Some(vin));
        assert!(!link.is_open());
        assert!(link.now() > 0);
        assert_eq!(link.now() % 45, 0);
    }
}
