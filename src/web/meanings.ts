/**
 * What a reading tells, for owners who aren't mechanics. Only what holds for
 * every car. A reading whose name says it all has no entry.
 */
export const MEANINGS: Record<string, string> = {
  long_trim: 'What the engine has learned to add to its fuel, or to take away. Plus means it needs more fuel than planned.',
  short_trim: 'What the engine adds to its fuel or takes away right now, on top of the long-term trim. It never stands still.',
  lambda: 'How much air comes with the fuel. 1.00 is the ideal mix. Above it there is more air, below it more fuel.',
  lambda_wanted: 'The mix the engine computer is aiming for. 1.00 is ideal, and it leaves that on purpose, for example for full power.',

  rpm: 'How often the engine turns in a minute.',
  load: 'How much air the engine takes in, as a share of the most it could.',
  coolant: 'How hot the liquid is that cools the engine.',
  timing: 'How long before the top of the piston’s way the spark comes. The engine computer moves it all the time.',

  air_flow: 'How much air the engine breathes in, measured right behind the air filter.',
  manifold_pressure: 'The air pressure behind the throttle. At idle it is far below the pressure outside, because the throttle is almost closed.',
  throttle: 'How far the throttle is open. Most cars don’t say 0% even when nobody touches the pedal.',
  fuel_pressure: 'The pressure that pushes the fuel to the injectors.',
  fuel_rail_pressure: 'The pressure right before the injectors. It is very high in engines that inject straight into the cylinders.',

  front_oxygen: 'Looks for oxygen in the exhaust before the catalytic converter. With a warm engine it keeps swinging from low to high.',
  rear_oxygen: 'Looks for oxygen in the exhaust after the catalytic converter. With one that works, it stays much calmer than the front sensor.',
  catalyst: 'How hot the catalytic converter is. It only cleans the exhaust when it is hot.',
  recirculation: 'How much exhaust the engine computer wants to send back into the engine, so it burns less hot.',
  purge: 'How far the engine computer opens the valve that lets fuel vapor from the tank into the engine.',

  voltage: 'What the engine computer gets. With the engine on it is higher, because the 12-volt battery is being charged.',
  plug_voltage: 'The same 12-volt system, measured by the adapter at the diagnostic socket.',
  hybrid_battery: 'Makers fill this in differently: how full the battery is, or how much life it has left.',

  warmups_since_clear: 'How often the engine has warmed up since then. The count stops at 255.',
};

/** Both sides of an engine have the same story. */
export const meaningOf = (id: string): string | undefined => MEANINGS[id] ?? MEANINGS[id.replace(/_[12]$/, '')];
