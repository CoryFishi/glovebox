# Cars

What has been tried on real cars, and how it went. To add yours, [send a report](https://github.com/CoryFishi/glovebox/issues/new?template=car.yml).

| Car | Standard | Adapter | Device | Result |
| --- | --- | --- | --- | --- |
| 2008 Pontiac Torrent | Should be OBD-II over CAN | Veepeak OBDCheck BLE | | Not tried yet |
| 2026 Honda Civic Hybrid | Not known yet | Veepeak OBDCheck BLE | | Not tried yet |

## Two standards

- **OBD-II (SAE J1979)** is in every gasoline car sold in the US since model year 1996. Since 2008, all of them send it over the same kind of network, called CAN.
- **OBD on UDS (SAE J1979-2)** takes its place in the US from model year 2027. Some cars from 2025 and 2026 already use it, and many adapters and apps can't talk to those.

Glovebox tries both and shows which one answered.

## Two ways to the adapter

The Windows app talks to the adapter through Windows, and the page through the browser. Both have only been tried with pretend adapters. So say in your report which one you used: if one of them works, the other still has to be tried.

## The first check-up on a car

It is worth a closer look, because it shows whether Glovebox understands this car:

1. Warm the engine up and let it idle.
2. Run a check-up. Open the "Check-ups" tab, then "How this check-up was made" at the end. "Standard" and "Network" belong in the table above.
3. Compare what you can with the dashboard: the warning light, the fuel level, the temperature and the odometer. Not every car reports all of them.
4. Press "Copy the raw data" and put it in the report. The VIN is left out, but look it over before you post it.
