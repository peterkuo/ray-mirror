'use strict';

(() => {
  const el = id => document.getElementById(id);
  const LANG_KEY = 'ray-mirror.language';
  const STATE_KEY = 'ray-mirror.state';
  const SCHEMA_VERSION = 1;
  const SVG_NS = 'http://www.w3.org/2000/svg';

  const COLOR_STYLES = {
    amber: { outer: '#e7ad4a', glow: '#f3c66f', core: '#fff5d8', dim: '#756448' },
    teal: { outer: '#4fb0b5', glow: '#78d2d6', core: '#e4fbfc', dim: '#466a6c' }
  };

  const language = el('language');
  const dialog = document.querySelector('dialog');
  const errorBanner = el('errorBanner');
  const toastEl = el('toast');
  const toastTextEl = el('toastText');
  const toastActionEl = el('toastAction');
  let toastTimer = null;
  let toastActionHandler = null;

  // Global error rescue hatch (no silent white screens)
  function showErrorRescue() {
    if (errorBanner) errorBanner.hidden = false;
  }
  window.addEventListener('error', showErrorRescue);
  window.addEventListener('unhandledrejection', showErrorRescue);

  function safeStorageGet(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  function safeStorageSet(key, value) {
    try { localStorage.setItem(key, value); } catch {}
  }
  function safeStorageRemove(key) {
    try { localStorage.removeItem(key); } catch {}
  }

  function svgEl(tag, attrs) {
    const node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    }
    return node;
  }

  // Language setup (R042: version + Beta + by TaiOne pure non-clickable text)
  let langChoice = matchLanguage(new URLSearchParams(location.search).get('lang'));
  langChoice ||= matchLanguage(safeStorageGet(LANG_KEY));

  function renderVersionText() {
    const verEl = el('version');
    if (!verEl) return;
    verEl.replaceChildren(
      document.createTextNode(RELEASE + ' · Beta '),
      Object.assign(document.createElement('span'), { className: 'byline', textContent: 'by TaiOne' })
    );
  }
  renderVersionText();

  language.add(new Option('', 'auto'));
  for (const [code, text] of Object.entries(messages)) {
    language.add(new Option(text.name, code));
  }

  function currentLang() {
    return langChoice || detectLanguage(navigator.languages, navigator.language);
  }

  function t(key) {
    const code = currentLang();
    return messages[code]?.[key] ?? messages.en[key] ?? key;
  }

  function hideToast() {
    if (!toastEl) return;
    clearTimeout(toastTimer);
    toastActionHandler = null;
    toastEl.classList.remove('show', 'has-action');
    if (toastActionEl) toastActionEl.hidden = true;
    if (typeof toastEl.hidePopover === 'function') {
      try {
        if (toastEl.matches(':popover-open')) toastEl.hidePopover();
      } catch {}
    }
  }

  function showToast(text, options = {}) {
    if (!toastEl) return;
    if (toastTextEl) toastTextEl.textContent = text;
    else toastEl.textContent = text;

    const hasAction = Boolean(options.actionLabel && typeof options.onAction === 'function' && toastActionEl);
    toastActionHandler = hasAction ? options.onAction : null;
    if (toastActionEl) {
      toastActionEl.textContent = hasAction ? options.actionLabel : '';
      toastActionEl.hidden = !hasAction;
    }
    toastEl.classList.toggle('has-action', hasAction);
    if (typeof toastEl.showPopover === 'function') {
      try {
        if (!toastEl.matches(':popover-open')) toastEl.showPopover();
      } catch {}
    }
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, options.duration || (hasAction ? 4200 : 1800));
  }

  if (toastActionEl) {
    toastActionEl.onclick = () => {
      const fn = toastActionHandler;
      hideToast();
      if (typeof fn === 'function') fn();
    };
  }

  // Persistent app state with schemaVersion & corrupt JSON self-healing
  function defaultState() {
    return {
      schemaVersion: SCHEMA_VERSION,
      mode: 'daily',
      dailyDate: RayEngine.localDateKey(),
      dailyIndex: 0,
      dailySlots: [{}, {}, {}],
      endlessSeed: String(RayEngine.hashString(RayEngine.localDateKey() + ':endless') % 99999 + 1000),
      endlessLevel: 1,
      endlessSlot: {}
    };
  }

  function sanitizeSlot(slot) {
    if (!slot || typeof slot !== 'object' || Array.isArray(slot)) return {};
    const out = {};
    if (typeof slot.id === 'string') out.id = slot.id;
    if (slot.mirrors && typeof slot.mirrors === 'object' && !Array.isArray(slot.mirrors)) {
      const m = {};
      for (const [k, v] of Object.entries(slot.mirrors)) {
        if (/^\d+,\d+$/.test(k) && (v === 0 || v === 1)) m[k] = v;
      }
      out.mirrors = m;
    }
    if (Number.isInteger(slot.moves) && slot.moves >= 0 && slot.moves < 100000) out.moves = slot.moves;
    if (typeof slot.solved === 'boolean') out.solved = slot.solved;
    return out;
  }

  function loadState() {
    const raw = safeStorageGet(STATE_KEY);
    if (!raw) return defaultState();
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || parsed.schemaVersion !== SCHEMA_VERSION) {
        return defaultState();
      }
      const today = RayEngine.localDateKey();
      const s = defaultState();
      s.mode = parsed.mode === 'endless' ? 'endless' : 'daily';
      if (/^\d{4}-\d{2}-\d{2}$/.test(parsed.dailyDate) && parsed.dailyDate === today) {
        s.dailyDate = parsed.dailyDate;
        if (Array.isArray(parsed.dailySlots) && parsed.dailySlots.length === 3) {
          s.dailySlots = parsed.dailySlots.map(sanitizeSlot);
        }
      }
      if (Number.isInteger(parsed.dailyIndex) && parsed.dailyIndex >= 0 && parsed.dailyIndex <= 2) {
        s.dailyIndex = parsed.dailyIndex;
      }
      if (typeof parsed.endlessSeed === 'string' && /^[A-Za-z0-9_-]{1,12}$/.test(parsed.endlessSeed)) {
        s.endlessSeed = parsed.endlessSeed;
      }
      if (Number.isInteger(parsed.endlessLevel) && parsed.endlessLevel >= 1 && parsed.endlessLevel <= 9999) {
        s.endlessLevel = parsed.endlessLevel;
      }
      s.endlessSlot = sanitizeSlot(parsed.endlessSlot);
      return s;
    } catch {
      safeStorageRemove(STATE_KEY);
      return defaultState();
    }
  }

  let appState = loadState();
  let sharedSession = null;
  let puzzle = null;
  let mirrorStates = {};
  let undoStack = [];
  let moves = 0;
  let solved = false;
  let hintKey = null;
  let mirrorButtons = new Map();
  let statusMessageKey = '';

  // Support deep-link / share hash (#m=d&d=YYYY-MM-DD&i=0 or #m=e&s=SEED&l=LEVEL)
  // Isolated preview session: never overwrites local progress, and clears #hash to prevent reload rollback.
  function applyShareHash(hashStr) {
    const linked = RayEngine.parseShareHash(hashStr);
    if (!linked) return false;
    sharedSession = {
      mode: linked.mode,
      date: linked.date || RayEngine.localDateKey(),
      index: linked.index,
      runSeed: linked.runSeed || '1001'
    };
    if (location.protocol !== 'file:' && location.hash) {
      try {
        history.replaceState(null, '', location.pathname + location.search);
      } catch {}
    }
    return true;
  }
  applyShareHash(location.hash);
  window.addEventListener('hashchange', () => {
    if (applyShareHash(location.hash)) {
      el('shareBox').hidden = true;
      loadCurrentPuzzle();
    }
  });

  function saveState() {
    if (sharedSession) return;
    appState.schemaVersion = SCHEMA_VERSION;
    const slot = {
      id: puzzle ? puzzle.id : '',
      mirrors: Object.assign({}, mirrorStates),
      moves,
      solved
    };
    if (appState.mode === 'daily') {
      appState.dailySlots[appState.dailyIndex] = slot;
    } else {
      appState.endlessSlot = slot;
    }
    safeStorageSet(STATE_KEY, JSON.stringify(appState));
  }

  // Expose safe reload check for installed-app manual updates (site.js)
  window.__rayMirrorCanReload = () => !(!solved && moves > 0);

  function loadCurrentPuzzle() {
    hintKey = null;
    undoStack = [];
    statusMessageKey = '';
    const active = sharedSession || {
      mode: appState.mode,
      date: appState.dailyDate,
      index: appState.mode === 'daily' ? appState.dailyIndex : appState.endlessLevel,
      runSeed: appState.endlessSeed
    };

    if (active.mode === 'daily') {
      puzzle = RayEngine.generatePuzzle({
        mode: 'daily',
        date: active.date,
        index: active.index
      });
    } else {
      puzzle = RayEngine.generatePuzzle({
        mode: 'endless',
        runSeed: active.runSeed,
        index: active.index
      });
    }

    const saved = sharedSession
      ? null
      : (appState.mode === 'daily' ? appState.dailySlots[appState.dailyIndex] : appState.endlessSlot);

    mirrorStates = RayEngine.buildMirrorStateObj(puzzle, 'initial');
    moves = 0;
    solved = false;

    if (saved && saved.id === puzzle.id && saved.mirrors) {
      for (const k of Object.keys(mirrorStates)) {
        if (saved.mirrors[k] === 0 || saved.mirrors[k] === 1) {
          mirrorStates[k] = saved.mirrors[k];
        }
      }
      moves = Number.isInteger(saved.moves) ? saved.moves : 0;
      const tr = RayEngine.traceBeams(puzzle, mirrorStates);
      solved = tr.allSolved;
    }

    buildBoardDOM();
    renderDynamic();
  }

  function buildBoardDOM() {
    const size = puzzle.size;
    const board = el('board');
    const under = el('boardUnder');
    const mirrorLayer = el('mirrorLayer');

    const vb = size * 100;
    under.setAttribute('viewBox', `0 0 ${vb} ${vb}`);
    el('boardOver').setAttribute('viewBox', `0 0 ${vb} ${vb}`);
    under.replaceChildren();
    mirrorLayer.replaceChildren();
    mirrorButtons.clear();

    mirrorLayer.style.gridTemplateColumns = `repeat(${size}, 1fr)`;
    mirrorLayer.style.gridTemplateRows = `repeat(${size}, 1fr)`;

    const cellMap = new Map();
    for (const cell of puzzle.cells) cellMap.set(RayEngine.keyOf(cell.r, cell.c), cell);

    // Draw recessed architectural grid cells
    const pad = 3.5;
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        under.appendChild(svgEl('rect', {
          x: c * 100 + pad,
          y: r * 100 + pad,
          width: 100 - pad * 2,
          height: 100 - pad * 2,
          rx: 9,
          fill: '#36342f',
          stroke: '#434039',
          'stroke-width': 1.2
        }));
        // Subtle architectural corner crosshair dot at interior cell intersections
        if (r < size - 1 && c < size - 1) {
          under.appendChild(svgEl('circle', {
            cx: (c + 1) * 100,
            cy: (r + 1) * 100,
            r: 2.2,
            fill: '#565249'
          }));
        }
      }
    }

    // Draw static architectural objects (walls, splitters, emitters, receivers)
    for (const cell of puzzle.cells) {
      const cx = cell.c * 100 + 50;
      const cy = cell.r * 100 + 50;

      if (cell.type === 'wall') {
        under.appendChild(svgEl('rect', {
          x: cell.c * 100 + 13,
          y: cell.r * 100 + 13,
          width: 74,
          height: 74,
          rx: 10,
          fill: '#545047',
          stroke: '#6c665b',
          'stroke-width': 2
        }));
        // Soft recessed top stone facet
        under.appendChild(svgEl('rect', {
          x: cell.c * 100 + 20,
          y: cell.r * 100 + 19,
          width: 60,
          height: 54,
          rx: 6,
          fill: '#605b51'
        }));
      } else if (cell.type === 'splitter') {
        // Beveled translucent crystal prism diamond
        const pts = `${cx},${cy - 28} ${cx + 28},${cy} ${cx},${cy + 28} ${cx - 28},${cy}`;
        under.appendChild(svgEl('polygon', {
          points: pts,
          fill: 'rgba(220, 228, 228, 0.16)',
          stroke: '#c8d0cf',
          'stroke-width': 2.6,
          'stroke-linejoin': 'round'
        }));
        under.appendChild(svgEl('line', {
          x1: cx - 14, y1: cy, x2: cx + 14, y2: cy,
          stroke: 'rgba(232, 238, 238, 0.45)', 'stroke-width': 1.6
        }));
        under.appendChild(svgEl('line', {
          x1: cx, y1: cy - 14, x2: cx, y2: cy + 14,
          stroke: 'rgba(232, 238, 238, 0.45)', 'stroke-width': 1.6
        }));
        under.appendChild(svgEl('circle', {
          cx, cy, r: 4.5, fill: '#dde4e3'
        }));
      } else if (cell.type === 'emitter') {
        const pal = COLOR_STYLES[cell.color] || COLOR_STYLES.amber;
        const d = RayEngine.DIRS[cell.dir];
        const nozzleX = cx + d.dc * 20;
        const nozzleY = cy + d.dr * 20;
        if (cell.color === 'teal') {
          // Square-chamfer housing for teal (colorblind-safe shape distinction)
          under.appendChild(svgEl('rect', {
            x: cx - 23, y: cy - 23, width: 46, height: 46, rx: 8,
            fill: '#47433b',
            stroke: pal.outer,
            'stroke-width': 3
          }));
          under.appendChild(svgEl('line', {
            x1: cx + d.dc * 12, y1: cy + d.dr * 12, x2: nozzleX, y2: nozzleY,
            stroke: pal.outer,
            'stroke-width': 6,
            'stroke-linecap': 'round'
          }));
          under.appendChild(svgEl('polygon', {
            points: `${cx},${cy - 10} ${cx + 10},${cy} ${cx},${cy + 10} ${cx - 10},${cy}`,
            fill: pal.core
          }));
        } else {
          // Round housing base for amber
          under.appendChild(svgEl('circle', {
            cx, cy, r: 24,
            fill: '#47433b',
            stroke: pal.outer,
            'stroke-width': 3
          }));
          under.appendChild(svgEl('line', {
            x1: cx + d.dc * 12, y1: cy + d.dr * 12, x2: nozzleX, y2: nozzleY,
            stroke: pal.outer,
            'stroke-width': 6,
            'stroke-linecap': 'round'
          }));
          under.appendChild(svgEl('circle', {
            cx, cy, r: 9.5,
            fill: pal.core
          }));
        }
      } else if (cell.type === 'receiver') {
        const pal = COLOR_STYLES[cell.color] || COLOR_STYLES.amber;
        if (cell.color === 'teal') {
          // Rounded square ring for teal receiver
          under.appendChild(svgEl('rect', {
            x: cx - 23, y: cy - 23, width: 46, height: 46, rx: 8,
            fill: '#24231f',
            stroke: pal.dim,
            'stroke-width': 4,
            'data-rec-ring': RayEngine.keyOf(cell.r, cell.c)
          }));
          under.appendChild(svgEl('rect', {
            x: cx - 12.5, y: cy - 12.5, width: 25, height: 25, rx: 4,
            fill: 'none',
            stroke: pal.outer,
            'stroke-width': 2.2,
            'stroke-dasharray': '5 4',
            opacity: '0.68'
          }));
        } else {
          under.appendChild(svgEl('circle', {
            cx, cy, r: 24,
            fill: '#24231f',
            stroke: pal.dim,
            'stroke-width': 4,
            'data-rec-ring': RayEngine.keyOf(cell.r, cell.c)
          }));
          under.appendChild(svgEl('circle', {
            cx, cy, r: 13,
            fill: 'none',
            stroke: pal.outer,
            'stroke-width': 2.2,
            'stroke-dasharray': '5 4',
            opacity: '0.68'
          }));
        }
      }
    }

    // Interactive mirror layer (HTML buttons for reliable ≥44px touch, keyboard, and smooth pivot!)
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const k = RayEngine.keyOf(r, c);
        const cell = cellMap.get(k);
        if (cell && cell.type === 'mirror') {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'cell-mirror';
          btn.dataset.r = String(r);
          btn.dataset.c = String(c);
          btn.dataset.state = String(mirrorStates[k] ?? cell.initial);
          const blade = document.createElement('span');
          blade.className = 'mirror-blade';
          blade.setAttribute('aria-hidden', 'true');
          btn.appendChild(blade);
          btn.addEventListener('click', () => rotateMirror(r, c));
          mirrorLayer.appendChild(btn);
          mirrorButtons.set(k, btn);
        } else {
          const spacer = document.createElement('span');
          spacer.className = 'cell-slot';
          spacer.setAttribute('aria-hidden', 'true');
          mirrorLayer.appendChild(spacer);
        }
      }
    }

    board.dataset.size = String(size);
  }

  function rotateMirror(r, c) {
    if (!puzzle || solved) return;
    const k = RayEngine.keyOf(r, c);
    if (!(k in mirrorStates)) return;

    undoStack.push({
      mirrors: Object.assign({}, mirrorStates),
      moves
    });
    if (undoStack.length > 200) undoStack.shift();

    mirrorStates[k] = mirrorStates[k] === 0 ? 1 : 0;
    moves++;
    if (hintKey === k) hintKey = null;
    statusMessageKey = '';

    const trace = RayEngine.traceBeams(puzzle, mirrorStates);
    solved = trace.allSolved;
    saveState();
    renderDynamic(trace);
  }

  function undoMove() {
    if (!undoStack.length) return;
    const prev = undoStack.pop();
    mirrorStates = prev.mirrors;
    moves = prev.moves;
    hintKey = null;
    statusMessageKey = '';
    const trace = RayEngine.traceBeams(puzzle, mirrorStates);
    solved = trace.allSolved;
    saveState();
    renderDynamic(trace);
  }

  function resetPuzzle() {
    if (!puzzle || moves === 0) return;
    undoStack.push({
      mirrors: Object.assign({}, mirrorStates),
      moves
    });
    mirrorStates = RayEngine.buildMirrorStateObj(puzzle, 'initial');
    moves = 0;
    solved = false;
    hintKey = null;
    statusMessageKey = '';
    saveState();
    renderDynamic();
    showToast(t('resetDone'), {
      actionLabel: t('undo'),
      onAction: undoMove,
      duration: 4200
    });
  }

  function showHint() {
    if (!puzzle || solved) return;
    const hint = RayEngine.pickHintMirror(puzzle, mirrorStates);
    if (hint) {
      hintKey = hint.key;
      statusMessageKey = 'hintShown';
      renderDynamic();
    } else {
      statusMessageKey = 'noHint';
      renderDynamic();
    }
  }

  function exitSharedSession() {
    if (!sharedSession) return;
    sharedSession = null;
    el('shareBox').hidden = true;
    loadCurrentPuzzle();
  }

  function goNext() {
    if (sharedSession) {
      if (sharedSession.mode === 'daily') {
        if (sharedSession.index < 2) {
          sharedSession.index++;
          loadCurrentPuzzle();
          return;
        }
        exitSharedSession();
        return;
      }
      sharedSession.index = Math.min(9999, sharedSession.index + 1);
      loadCurrentPuzzle();
      return;
    }

    if (appState.mode === 'daily') {
      // Advance to next unsolved daily puzzle first; only jump to Endless when all 3 are solved
      for (let step = 1; step <= 2; step++) {
        const candidate = (appState.dailyIndex + step) % 3;
        if (!appState.dailySlots[candidate]?.solved) {
          appState.dailyIndex = candidate;
          loadCurrentPuzzle();
          saveState();
          return;
        }
      }
      if (appState.dailyIndex < 2) {
        appState.dailyIndex++;
        loadCurrentPuzzle();
        saveState();
        return;
      }
      appState.mode = 'endless';
      loadCurrentPuzzle();
      saveState();
      return;
    }
    appState.endlessLevel = Math.min(9999, appState.endlessLevel + 1);
    appState.endlessSlot = {};
    loadCurrentPuzzle();
    saveState();
  }

  function switchMode(mode) {
    if (sharedSession) {
      sharedSession = null;
      appState.mode = mode;
      el('shareBox').hidden = true;
      loadCurrentPuzzle();
      saveState();
      return;
    }
    if (appState.mode === mode) return;
    appState.mode = mode;
    el('shareBox').hidden = true;
    loadCurrentPuzzle();
    saveState();
  }

  function selectDaily(idx) {
    if (sharedSession) {
      sharedSession = null;
      appState.mode = 'daily';
      appState.dailyIndex = idx;
      el('shareBox').hidden = true;
      loadCurrentPuzzle();
      saveState();
      return;
    }
    if (appState.mode !== 'daily' || appState.dailyIndex === idx) return;
    appState.dailyIndex = idx;
    el('shareBox').hidden = true;
    loadCurrentPuzzle();
    saveState();
  }

  function activeContext() {
    if (sharedSession) return sharedSession;
    return {
      mode: appState.mode,
      date: appState.dailyDate,
      index: appState.mode === 'daily' ? appState.dailyIndex : appState.endlessLevel,
      runSeed: appState.endlessSeed
    };
  }

  function buildShareUrl() {
    const base = location.protocol === 'file:'
      ? 'https://peterkuo.github.io/ray-mirror/'
      : location.origin + location.pathname;
    const ctx = activeContext();
    const hash = RayEngine.encodeShareHash({
      mode: ctx.mode,
      date: ctx.date,
      index: ctx.index,
      runSeed: ctx.runSeed
    });
    return base + hash;
  }

  async function sharePuzzle() {
    const url = buildShareUrl();
    const ctx = activeContext();
    const label = ctx.mode === 'daily'
      ? `${t('appTitle')} · ${ctx.date} (${['I', 'II', 'III'][ctx.index]})`
      : `${t('appTitle')} · Lv ${String(ctx.index).padStart(2, '0')}`;
    const parMark = solved && moves <= puzzle.par ? ' ★' : '';
    const summary = solved
      ? `${label} · ${String(moves).padStart(2, '0')}/${String(puzzle.par).padStart(2, '0')}${parMark}`
      : label;
    const shareText = `${summary}\n${url}`;

    if (navigator.share) {
      try {
        await navigator.share({ title: t('appTitle'), text: summary, url });
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
    const clip = navigator.clipboard;
    if (clip && typeof clip.writeText === 'function') {
      const copied = await clip.writeText(shareText).then(() => true).catch(() => false);
      if (copied) {
        el('shareBox').hidden = true;
        showToast(t('copied'));
        return;
      }
    }
    // Safe manual fallback
    const box = el('shareBox');
    const input = el('shareInput');
    input.value = `${summary} ${url}`;
    box.hidden = false;
    input.focus();
    input.select();
  }

  function renderDynamic(existingTrace) {
    const trace = existingTrace || RayEngine.traceBeams(puzzle, mirrorStates);
    const over = el('boardOver');
    const board = el('board');
    over.replaceChildren();

    // Update SVG glow defs
    const defs = svgEl('defs');
    const glowFilter = svgEl('filter', {
      id: 'beamGlow',
      x: '-25%', y: '-25%', width: '150%', height: '150%'
    });
    glowFilter.appendChild(svgEl('feGaussianBlur', { stdDeviation: '4.5', result: 'blur' }));
    defs.appendChild(glowFilter);
    over.appendChild(defs);

    // Draw beam halo layer first, then crisp core layer
    for (const pass of ['halo', 'outer', 'core']) {
      for (const seg of trace.segments) {
        const pal = COLOR_STYLES[seg.color] || COLOR_STYLES.amber;
        const x1 = seg.c1 * 100 + 50;
        const y1 = seg.r1 * 100 + 50;
        const x2 = seg.c2 * 100 + 50;
        const y2 = seg.r2 * 100 + 50;
        const attrs = {
          x1, y1, x2, y2,
          'stroke-linecap': 'round'
        };
        if (pass === 'halo') {
          attrs.stroke = pal.glow;
          attrs['stroke-width'] = 14;
          attrs.opacity = solved ? '0.44' : '0.32';
          attrs.filter = 'url(#beamGlow)';
        } else if (pass === 'outer') {
          attrs.stroke = pal.outer;
          attrs['stroke-width'] = 6;
          attrs.opacity = '0.94';
        } else {
          attrs.stroke = pal.core;
          attrs['stroke-width'] = 2.4;
          attrs.opacity = '0.95';
        }
        over.appendChild(svgEl('line', attrs));
      }
    }

    // Draw subtle light nodes at splitters & stops, plus luminous receiver blooms
    for (const cell of puzzle.cells) {
      const k = RayEngine.keyOf(cell.r, cell.c);
      const cx = cell.c * 100 + 50;
      const cy = cell.r * 100 + 50;
      if (cell.type === 'receiver') {
        const pal = COLOR_STYLES[cell.color] || COLOR_STYLES.amber;
        const isLit = trace.litReceivers.has(k);
        const isWrong = trace.wrongReceivers.has(k);
        const ring = el('boardUnder').querySelector(`[data-rec-ring="${k}"]`);
        if (ring) {
          ring.setAttribute('stroke', isLit ? pal.outer : isWrong ? '#a48379' : pal.dim);
        }
        if (isLit) {
          if (cell.color === 'teal') {
            over.appendChild(svgEl('rect', {
              x: cx - 26, y: cy - 26, width: 52, height: 52, rx: 10,
              fill: pal.glow,
              opacity: '0.28',
              filter: 'url(#beamGlow)'
            }));
            over.appendChild(svgEl('rect', {
              x: cx - 15, y: cy - 15, width: 30, height: 30, rx: 5,
              fill: pal.outer,
              stroke: pal.core,
              'stroke-width': 2.5
            }));
            over.appendChild(svgEl('polygon', {
              points: `${cx},${cy - 8} ${cx + 8},${cy} ${cx},${cy + 8} ${cx - 8},${cy}`,
              fill: pal.core
            }));
          } else {
            over.appendChild(svgEl('circle', {
              cx, cy, r: 28,
              fill: pal.glow,
              opacity: '0.28',
              filter: 'url(#beamGlow)'
            }));
            over.appendChild(svgEl('circle', {
              cx, cy, r: 16,
              fill: pal.outer,
              stroke: pal.core,
              'stroke-width': 2.5
            }));
            over.appendChild(svgEl('circle', {
              cx, cy, r: 7.5,
              fill: pal.core
            }));
          }
        } else if (isWrong) {
          over.appendChild(svgEl('circle', {
            cx, cy, r: 9,
            fill: '#9e827a',
            opacity: '0.7'
          }));
        }
      } else if (cell.type === 'splitter' && trace.hitSplitters.has(k)) {
        over.appendChild(svgEl('circle', {
          cx, cy, r: 12,
          fill: '#fff6de',
          opacity: '0.45',
          filter: 'url(#beamGlow)'
        }));
      }
    }

    // Update interactive mirror button states and accessible labels
    for (const [k, btn] of mirrorButtons.entries()) {
      const st = mirrorStates[k] ?? 0;
      btn.dataset.state = String(st);
      btn.dataset.hit = trace.hitMirrors.has(k) ? 'true' : 'false';
      btn.dataset.hint = hintKey === k ? 'true' : 'false';
      const symbol = st === 0 ? '/' : '\\';
      btn.setAttribute('aria-label', `${Number(btn.dataset.r) + 1},${Number(btn.dataset.c) + 1} ${symbol}`);
    }

    // Update board solved state & metrics
    board.dataset.solved = solved ? 'true' : 'false';
    el('litCount').textContent = `${trace.litReceivers.size}/${trace.receiverCount}`;
    el('moveCount').textContent = String(moves).padStart(2, '0');
    el('parLabel').textContent = String(puzzle.par).padStart(2, '0');

    // Shared preview banner
    const sharedBanner = el('sharedBanner');
    if (sharedBanner) {
      sharedBanner.hidden = !sharedSession;
      if (sharedSession) {
        const tag = sharedSession.mode === 'daily'
          ? `${sharedSession.date} (${['I', 'II', 'III'][sharedSession.index]})`
          : `Lv ${String(sharedSession.index).padStart(2, '0')}`;
        el('sharedLabel').textContent = `${t('sharedBanner')} · ${tag}`;
      }
    }

    // Mode tabs & stage dots
    const ctx = activeContext();
    const isDaily = ctx.mode === 'daily';
    el('modeDaily').setAttribute('aria-selected', !sharedSession && isDaily ? 'true' : 'false');
    el('modeEndless').setAttribute('aria-selected', !sharedSession && !isDaily ? 'true' : 'false');
    el('dailyDots').hidden = !isDaily;
    el('stageLabel').hidden = isDaily;

    let dailyAllDone = true;
    for (let i = 0; i < 3; i++) {
      const dot = el('daily' + i);
      const slotSolved = !sharedSession && Boolean(appState.dailySlots[i]?.solved);
      if (!slotSolved) dailyAllDone = false;
      dot.dataset.solved = slotSolved ? 'true' : 'false';
      dot.setAttribute('aria-current', isDaily && ctx.index === i ? 'true' : 'false');
    }
    el('stageLabel').textContent = `Lv ${String(ctx.index).padStart(2, '0')}`;

    // Action availability
    el('undoBtn').disabled = undoStack.length === 0;
    el('resetBtn').disabled = moves === 0;
    el('hintBtn').disabled = solved;

    // Status message & Next button (fixed row height avoids jitter)
    const statusEl = el('statusText');
    const nextBtn = el('nextBtn');
    if (solved) {
      const baseText = (!sharedSession && isDaily && dailyAllDone) ? t('dailyDone') : t('solved');
      statusEl.textContent = moves <= puzzle.par ? `★ ${baseText}` : baseText;
      nextBtn.hidden = false;
    } else if (statusMessageKey) {
      statusEl.textContent = t(statusMessageKey);
      nextBtn.hidden = true;
    } else {
      statusEl.textContent = '';
      nextBtn.hidden = true;
    }
  }

  function translate() {
    const code = currentLang();
    const dict = messages[code];
    document.documentElement.lang = code;
    document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
    document.title = dict.appTitle;
    language.options[0].textContent = dict.auto;
    language.value = langChoice || 'auto';
    for (const id of ['language', 'help', 'close']) {
      const node = el(id);
      if (node) node.setAttribute('aria-label', dict[id]);
    }
    const shareClose = el('shareClose');
    if (shareClose) shareClose.setAttribute('aria-label', dict.close);
    for (const node of document.querySelectorAll('[data-text]')) {
      const key = node.dataset.text;
      if (dict[key]) node.textContent = dict[key];
    }
    const fb = el('feedback');
    if (fb) {
      const ver = typeof RELEASE === 'string' ? RELEASE : '';
      const params = new URLSearchParams({ app: 'ray-mirror', v: ver, lang: code });
      fb.setAttribute('href', 'https://peterkuo.github.io/webApps/feedback/?' + params.toString());
    }
    renderVersionText();
    if (puzzle) renderDynamic();
  }

  // Event bindings
  language.onchange = () => {
    langChoice = matchLanguage(language.value);
    if (langChoice) safeStorageSet(LANG_KEY, langChoice);
    else safeStorageRemove(LANG_KEY);
    if (location.protocol !== 'file:') {
      const url = new URL(location.href);
      url.searchParams.delete('lang');
      history.replaceState(null, '', url);
    }
    translate();
  };
  window.addEventListener('languagechange', () => {
    if (!langChoice) translate();
  });

  el('help').onclick = () => dialog.showModal();
  el('modeDaily').onclick = () => switchMode('daily');
  el('modeEndless').onclick = () => switchMode('endless');
  el('daily0').onclick = () => selectDaily(0);
  el('daily1').onclick = () => selectDaily(1);
  el('daily2').onclick = () => selectDaily(2);
  el('undoBtn').onclick = undoMove;
  el('hintBtn').onclick = showHint;
  el('resetBtn').onclick = resetPuzzle;
  el('shareBtn').onclick = sharePuzzle;
  el('nextBtn').onclick = goNext;
  el('exitSharedBtn').onclick = exitSharedSession;
  el('shareClose').onclick = () => { el('shareBox').hidden = true; };
  el('errorReload').onclick = () => {
    errorBanner.hidden = true;
    appState = loadState();
    translate();
    loadCurrentPuzzle();
  };
  el('errorReset').onclick = () => {
    safeStorageRemove(STATE_KEY);
    appState = defaultState();
    errorBanner.hidden = true;
    loadCurrentPuzzle();
  };

  function focusAdjacentMirror(currentBtn, key) {
    const r0 = Number(currentBtn.dataset.r);
    const c0 = Number(currentBtn.dataset.c);
    const dr = key === 'ArrowUp' ? -1 : key === 'ArrowDown' ? 1 : 0;
    const dc = key === 'ArrowLeft' ? -1 : key === 'ArrowRight' ? 1 : 0;
    let best = null;
    let bestScore = Infinity;
    for (const btn of mirrorButtons.values()) {
      if (btn === currentBtn) continue;
      const r = Number(btn.dataset.r);
      const c = Number(btn.dataset.c);
      const dy = r - r0;
      const dx = c - c0;
      const primary = dr !== 0 ? dy * dr : dx * dc;
      if (primary <= 0) continue;
      const cross = dr !== 0 ? Math.abs(dx) : Math.abs(dy);
      const score = primary * 10 + cross * 25;
      if (score < bestScore) {
        bestScore = score;
        best = btn;
      }
    }
    if (best) best.focus();
  }

  document.addEventListener('keydown', event => {
    if (dialog.open || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target && (event.target.tagName === 'INPUT' || event.target.tagName === 'SELECT')) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key) &&
        event.target && event.target.classList && event.target.classList.contains('cell-mirror')) {
      event.preventDefault();
      focusAdjacentMirror(event.target, event.key);
      return;
    }
    const k = event.key.toLowerCase();
    if (k === 'z') {
      event.preventDefault();
      undoMove();
    } else if (k === 'h') {
      event.preventDefault();
      showHint();
    } else if (k === 'r') {
      event.preventDefault();
      resetPuzzle();
    } else if (event.key === '?') {
      event.preventDefault();
      dialog.showModal();
    } else if (event.key === 'Escape' && !el('shareBox').hidden) {
      el('shareBox').hidden = true;
    }
  });

  // Initialize!
  translate();
  loadCurrentPuzzle();
})();

;(() => {
  const b = typeof document !== 'undefined' && document.getElementById('helpShareApp');
  if (!b || b.dataset.boundShareApp) return;
  b.dataset.boundShareApp = '1';
  b.addEventListener('click', async () => {
    const u = (location.protocol === 'http:' || location.protocol === 'https:') ? (location.origin + location.pathname) : location.href;
    const title = document.title || '';
    try {
      if (navigator.share) { await navigator.share({ title, url: u }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(u); } catch { window.prompt('URL', u); }
  });
})();
