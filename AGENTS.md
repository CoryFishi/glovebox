# Working on Glovebox

An at-home mechanic: owners log everything about their car, and a page tells them what to do next and shows in 3D where. It also reads the car over Bluetooth. It runs in the desktop app (Electron) and in browsers, because a phone is often what people have with them at the car. It files receipts by itself, and it knows which parts fit. An MCP server, the "connector", lets Claude read all of it and add to the log. The README explains it from the owner's side.

## Promises to the owner

- **Read-only.** Everything sent to the adapter passes `src/core/guard.ts`. Add a request there only if it reads. Clearing codes, starting tests and writing stay off the list, whoever asks for them in an issue.
- **Silence is not good news.** A question the car didn't answer is `null`. An empty list means the car said "none". Keep the two apart from the first byte to the last sentence on the page.
- **A code is not a diagnosis.** It says where the car noticed something. `src/core/stories.ts` adds what usually causes it, and `src/core/checks.ts` how an owner can tell. Neither says what is broken or what to buy. The same goes for symptoms. The picture shows a typical car and says so.
- **A rule has a source.** A care interval comes from the car's own manual, with its page (`src/core/models`), or it is called a common rule. So never fill a gap in a manual with a guess.
- **What a paper doesn't say clearly, nobody makes up.** An amount, a mileage or a job is filed if it was read well or proven by another number. Otherwise it stays out of the entry, and its name goes into `auto.unsure`, or the owner is asked. What its owner has written in an entry is never changed by a paper, which only fills in what is missing.
- **A part number has a source.** `src/core/finder/numbers.ts` names the page where each one was read. Where nobody has written down what fits, the page says how the store finds it. A suspected part is only offered once the owner is sure, and no store gets a better place for money.
- **Nobody gets hurt.** A job that can injure somebody at home has no steps, only the reason to go to a shop. A check is done with the car off, or from a distance. When it isn't clear whether the car can still be driven, the answer is to stop.
- **Data stays with the owner.** Page and app load nothing from other servers. Only the last four characters of a VIN are kept (`vinEnd`), and the reply that holds the full VIN is hidden from the log. The one exception is the original of a receipt, which is the owner's proof. What is read from it goes through `withoutVin` before it is saved.
- **This repository is public.** Cars and receipts in tests, examples and pictures are pretend ones, with invented shops and VINs. The owner's check-ups, receipts, copies and Glovebox folder stay outside. A real log can become a test once it is checked for a VIN and its owner agrees.
- **Say only what was tried.** `docs/cars.md` is the record of real cars. When it changes, update what the README and `src/web/Welcome.tsx` say about testing, and `src/web/CheckUpRun.tsx` for iPhones.

## Things the code doesn't tell you

- What people log outlives every release, and they keep old copies of the connector next to it. So the fields in `src/core/records.ts` keep their meaning. New ones are optional, and an older version keeps them. It can't read a record with a new value in an old field, though. Anything else needs a new `version` and code that still reads the old one.
- The owner, Claude, a second tab and another device all change the same records. So a change travels as what a record was and what it became (`src/core/versions.ts`), and goes on top of what is there by now. Undo takes back only its own step. A file that can't be read is never written over.
- `carNow` in `src/core/now.ts` works out everything there is to say about a car today. The page and the connector both take it from there, so that they never disagree.
- A paper goes through `src/web/scan` (open the file, read its print) and then `src/core/papers` (what it says, which car, what is in the log already, what to ask). `intake.ts` runs it. A file leaves the inbox only once its original is saved with the car, and that holds for the connector too.
- The reader is measured with the pretend receipts of `tools/papers`. The folder `held` there is for the last test only: whoever tunes the reader doesn't look into it.
- `src/core` runs in the browser and in Node, so it uses neither the DOM nor Node's modules.
- In the lists of jobs, symptoms and checks, what goes for hybrids stands in sentences of its own. `adviceFor` in `src/core/looks.ts` takes every sentence with the word "hybrid" in it away from cars that only have an engine.
- `desktop` in `src/web/desktop.ts` is `null` in a browser. A browser shows its own list of adapters and keeps its own storage, the app has neither, so both ways need to work.
- Adapters are often copies with bugs of their own, and Bluetooth cuts replies into pieces anywhere. Reproduce a problem from a report with `tamper` in `test/help.ts` before fixing it.
- The limits in `src/core/compare.ts` and `notable` in `src/core/readings.ts` are rules of thumb. A finding should be rare enough that people still read it.
- The cars in `public/cars` are baked by `tools/cars/bake.mjs`, which fetches one fixed commit of Caruspex for it. Bake again after a change in `tools/cars` and commit both. The names in `src/core/parts.ts` tie the codes, the stage and these files together.

## The page

- It is written for car owners who are not mechanics: everyday words, buttons of two to four words, and what to do next after every error.
- The car is the interface. Words stand on the plain ground of the bay, without cards, boxes or shadows, and color belongs to the paint of the car.
- Amber means "needs a look" and nothing else. It always comes with words or a shape.
- The stage is a picture. Whatever it shows stands in words next to it too, for people who can't see or load it.
- Check changes to the page at phone and desktop size, in light and dark.

## Before you finish

`npm run build` and `npm test` both pass, with nothing skipped: without Chrome, the tests of the page don't run. A push to `main` that passes in CI goes live on its own. A tag with the version from `package.json`, such as `v1.2.3`, makes a release with the Windows installer.
