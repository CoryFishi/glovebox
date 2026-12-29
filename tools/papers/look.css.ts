/** What all papers share. */
export const BASE = `
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { background: #fff; color: #000; }
body { font: 10pt/1.25 'Liberation Sans', Arial, sans-serif; }
.page { position: relative; overflow: hidden; break-after: page; break-inside: avoid; background: #fff; }
.page:last-child { break-after: auto; }
table { border-collapse: collapse; width: 100%; }
th { text-align: left; }
.right, td.right, th.right { text-align: right; }
.center, td.center, th.center { text-align: center; }
pre { font: inherit; white-space: pre; }
b { font-weight: 700; }
`;
