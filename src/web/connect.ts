/** How Claude starts the connector, in the two forms its programs want. */

export interface Connector {
  command: string;
  args: string[];
  env: Record<string, string>;
}

/** For a terminal, no matter which one. PowerShell would swallow a bare `--`, so it stands in quotes too. */
export function commandFor({ command, args, env }: Connector): string {
  const settings = Object.entries(env).flatMap(([name, value]) => ['-e', quoted(`${name}=${value}`)]);
  return ['claude mcp add --scope user glovebox', ...settings, '"--"', quoted(command), ...args.map(quoted)].join(' ');
}

/** For the settings file of the Claude app. */
export const settingsFor = ({ command, args, env }: Connector): string => JSON.stringify({ mcpServers: { glovebox: { command, args, env } } }, null, 2);

function quoted(part: string): string {
  if (/^[\w.,:=/@+-]+$/.test(part)) return part;
  // A backslash right before the closing quote would take the quote with it.
  return `"${part.replace(/\\+$/, '$&$&')}"`;
}
