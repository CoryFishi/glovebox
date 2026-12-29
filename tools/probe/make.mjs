// Temporary: finds out why the app sometimes shows no page when it is started again on GitHub's Windows.
import { readFileSync, writeFileSync } from 'node:fs';
const edit = (from, to, ...swaps) => {
  let text = readFileSync(from, 'utf8').replaceAll('\r\n', '\n');
  for (const [a, b] of swaps) {
    if (text.split(a).length !== 2) throw new Error(`${from}: ${a}`);
    text = text.replace(a, () => b);
  }
  writeFileSync(to, text);
};
const RS = 'crates/app/src/window.rs';
edit(RS, RS,
  ['    wait_for_the_last_browser(&web);\n', '    trace("waits");\n    wait_for_the_last_browser(&web);\n    trace("waited");\n'],
  ['    let window = switched(window).build()?;\n', '    let window = switched(window).build()?;\n    trace("built");\n'],
  ['            let app = window.app_handle().clone();\n            match load.event() {', '            let app = window.app_handle().clone();\n            trace(&format!("load {:?} {}", load.event(), load.url()));\n            match load.event() {'],
  ['    show_at(&window, &place)?;\n', '    show_at(&window, &place)?;\n    trace("shown");\n'],
  ['/// Somebody has started the app once more.', `fn trace(what: &str) {
    let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_millis() % 1_000_000;
    eprintln!("  trace {now} pid {} {what}", std::process::id());
}

/// Somebody has started the app once more.`]);
edit('test/desktop.test.ts', 'test/zz-probe.test.ts',
  ["  test('finds adapters, takes a choice", `  test('probe', { timeout: 1_000_000 }, async () => {
    const until = Date.now() + 420_000;
    let [rounds, stuck] = [0, 0];
    while (Date.now() < until && stuck < 6) {
      rounds += 1;
      console.log('ROUND', rounds);
      const first = await start();
      await first.shelf.evaluate((shelf, car) => shelf.save(car), torrent);
      await first.app.close();
      console.log('CLOSED', Date.now() % 1_000_000);
      if (process.env.PROBE === 'pause') await new Promise((next) => setTimeout(next, 2000));
      if (process.env.PROBE === 'fresh') await rm(join(first.data, 'WebView', 'EBWebView', 'DevToolsActivePort'), { force: true });
      try {
        const again = await start(first.data);
        await again.app.close();
      } catch (error) {
        stuck += 1;
        console.log('FAILED', String(error));
      }
    }
    console.log('RESULT', process.env.PROBE, 'rounds', rounds, 'stuck', stuck);
  });

  test('finds adapters, takes a choice`],
  ["    await new Promise((next) => setTimeout(next, 50));\n  }\n  program.kill();\n", `    if (tries === 250) {
      const { stdout } = await run('powershell', ['-NoProfile', '-Command', "Get-CimInstance Win32_Process -Filter \\"name='msedgewebview2.exe' or name='glovebox.exe'\\" | % { $t = if ($_.CommandLine -match '--type=(\\\\S+)') { $matches[1] } else { 'main' }; $p = Get-Process -Id $_.ProcessId; \\"$($_.Name) $($_.ProcessId) of $($_.ParentProcessId) $($_.CreationDate.ToString('HH:mm:ss.fff')) $t cpu $($p.CPU) threads $($p.Threads.Count)\\"; if ($t -eq 'main') { $_.CommandLine } }"]);
      console.log('STUCK', Date.now() % 1_000_000, 'pid', program.pid, 'port file', JSON.stringify(await readFile(file, 'utf8').catch(String)), 'pages', JSON.stringify(pages),
        'version', await fetch(\`http://127.0.0.1:\${port}/json/version\`).then((a) => a.text(), (e) => String(e.cause ?? e)),
        'lock', await readFile(join(data, 'WebView', 'EBWebView', 'lockfile')).then(() => 'there', (e) => e.code), '\\n' + stdout);
      break;
    }
    await new Promise((next) => setTimeout(next, 50));
  }
  program.kill();
`]);
