# Porting `src/core` to Rust

For the agents that do it. This file goes away once the port is finished.

## The task

Every TypeScript module in `src/core` gets a Rust file with the same name here (`papers/visit-day.ts` → `papers/visit_day.rs`; only `finder/where.ts` is `finder/offers.rs`, because `where` is a word of Rust). It answers exactly as TypeScript does. TypeScript is deleted at the end, so nothing may be lost: the comments that say *why*, the rules, the order of things.

- **Same output for the same input.** No improvements, no fixes. If you find a bug in TypeScript, port it as it is and name it in your report (file, line, what happens).
- **All of it.** Every exported function, also those without a recorded answer. No `todo!()`, no "not supported", nothing left out quietly.
- **Only your own files.** Every module already has a file and stands in `bridge.rs`, `lib.rs` and the `mod.rs` files, so nobody has to touch those. If you need a change in a shared file (`js/`, `bridge.rs`, `same.rs`, `records.rs`, `papers/paper.rs`, `Cargo.toml`), make it small, don't break others, and name it in your report. New crates: ask in the report first; what is there should do.
- Never open `tools/papers/held`. Never change a test, `src/` or the recordings.

## How to check

```
CARGO_BUILD_JOBS=6 cargo run -q -p glovebox-core --bin oracle -- papers/visit-day papers/visit-lines
CARGO_BUILD_JOBS=6 cargo clippy -q -p glovebox-core
```

`oracle` replays what TypeScript answered in the project's tests (`../../glovebox-oracle/<module>.jsonl` and `<module>.constants.json`, read-only) and shows what differs. `--only dayIn` looks at one function, `--all` shows every difference. A module is done when each function has **0 differ** and nothing is MISSING. Functions that are listed in the recording but not in your `bridge!` count as missing.

Where nothing was recorded for a function (async functions, functions that take or give functions, and those only used inside their own file), check it by hand: read both versions side by side, and write a small Rust test in the module if it isn't trivial. To see what TypeScript says to an input, run it: `node -e "import('./src/core/papers/visit-day.ts').then(m => console.log(m.dayIn('3/4/26')))"`.

If a difference can only come from the recording (an `undefined` that JSON lost, a clock), say so in your report with the reason. Don't bend the code to it.

Work on small steps: `cargo check -p glovebox-core` often. Commit on your branch when a module is done. The user is playing games on this machine: at most 6 build jobs, never open a window or a browser, never run the whole `npm test`.

## How it is built

- `re!(r"pattern", "gi")` is a regular expression with JavaScript's rules (lookbehind and all). **Copy patterns letter by letter**, never rewrite them. It gives a `&'static Re` with `test`, `exec`, `all` (matchAll), `matches` (match with g), `replace` (also `$1`), `replace_by`, `split`, `search`. See `js/re.rs`. A pattern put together at run time is `Re::new(...)`: make it once in a `static LazyLock`, never in a loop. A pattern that is shared is a `static NAME: LazyLock<Re>`. In TypeScript a pattern with `g` or `y` that keeps its `lastIndex` needs a look: use `exec_from`.
- Places from `Re` are bytes. JavaScript counts UTF-16 units. Inside one text that makes no difference as long as you slice with places you got from the same text. As soon as a length is **compared with a number or another text**, or goes out to the caller, it has to be counted as there: `js::text::len`, `slice`, `byte_at`. Texts here contain ’, – and é all the time.
- `js::num`: `round` (Math.round), `to_fixed`, `number` (Number()), `parse_int`, `grouped` (toLocaleString), `pow`, `ln`, `sin`, `hypot` (never Rust's own `powf`, `ln`, `sin`, `hypot`: in WebAssembly their last digit differs), `Num` (writes 5 and not 5.0). All numbers are `f64`. `js::text`: `trim` & co. (JavaScript's white space), `compare` (`<` and `sort()`), `locale_compare`, `without_accents`, `upper_first`. `js::Date`. Use them instead of Rust's own wherever the result could differ. `sort` in JavaScript is stable, so `sort_by` and not `sort_unstable`.
- `undefined` is `None`. In JSON a field that is undefined is **missing**, and `null` is there: `#[skip_serializing_none]` on the struct (it has to stand above `derive`), and `#[serialize_always]` on a field that is `T | null`. If a field can be both, use `Option<Option<T>>`. `null` (the car didn't answer) and an empty list (it said "none") are never the same.
- Objects that TypeScript compares with `===`, puts in a `Set` or hands around are `Same<T>` (`same.rs`): cheap to copy, and `==` means the same one. `Piece`, `Row` and all records are that already. Do the same for your own: `pub type Line = Same<LineOnPaper>`.
- Records are in `records.rs` with the same names as in TypeScript, `Entry` and `GloveboxRecord` are enums. `only::<Work>(&entries)`, `changed(&*work, |work| work.on = day, None)`, `new_entry(car, Work { .. }, at)`.
- Ids (`JobId`, `SupplyId`, `PlaceId`, `SymptomId`) are texts: `String` in what goes in and out, `&'static str` in tables. Closed sets with a handful of members (`'us' | 'metric'`) are enums with serde names. Functions take `&str`, `&[T]`, `Option<&str>`, and give back owned values. Tables (jobs, symptoms, codes …) are `static` or `const` data with `&'static str` and `&'static [..]`, made with a script from the TypeScript so that no word gets lost. Structs that only go out derive `Serialize`; whoever also comes in derives `Deserialize`. A bridge function that is given a member of a static table looks it up by its id.
- Names: the same as in TypeScript in snake_case. Same order in the file. Same way of doing it where that is natural in Rust: this gets compared side by side.
- Optional arguments: `Option<T>`, or a second function where that reads better. Closures stay closures.
- `bridge!` at the end of a module names every exported function and constant that TypeScript can call: `"dayIn" => |given| or_undefined(day_in(&given.get::<String>(0)?, &given.get(1)?)),`. `say` for a value (`None` becomes null), `or_undefined`, `say_number` (may be NaN), `say_set`, `say_map`, `say_bytes`; `given.get`, `given.maybe`, `given.all` (a Set or Map), `given.bytes`. A constant is a function without arguments. Functions that take or return functions can't be bridged: leave them out and mention them in the report. Look at `days.rs`, `format.rs`, `versions.rs` and `records.rs` for how it reads.
- `Err(String)` where TypeScript throws, with the same words.
- Speed matters: a page of a receipt has to be read in a few milliseconds. No needless clones of whole lists in inner loops, no `Re::new` at run time, put cheap tests before patterns. The oracle prints how long each call takes.
- Comments: carry over the ones of TypeScript, in the same plain words. None about the port, about TypeScript or about you.
- No `unsafe`, no `unwrap` on something an owner or a paper can influence, no files, windows, clocks (except `Date::now`) or threads: this also runs in the page as WebAssembly.
- `cargo fmt -- <your files>` before you commit. No warnings.

## Waiting for others

Several agents work at once, each in a worktree of the same repository. Modules others are waiting for come first. Once a named group is finished and committed, run `git branch -f <its ready branch> HEAD`. If you need one, do your independent modules first, then look with `git rev-parse --verify <ready branch>` and `git merge <ready branch>`. If it isn't there yet and you have nothing else to do, sleep a few minutes and look again (up to two hours). Never write into another agent's worktree.

## The report

Your last message: the modules that are done with their oracle result, what differs and why, exported functions without a bridge, bugs you found in TypeScript, changes in shared files, and the name of your branch with its last commit. Don't open a pull request and don't push.
