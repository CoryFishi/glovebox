import { defineConfig } from 'vite';

/** Packs the MCP server into one file that runs without installing anything. */
export default defineConfig({
  publicDir: false,
  build: {
    ssr: 'src/mcp/server.ts',
    target: 'node20',
    outDir: 'dist',
    emptyOutDir: false,
    license: { fileName: 'glovebox-mcp-licenses.txt' },
    rolldownOptions: { output: { entryFileNames: 'glovebox-mcp.mjs' } },
  },
  ssr: { noExternal: true },
});
