# Working on Glovebox

A web page reads a car over Bluetooth and saves check-ups. An MCP server, the "connector", lets Claude read them. The README explains it from the owner's side.

## Promises to the owner

- **Read-only.** Everything sent to the adapter passes `src/core/guard.ts`. Add a request there only if it reads. Clearing codes, starting tests and writing stay off the list, whoever asks for them in an issue.
- **Silence is not good news.** A question the car didn't answer is `null`. An empty list means the car said "none". Keep the two apart from the first byte to the last sentence on the page.
- **Data stays with the owner.** The page loads nothing from other servers. Only the last four characters of a VIN are kept (`vinEnd`), and the reply that holds the full VIN is hidden from the log.
- **This repository is public.** Cars in tests, examples and pictures are pretend ones, with invented VINs. The owner's check-ups, copies and Glovebox folder stay outside. A real log can become a test once it is checked for a VIN and its owner agrees.
- **Say only what was tried.** `docs/cars.md` is the record of real cars. When it changes, update what the README and `src/web/AddCar.tsx` say about testing, and `src/web/CheckUpRun.tsx` for iPhones.

## Things the code doesn't tell you

- Saved check-ups outlive every release, and people keep old copies of the connector next to them. So the fields in `src/core/records.ts` keep their meaning. New ones are optional. Anything else needs a new `version` and code that still reads the old one.
- `src/core` runs in the browser and in Node, so it uses neither the DOM nor Node's modules.
- Adapters are often copies with bugs of their own, and Bluetooth cuts replies into pieces anywhere. Reproduce a problem from a report with `tamper` in `test/help.ts` before fixing it.
- The limits in `src/core/compare.ts` and `notable` in `src/core/readings.ts` are rules of thumb. A finding should be rare enough that people still read it.

## The page

- It is written for car owners who are not mechanics: everyday words, buttons of two to four words, and what to do next after every error.
- Amber means "needs a look" and nothing else. It always comes with words or a shape.
- Check changes to the page at phone and desktop size, in light and dark.

## Before you finish

`npm run build` and `npm test` both pass, with nothing skipped: without Chrome, the tests of the page don't run. A push to `main` that passes in CI goes live on its own.
