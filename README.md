<p align="center">
  <a href="https://coryfishi.github.io/glovebox/#/demo">
    <img src="docs/readme/banner.webp" alt="Glovebox: know what your car needs next. The log, the care plan and the check-ups, all in one place.">
  </a>
</p>

<h1 align="center">Glovebox</h1>

<p align="center">
Your at-home mechanic. Log everything about your car,<br>
and Glovebox tells you what to do next.
</p>

<p align="center">
    <a href="https://coryfishi.github.io/glovebox/#/demo"><b>Try the demo</b></a> •
    <a href="https://github.com/CoryFishi/glovebox/releases/latest"><b>Windows app</b></a> •
    <a href="https://coryfishi.github.io/glovebox/"><b>Open in a browser</b></a> •
    <a href="docs/cars.md"><b>Tested cars</b></a> •
    <a href="https://github.com/CoryFishi/glovebox/issues"><b>Issues</b></a> •
    <a href="CONTRIBUTING.md"><b>Contributing</b></a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/glovebox-dark.webp">
  <img alt="Glovebox with a pretend 2008 Pontiac Torrent. A list says what to do next. Beside it stands the car, see-through, with the parts from the list lit up in its engine bay" src="docs/glovebox-light.webp">
</picture>

# What is Glovebox?

Glovebox keeps everything about your car in one place and works out what is due, what may be wrong, and where in the car to look.

- **A log.** Repairs, fill-ups, receipts and things you noticed, so it knows when each job was last done.
- **A care plan.** What to do now and what can wait, with the parts that fit.
- **Check-ups.** With a small Bluetooth adapter it reads trouble codes and sensors, and says what they mean in plain words.
- **Claude.** Ask questions, and Claude can answer them from all of it.

> [!NOTE]
> Nobody has run a check-up on a real car yet. The first two will be a 2008 Pontiac Torrent and a 2026 Honda Civic Hybrid. The [list of cars](docs/cars.md) shows what has been tried.

# Installation

To look around without installing anything, [try it with pretend cars](https://coryfishi.github.io/glovebox/#/demo).

## Windows app

Download the installer from the [latest release](https://github.com/CoryFishi/glovebox/releases/latest) and open it. It isn't signed, so Windows may warn you: press "More info", then "Run anyway". It needs no administrator rights. The app shows its page with Microsoft's WebView2, which comes with Windows 11 and most of Windows 10. If it is missing, the installer gets it from Microsoft.

The app doesn't update itself. To get a newer version, run its installer over the old one. What you logged stays, even if you remove the app.

## In a browser

[Open Glovebox](https://coryfishi.github.io/glovebox/) on a phone, a Mac or any other computer. There is no account, and what you log stays in that browser.

# Screenshots

The cars in these pictures are pretend ones.

<table>
  <tr>
    <td width="50%"><picture> <source media="(prefers-color-scheme: dark)" srcset="docs/readme/problem-dark.webp"> <img src="docs/readme/problem.webp" alt="The usual causes of an engine that runs lean, numbered in the list and in the car"></picture><br><b>Find the cause</b></td>
    <td width="50%"><picture> <source media="(prefers-color-scheme: dark)" srcset="docs/readme/care-dark.webp"> <img src="docs/readme/care.webp" alt="The care plan of the Torrent, with an oil change due now"></picture><br><b>Care plan</b></td>
  </tr>
  <tr>
    <td width="50%"><picture> <source media="(prefers-color-scheme: dark)" srcset="docs/readme/parts-dark.webp"> <img src="docs/readme/parts.webp" alt="The shopping list with the oil filter that fits"></picture><br><b>Parts</b></td>
    <td width="50%"><picture> <source media="(prefers-color-scheme: dark)" srcset="docs/readme/log-dark.webp"> <img src="docs/readme/log.webp" alt="The log with what the car costs and how much fuel it uses"></picture><br><b>Log</b></td>
  </tr>
  <tr>
    <td width="50%"><picture> <source media="(prefers-color-scheme: dark)" srcset="docs/readme/receipts-dark.webp"> <img src="docs/readme/receipts.webp" alt="The page for receipts, with a pretend one to try"></picture><br><b>Receipts</b></td>
    <td width="50%"><picture> <source media="(prefers-color-scheme: dark)" srcset="docs/readme/check-up-dark.webp"> <img src="docs/readme/check-up.webp" alt="A check-up with its trouble code and what has changed"></picture><br><b>Check-ups</b></td>
  </tr>
</table>

# Features

- **It says what's next.** Each car's page starts with a short list: first what needs a look, then what is due. Put off what can wait, and it comes back later.
- **It remembers.** Log repairs, fill-ups, messages on the dash, things you noticed and things to do. From then on it knows when each job was last done, what the car costs you and how much fuel it uses.
- **It files your receipts.** Drop in a photo, a PDF, a service history or a spreadsheet. Glovebox finds the right car, reads the day, the mileage, the work and the cost, and puts it into the log by itself. The original stays with the entry. If something isn't clear, it asks.
- **It finds the parts.** For each job you can see which part fits and who says so. One click opens the search of a parts store with your car filled in. The shopping list ticks itself off when you add the receipt.
- **It plans the care.** For the 2008 Pontiac Torrent and the 2026 Honda Civic Hybrid, the plan comes from the manual and says on which page. Other cars get common rules. For each job you can read how hard it is, what you need and how it goes, or why it belongs in a shop.
- **It helps when something's wrong.** Pick what you hear, smell, see or feel, and Glovebox lists the usual causes, the easiest to check first. Tick off what's fine until you've found it, or take the list to a shop. It also says when to stop driving.
- **It shows where.** Whatever has a place in the car lights up there, in 3D. What needs a look has the same number in the list and in the car.
- **It reads the car.** A check-up shows trouble codes and sensors in plain words, and what has changed since the last one.

# Check a car

The log and the care plan work without any hardware. For a check-up you need:

- **An adapter with Bluetooth LE** for the car's diagnostic socket, such as the Veepeak OBDCheck BLE. Adapters that only have Wi-Fi or the older kind of Bluetooth don't work.
- **A computer or phone with Bluetooth** that you can take to the car. The app runs on Windows 10 and 11. In a browser, use Chrome or Edge on a computer, or Chrome on an Android phone. An iPhone needs a browser that can use Bluetooth, such as the free [Bluefy](https://apps.apple.com/app/id1492822055). Nobody has tried that with Glovebox yet.

Then:

1. Park, and plug the adapter in. The socket is under the dashboard, near the steering wheel.
2. Start the engine, but only outdoors, never in a garage. A hybrid has to show Ready on the dash.
3. Open your car in Glovebox, press "Run a check-up" and choose the adapter.
4. Unplug the adapter afterwards. The socket has power even when the car is off, so a forgotten adapter keeps drawing from the battery.

A check-up reads the trouble codes, the warning light, the car's self-tests and its standard readings, such as fuel trims, temperatures and voltages.

# Ask Claude

- **From the app:** if Claude Code is on the computer, press "Ask Claude" on a car's page. Claude Code opens with a question typed in, and it can look into the log, the care plan and the check-ups. It can also log what you tell it, such as "new spark plugs today, $64", go through the receipts that Glovebox couldn't file, and compare prices for the parts on your shopping list.
- **In any chat:** press "Copy for Claude" on a car's page and paste it.
- **In Claude Desktop, or from anywhere in Claude Code:** open "Your data" and follow the steps under "Talk to Claude about your cars". From Chrome or Edge on a computer this works with Claude Code. Choose a folder there first, then download the connector for Windows, Mac or Linux. It is a single small program. It isn't signed, so a Mac may block it until you allow it in its settings under "Privacy & Security".

# What it doesn't do

- **It changes nothing in the car.** Glovebox can only send what is on [a short list of questions](crates/core/src/guard.rs). Clearing codes or starting tests isn't on it.
- **It doesn't see everything.** Airbags, brakes, steering and body have their own codes, and Glovebox can't read those. "No codes" says nothing about them.
- **It doesn't know your car, only its kind.** The car in the picture is a typical one, so a part may sit elsewhere in yours. A code only says where the car noticed something, not what to replace.
- **It can misread a receipt.** It was made with pretend receipts, and nobody has tried it with a pile of real ones yet. It reads print, not handwriting. What it isn't sure of, it leaves out and says so.
- **It doesn't know prices.** Glovebox buys and sells nothing, and no store pays for a place in its list. Check that a part fits before you pay.
- **It doesn't replace a mechanic.** Glovebox and Claude can both be wrong, and no mechanic has read its texts yet. If something is off with the brakes or the steering, or the airbag light is on, go and see one.

# Where your data goes

Everything you log stays on your device: the app keeps it as files in a folder, the page keeps it in your browser. Your receipts are read there too. Glovebox has no server and can't connect to anything but its own files.

- **Claude** only gets what you paste, or what it looks up in your folder once you connect it. When it looks at a receipt, it sees the whole picture, which can show your name, your address and the full VIN.
- **A parts store** that you open from Glovebox gets the year, make and model of your car and the name of the part, because they are in the link.
- **Your phone:** with "Use your phone", a photo goes straight to your computer, through your own network and without a server in between. It isn't encrypted on that way, so do it at home and not in a public Wi-Fi. This way in is only open while the code is on the screen.
- **The VIN:** from a check-up, Glovebox keeps just the last four characters, to notice when one is about to land on the wrong car. The original of a receipt stays as it is, with everything that is printed on it.

# Help out

- **Have you tried it on your car?** [Tell us how it went](https://github.com/CoryFishi/glovebox/issues/new?template=car.yml), even if it just worked.
- **Do you have your car's manual?** Turn it into a care plan: copy a file in [`crates/core/src/models`](crates/core/src/models) and check each line against the manual.

To work on the code you need [Rust](https://rustup.rs), Node.js 24.2 or newer, and Chrome for the tests. The app itself can only be built on Windows:

```sh
npm install
npm run app        # the desktop app
npm run dev        # the same page in a browser
npm test           # everything, including the finished page in Chrome and the app
cargo test --workspace --exclude glovebox  # the tests in Rust. On Windows, leave out the exclude
npm run build      # the finished page, in dist/
npm run mcp        # the connector for Claude
npm run installer  # the Windows installer, in release/
```

| Folder | What it does |
| --- | --- |
| `crates/core` | Everything Glovebox knows: jobs, symptoms, care plans and suggestions. Also talks to the adapter, decodes the answers and understands receipts |
| `crates/files` | The Glovebox folder: records, originals and the inbox |
| `crates/connector` | The connector for Claude |
| `crates/app` | The Windows app around the page: its window, Bluetooth and the files |
| `crates/phone` | Takes photos from the owner's phone |
| `crates/page` | The core as WebAssembly, for the page |
| `src/core` | The way from the page into the core, with its types |
| `src/web` | The page. The 3D car is in `src/web/stage` |
| `desktop` | Builds the app and its installer |
| `tools/cars` | Makes the 3D cars in `public/cars` |
| `tools/reading` | Makes the networks in `public/scan/ocr` that read photos |
| `tools/papers` | Makes the pretend receipts that the reader is measured with |

[AGENTS.md](AGENTS.md) has the rules the code follows, for people and for coding agents.

# Thanks

These projects are all under the MIT license, and Glovebox learned from them:

- [Caruspex](https://github.com/SenseiIssei/Caruspex) has the see-through cars that ours are made from, inside and out. It also showed how the newest cars answer, and some of its example replies are used in the tests.
- [obdscope](https://github.com/PaulJulius/obdscope) has read a real car with the same Veepeak adapter. It showed how to talk to it, and some of its test values are used here.
- [zelos-extension-obd](https://github.com/zeloscloud/zelos-extension-obd) showed how the newest cars answer, too.

Receipts are read by the networks of [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR) (Apache 2.0), which run in [ONNX Runtime](https://github.com/microsoft/onnxruntime) (MIT). [PDF.js](https://github.com/mozilla/pdf.js) (Apache 2.0) opens PDF files, and [libheif](https://github.com/strukturag/libheif) (LGPL 3.0) opens photos from an iPhone.

The typeface is [Barlow](https://github.com/jpt/barlow) by Jeremy Tribby, which takes after California's car plates and highway signs. It is under the SIL Open Font License.

# License

[MIT](LICENSE). Glovebox isn't made or endorsed by Anthropic, Veepeak or any car maker.
