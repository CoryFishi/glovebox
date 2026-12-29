# Contributing to Glovebox

Thank you for helping! You don't need to write code: [tell us how it went on your car](https://github.com/CoryFishi/glovebox/issues/new?template=car.yml), or [report a problem or an idea](https://github.com/CoryFishi/glovebox/issues/new?template=problem.yml).

If you have a substantial change in mind, it can help to talk about it early in an issue, before you put a lot of work into it.

**Everything here is public.** Leave full VINs, license plates, real receipts and other personal data out of issues, code, tests and screenshots. Cars, shops and receipts in tests are pretend ones.

**Found a security problem?** Report it privately, as [SECURITY.md](SECURITY.md) describes, and not in an issue or pull request.

## Set up

You need:

- [Rust](https://rustup.rs), installed with rustup. `rust-toolchain.toml` picks the toolchain, Clippy and the WebAssembly target.
- Node.js 24.2 or newer.
- Google Chrome. Without it, the tests of the page are skipped.
- Windows, but only for the desktop app. The page and the connector can be built on Windows, macOS and Linux.

Fork the repository, then:

```sh
git clone https://github.com/YOUR-NAME/glovebox.git
cd glovebox
git switch -c my-change
npm ci
npm run dev    # the page in a browser
npm run app    # the desktop app, on Windows
```

The [README](README.md#help-out) lists the other commands and says what is in each folder.

## Before you change something

Read [AGENTS.md](AGENTS.md). It is for people as much as for coding agents, and it has the promises to the owner that every change keeps. The ones that come up most:

- Glovebox only reads from the car. Requests that clear codes, start tests or write anything are not accepted.
- Care intervals and part numbers need a source. Don't fill gaps with guesses.
- Saved records have to stay readable, also by older versions.
- Page and app load nothing from other servers.

## Check your change

On Windows:

```sh
npm run build
npm test
cargo clippy --workspace --all-targets -- --deny warnings
cargo test --workspace
```

On macOS and Linux, leave out the desktop app. `npm test` skips its tests there by itself:

```sh
npm run build
npm test
cargo clippy --workspace --exclude glovebox --all-targets -- --deny warnings
cargo test --workspace --exclude glovebox
```

To run a single test file while you work, build the core first, and again after each change in Rust:

```sh
npm run core
node --test test/guard.test.ts
```

If you changed the page, also look at it at phone and desktop size, in light and dark.

## Open a pull request

- Open it from a branch of your fork against `main`. A focused pull request is easier to review.
- Add or change tests when behavior changes.
- Say what changes for the owner, how you checked it, and what you could not try. "Not tried on a real car" is a useful answer.
- CI repeats the checks on Windows, macOS and Linux. On a first pull request, it may wait until a maintainer lets it run.

Merging into `main` publishes the page once CI passes, so a pull request has to be ready for owners to use.
