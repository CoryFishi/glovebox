# Glovebox

An AI mechanic with a memory. Glovebox reads your car's trouble codes and sensors through a small Bluetooth adapter and saves every check-up. Claude can then tell you what may be wrong and what has changed since last time.

**[Open Glovebox](https://coryfishi.github.io/glovebox/)**, or [try it with pretend cars](https://coryfishi.github.io/glovebox/#/demo) if you have no adapter.

![A pretend 2008 Pontiac Torrent in Glovebox: one stored code, the warning light is on, and the fuel correction has been rising since August](docs/torrent.png)

> [!NOTE]
> Nobody has tried Glovebox on a real car yet. The first two will be a 2008 Pontiac Torrent and a 2026 Honda Civic Hybrid. The [list of cars](docs/cars.md) shows what has been tried.

## Check a car

You need:

- **An adapter with Bluetooth LE** for the car's diagnostic socket, such as the Veepeak OBDCheck BLE. Adapters that only have Wi-Fi or the older kind of Bluetooth don't work.
- **Chrome or Edge** on a Windows PC, a Mac or a Chromebook, or Chrome on an Android phone. On an iPhone it takes a browser that can use Bluetooth, such as the free [Bluefy](https://apps.apple.com/app/id1492822055). Nobody has tried that with Glovebox yet.

Then:

1. Park, and plug the adapter in. The socket is under the dashboard, near the steering wheel.
2. Start the engine, but never in a closed garage. A hybrid has to show Ready on the dash.
3. Open your car in Glovebox, press "Run a check-up" and choose the adapter.
4. Unplug the adapter afterwards. The socket has power even when the car is off, so a forgotten adapter keeps drawing from the battery.

A check-up reads the trouble codes, the warning light, the car's self-tests and its standard readings, such as fuel trims, temperatures and voltages. From the second one on, you also see what has moved.

## Ask Claude

- **In any chat:** press "Copy for Claude" on the car's page and paste it.
- **In Claude Code:** open "Your data" on a computer and choose a folder. Glovebox then saves everything there too, and shows you how to add a small connector (an MCP server). With it, Claude can look things up whenever you ask, and leave notes such as "new spark plugs".

## What it doesn't do

- **It changes nothing in the car.** Glovebox can only send what is on [a short list of questions](src/core/guard.ts). Clearing codes or starting tests isn't on it.
- **It doesn't see everything.** Airbags, brakes, steering and body have their own codes, and Glovebox can't read those. "No codes" says nothing about them.
- **It doesn't replace a mechanic.** Claude can be wrong. If something is off with the brakes or the steering, or the airbag light is on, go and see one.

## Where your data goes

Your cars, check-ups and notes stay in your browser. Glovebox has no server for them, and the page can't connect to anything but its own files. Claude only gets what you paste, or what it looks up in the folder you chose. Of the VIN, Glovebox keeps just the last four characters, to notice when a check-up is about to land on the wrong car.

## Help out

Have you tried it on your car? [Tell us how it went](https://github.com/CoryFishi/glovebox/issues/new?template=car.yml), even if it just worked.

To work on the code you need Node.js 24 or newer, and Chrome for the tests:

```sh
npm install
npm run dev      # the page, on your computer
npm test         # everything, including the finished page in Chrome
npm run build    # the finished page and the connector, in dist/
```

| Folder | What it does |
| --- | --- |
| `src/core` | Talks to the adapter, decodes the answers and compares check-ups |
| `src/web` | The page |
| `src/mcp` | The connector for Claude |

[AGENTS.md](AGENTS.md) has the rules the code follows, for people and for coding agents.

## Thanks

These projects are all under the MIT license, and Glovebox learned from them:

- [obdscope](https://github.com/PaulJulius/obdscope) has read a real car with the same Veepeak adapter. It showed how to talk to it, and some of its test values are used here.
- [Caruspex](https://github.com/SenseiIssei/Caruspex) and [zelos-extension-obd](https://github.com/zeloscloud/zelos-extension-obd) showed how the newest cars answer. Some of Caruspex's example replies are used in the tests.

## License

[MIT](LICENSE). Glovebox isn't made or endorsed by Anthropic, Veepeak or any car maker.
