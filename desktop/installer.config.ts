import type { Configuration } from 'electron-builder';

/** Makes one file that installs Glovebox for whoever opens it, without administrator rights. The log survives uninstalling. */
export default {
  appId: 'io.github.coryfishi.glovebox',
  productName: 'Glovebox',
  copyright: 'Copyright © 2026 Glovebox contributors',
  directories: { app: 'release/app', output: 'release' },
  // Claude starts the connector from outside, so it can't be in the archive with the rest.
  extraResources: [{ from: 'release', filter: ['glovebox-mcp*'] }],
  // Everything is packed into main.js already. Without this, node_modules would come along.
  beforeBuild: async () => false,
  // The app doesn't update itself, so it needs none of the files for that.
  publish: null,
  win: { target: 'nsis', icon: 'public/icon-512.png' },
  nsis: { artifactName: 'Glovebox-Setup-${version}.${ext}', differentialPackage: false, packElevateHelper: false },
  electronFuses: {
    // Stays on: Claude starts the connector with this program, so nobody has to install Node.js.
    runAsNode: true,
    enableNodeOptionsEnvironmentVariable: false,
    enableNodeCliInspectArguments: false,
    // Only the app that was packed here starts, and only unchanged.
    enableEmbeddedAsarIntegrityValidation: true,
    onlyLoadAppFromAsar: true,
    // The page comes from app://, not from file://.
    grantFileProtocolExtraPrivileges: false,
  },
} satisfies Configuration;
