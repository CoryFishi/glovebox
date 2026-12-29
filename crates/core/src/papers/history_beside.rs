//! What a printed history has besides the visits: what is still to do, and what somebody noted down between them.
use super::{
    history_heads::headings_in,
    history_words::{is_money, stand_in},
    job_words::mentions_in,
    table_items::TO_DO,
    table_numbers::amount_of,
    table_title::names_thing,
    table_work::{is_trouble, is_work},
    visit_lines::Line,
};
use crate::js::text::len;

/// 'History' or 'Past services' below the wishes
static PAST: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"^\W*(?:(?:service|maintenance|repair|vehicle|car|work|full|my) )*(?:history|log|records?|completed|(?:past|previous|recent) (?:services?|visits?|work|maintenance|repairs?))\W*$",
        "i",
    )
});

/// A list of what is still to do, its heading first. `dated` are the lines with a day, which look like visits.
pub fn wishes_on(page: &[Line], dated: &[Line]) -> Vec<Line> {
    let is_head = |line: &Line| headings_in(line).is_some();
    let Some(from) = page.iter().position(|line| line.cells.first().is_some_and(|c| TO_DO.test(&c.text)) && (line.cells.len() == 1 || is_head(line))) else {
        return vec![];
    };
    // 'Date', 'Miles' and 'Service' can stand right below 'Upcoming'.
    let first = from + if page.get(from + 1).is_some_and(is_head) { 2 } else { 1 };
    let mut wishes = vec![page[from].clone()];
    let mut undated = false;
    for (i, line) in page.iter().enumerate().skip(first) {
        let gap = line.middle - page[i - 1].middle;
        let next = page.get(i + 1);
        let has_day = dated.contains(line);
        let is_log = has_day && is_exact(line) && undated;
        // Closer to the days below it than to the wishes, it is the title of those.
        let is_title =
            line.cells.len() == 1 && !has_day && next.is_some_and(|n| dated.contains(n) && (PAST.test(&line.text) || gap > 1.5 * (n.middle - line.middle)));
        if gap > 3. * line.height || is_log || is_title || is_head(line) || next.is_some_and(is_head) || re!(r"^[A-Z][A-Za-z ]{1,20}: ").test(&line.text) {
            break;
        }
        wishes.push(line.clone());
        undated |= !has_day;
    }
    wishes
}

/// '106,872' comes from a dashboard, and '$61.18' from a receipt. Plans have '105,000' and '$60'.
fn is_exact(line: &Line) -> bool {
    line.cells.iter().any(|c| {
        let stand = stand_in(&c.text);
        let text = stand.as_deref().unwrap_or_else(|| if is_money(&c.text) { &c.text } else { "" });
        let value = amount_of(text, false).map_or(0., |a| a.value);
        value % if stand.is_some_and(|s| !s.is_empty()) { 100. } else { 5. } > 0.
    })
}

/// What a program or a shop prints around its lists is meant for everybody.
static TO_ALL: std::sync::LazyLock<crate::js::Re> = std::sync::LazyLock::new(|| {
    crate::js::Re::new(
        r"\b(?:you|your|we|our|us|thank\w*|may|guarante\w*|warrant\w*|page|continued|records?|report\w*|history|generated|printed|orders|customer pay|totals?|amount|balance)\b",
        "i",
    )
});

/// 'Radio still broken', 'Customer declined the brake fluid' or 'NEXT: oil at 94,500'
pub fn is_remark(line: &Line) -> bool {
    let text = &line.text;
    len(text) < 80
        && !TO_ALL.test(text)
        && headings_in(line).is_none()
        && (is_work(text) || names_thing(text) || is_trouble(text) || !mentions_in(text).is_empty())
}

bridge! {
    "wishesOn" => |given| say(wishes_on(&given.get::<Vec<Line>>(0)?, &given.all::<Line>(1)?)),
    "isRemark" => |given| say(is_remark(&given.get(0)?)),
}
