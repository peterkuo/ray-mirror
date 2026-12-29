// Project-specific headless CDP smoke test for ray-mirror (zero external deps, Silent-on-Pass).
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const appDir = resolve('.');
const shotDir = process.env.SMOKE_SHOT_DIR || '';
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png'
};

// CI installs its own Chromium. Keep local Chrome discovery and explicit overrides.
const ciChrome = process.platform === 'linux' && process.env.GITHUB_ACTIONS === 'true'
  ? (await import('playwright')).chromium.executablePath() : null;

function findBrowser() {
  if (process.env.WEBAPP_BROWSER) return process.env.WEBAPP_BROWSER;
  if (ciChrome) return ciChrome;
  const candidates = [
    process.env.WEBAPP_BROWSER,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
  ].filter(Boolean);
  return candidates.find(p => existsSync(p)) || null;
}

async function launchChromium(executable) {
  const userDataDir = mkdtempSync(join(tmpdir(), 'ray-mirror-smoke-'));
  const portFile = join(userDataDir, 'DevToolsActivePort');
  const proc = spawn(executable, [
    '--headless=new', ...(ciChrome ? ['--no-sandbox'] : []), '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--disable-background-networking',
    '--remote-debugging-port=0',
    `--user-data-dir=${userDataDir}`, 'about:blank'
  ], { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });

  const wsEndpoint = await new Promise((res, rej) => {
    let buf = '';
    let settled = false;
    const finish = (fn, val) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      clearInterval(poller);
      fn(val);
    };
    const timer = setTimeout(() => finish(rej, Error('Timed out waiting for CDP endpoint')), 15000);
    proc.stderr.on('data', chunk => {
      buf += chunk.toString();
      const m = buf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) finish(res, m[1]);
    });
    const poller = setInterval(() => {
      if (!existsSync(portFile)) return;
      try {
        const lines = readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
        const port = Number(lines[0]);
        if (Number.isInteger(port) && port > 0 && lines[1]) {
          finish(res, `ws://127.0.0.1:${port}${lines[1]}`);
        }
      } catch {}
    }, 100);
    proc.once('exit', code => {
      if (code === 0) return;
      finish(rej, Error(`Browser exited early (code ${code}): ${buf.slice(0, 200)}`));
    });
  });

  return { proc, userDataDir, wsEndpoint };
}

async function run() {
  const browser = findBrowser();
  if (!browser) throw Error('No Chromium browser found for smoke test.');

  const server = createServer((req, res) => {
    const pathname = new URL(req.url || '/', 'http://127.0.0.1').pathname;
    const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
    const full = join(appDir, rel);
    if (!existsSync(full) || !statSync(full).isFile()) {
      res.writeHead(404).end('Not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': mime[extname(full)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(readFileSync(full));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const baseUrl = `http://127.0.0.1:${server.address().port}/`;

  const { proc, userDataDir, wsEndpoint } = await launchChromium(browser);
  const cdpUrl = new URL(wsEndpoint);
  const targets = await (await fetch(`http://127.0.0.1:${cdpUrl.port}/json/list`)).json();
  const pageTarget = targets.find(t => t.type === 'page') || targets[0];
  const ws = new WebSocket(pageTarget.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });

  let id = 0;
  const pending = new Map();
  const errors = [];
  ws.onmessage = ev => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { res, rej } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) rej(Error(msg.error.message));
      else res(msg.result);
    } else if (msg.method === 'Runtime.exceptionThrown') {
      errors.push('pageerror: ' + (msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text));
    } else if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
      errors.push('console.error: ' + msg.params.entry.text);
    }
  };
  const send = (method, params = {}) => new Promise((res, rej) => {
    const cid = ++id;
    pending.set(cid, { res, rej });
    ws.send(JSON.stringify({ id: cid, method, params }));
  });
  const evalJs = async expression => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text || 'eval error');
    return r.result?.value;
  };
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const capture = async name => {
    if (!shotDir) return;
    mkdirSync(shotDir, { recursive: true });
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(shotDir, name), Buffer.from(shot.data, 'base64'));
  };
  const failures = [];

  try {
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Log.enable');

    // 1. Desktop 1280x800 load & layout
    await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: baseUrl });
    await wait(500);
    await evalJs(`{ const s = document.getElementById('language'); s.value = 'zh-TW'; s.dispatchEvent(new Event('change')); }`);
    await wait(200);

    const desk = await evalJs(`({
      title: document.title,
      version: document.getElementById('version')?.textContent || '',
      overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
      mirrors: document.querySelectorAll('.cell-mirror').length,
      boardW: document.getElementById('board')?.getBoundingClientRect().width || 0
    })`);
    const expectedRelease = readFileSync(join(appDir, 'version.js'), 'utf8').match(/RELEASE\s*=\s*'(v\d+)'/)?.[1] || 'v002';
    if (!desk.version.includes(expectedRelease) || !desk.version.includes('Beta') || !desk.version.includes('TaiOne')) {
      failures.push('Header version/Beta/TaiOne missing: ' + desk.version);
    }
    if (desk.overflow) failures.push('Desktop 1280x800 horizontal overflow');
    if (desk.mirrors < 3) failures.push('Expected >= 3 mirrors on Daily I, got ' + desk.mirrors);
    if (desk.boardW < 250) failures.push('Desktop board too small: ' + desk.boardW);
    await capture('desktop-daily1.png');

    // 2. Interactive flow: click mirror, verify moves increment, reload persistence
    await evalJs(`document.querySelector('.cell-mirror').click()`);
    await wait(120);
    const afterTap = await evalJs(`({
      moves: document.getElementById('moveCount').textContent,
      undoDisabled: document.getElementById('undoBtn').disabled,
      resetDisabled: document.getElementById('resetBtn').disabled,
      stored: Boolean(localStorage.getItem('ray-mirror.state'))
    })`);
    if (afterTap.moves !== '01') failures.push('Expected moveCount 01 after tap, got ' + afterTap.moves);
    if (afterTap.undoDisabled || afterTap.resetDisabled) failures.push('Undo/Reset stayed disabled after tap');
    if (!afterTap.stored) failures.push('localStorage state was not saved after tap');

    await send('Page.reload', { ignoreCache: true });
    await wait(400);
    const afterReload = await evalJs(`document.getElementById('moveCount').textContent`);
    if (afterReload !== '01') failures.push('Expected moveCount 01 after reload, got ' + afterReload);

    // Hint, Reset, Undo
    await evalJs(`document.getElementById('hintBtn').click()`);
    await wait(100);
    const hintCount = await evalJs(`document.querySelectorAll('.cell-mirror[data-hint="true"]').length`);
    if (hintCount !== 1) failures.push('Expected 1 hinted mirror, got ' + hintCount);

    await evalJs(`document.getElementById('resetBtn').click()`);
    await wait(100);
    if ((await evalJs(`document.getElementById('moveCount').textContent`)) !== '00') {
      failures.push('Reset did not restore moveCount to 00');
    }
    await evalJs(`document.getElementById('undoBtn').click()`);
    await wait(100);
    if ((await evalJs(`document.getElementById('moveCount').textContent`)) !== '01') {
      failures.push('Undo after Reset did not restore moveCount to 01');
    }

    // Daily II & III (splitter + dual-color) and Endless
    await evalJs(`document.getElementById('daily1').click()`);
    await wait(160);
    await evalJs(`document.getElementById('daily2').click()`);
    await wait(200);
    const d3Board = await evalJs(`document.getElementById('board').dataset.size`);
    if (d3Board !== '7') failures.push('Expected Daily III 7x7 board, got ' + d3Board);
    await capture('desktop-daily3.png');

    await evalJs(`document.getElementById('modeEndless').click()`);
    await wait(140);
    const endlessVisible = await evalJs(`!document.getElementById('stageLabel').hidden`);
    if (!endlessVisible) failures.push('Endless stageLabel did not appear');

    // Share button safety
    await evalJs(`document.getElementById('shareBtn').click()`);
    await wait(150);
    await evalJs(`if (!document.getElementById('shareBox').hidden) document.getElementById('shareClose').click()`);

    // 3. Mobile 390x844 RWD + min touch target check
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await evalJs(`document.getElementById('modeDaily').click(); document.getElementById('daily0').click();`);
    await wait(250);
    const mob = await evalJs(`({
      overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
      minMirrorW: Math.min(...[...document.querySelectorAll('.cell-mirror')].map(b => b.getBoundingClientRect().width)),
      minActionH: Math.min(...[...document.querySelectorAll('.controls button')].map(b => b.getBoundingClientRect().height))
    })`);
    if (mob.overflow) failures.push('Mobile 390x844 horizontal overflow');
    if (mob.minMirrorW < 44) failures.push('Mobile mirror touch target < 44px: ' + mob.minMirrorW.toFixed(1));
    if (mob.minActionH < 44) failures.push('Mobile action button < 44px: ' + mob.minActionH.toFixed(1));
    await capture('mobile-daily1.png');

    // Extreme locales de & ar RTL on mobile
    for (const lang of ['de', 'ar']) {
      await evalJs(`{ const s = document.getElementById('language'); s.value = '${lang}'; s.dispatchEvent(new Event('change')); }`);
      await wait(120);
      const ov = await evalJs(`({ overflow: document.documentElement.scrollWidth > window.innerWidth + 1, dir: document.documentElement.dir })`);
      if (ov.overflow) failures.push(`Mobile overflow in locale ${lang}`);
      if (lang === 'ar' && ov.dir !== 'rtl') failures.push('ar locale did not set dir=rtl');
    }

    // 4. Solve flow verification via hint clicks on Daily I
    await evalJs(`{ const s = document.getElementById('language'); s.value = 'zh-TW'; s.dispatchEvent(new Event('change')); document.getElementById('daily0').click(); }`);
    await wait(150);
    for (let step = 0; step < 12; step++) {
      const isSolved = await evalJs(`document.getElementById('board').dataset.solved === 'true'`);
      if (isSolved) break;
      await evalJs(`{ document.getElementById('hintBtn').click(); const h = document.querySelector('.cell-mirror[data-hint="true"]'); if (h) h.click(); }`);
      await wait(80);
    }
    const solvedState = await evalJs(`({
      solved: document.getElementById('board').dataset.solved,
      nextVisible: !document.getElementById('nextBtn').hidden
    })`);
    if (solvedState.solved !== 'true' || !solvedState.nextVisible) {
      failures.push('Puzzle solve flow failed to connect and show Next button: ' + JSON.stringify(solvedState));
    }
    // Verify solved board locks mirror clicks against accidental taps
    await evalJs(`document.querySelector('.cell-mirror').click()`);
    await wait(80);
    const stillSolved = await evalJs(`document.getElementById('board').dataset.solved`);
    if (stillSolved !== 'true') {
      failures.push('Solved board did not lock against accidental mirror click');
    }
    await capture('mobile-solved.png');

    // 4b. Verify share #hash clears URL hash and isolates local storage progress
    const savedBeforeShare = await evalJs(`localStorage.getItem('ray-mirror.state')`);
    await send('Page.navigate', { url: baseUrl + '#m=e&s=sharetest&l=7' });
    await wait(400);
    const shareCheck = await evalJs(`({
      hash: location.hash,
      bannerVisible: !document.getElementById('sharedBanner').hidden,
      stage: document.getElementById('stageLabel').textContent
    })`);
    if (shareCheck.hash !== '') failures.push('Share hash was not cleared from URL: ' + shareCheck.hash);
    if (!shareCheck.bannerVisible || shareCheck.stage !== 'Lv 07') {
      failures.push('Shared session did not activate properly: ' + JSON.stringify(shareCheck));
    }
    await evalJs(`document.querySelector('.cell-mirror').click()`);
    await wait(100);
    const savedAfterShareTap = await evalJs(`localStorage.getItem('ray-mirror.state')`);
    if (savedAfterShareTap !== savedBeforeShare) {
      failures.push('Playing shared puzzle overwrote local saved progress!');
    }
    await evalJs(`document.getElementById('exitSharedBtn').click()`);
    await wait(150);
    const bannerAfterExit = await evalJs(`document.getElementById('sharedBanner').hidden`);
    if (!bannerAfterExit) failures.push('Shared banner did not hide after exiting shared session');

    // 5. Offline file:// verification
    const offlineFile = pathToFileURL(join(appDir, 'offline.html')).href;
    await send('Page.navigate', { url: offlineFile });
    await wait(400);
    const offOk = await evalJs(`document.querySelectorAll('.cell-mirror').length >= 3 && !document.getElementById('update')`);
    if (!offOk) failures.push('offline.html did not render interactive board cleanly');

    if (errors.length) failures.push(...errors);
  } finally {
    ws.close();
    proc.kill();
    server.close();
    try { rmSync(userDataDir, { recursive: true, force: true }); } catch {}
  }

  if (failures.length) {
    console.error('FAIL ray-mirror smoke:');
    for (const f of failures) console.error(' - ' + f);
    process.exit(1);
  }
  console.log('PASS ray-mirror smoke (desktop 1280x800, mobile 390x844, reload persistence, solve/Next, de/ar RTL, offline file://, 0 errors)');
}

run().catch(err => {
  console.error('FAIL ray-mirror smoke:', err.message);
  process.exit(1);
});
