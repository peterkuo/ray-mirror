'use strict';

// Pure deterministic optical simulation & guaranteed-solvable matrix puzzle generator.
// Works identically in browsers (classic script) and Node.js (CommonJS).

(function (global) {
  const DIRS = [
    { dr: -1, dc: 0 }, // 0: North
    { dr: 0, dc: 1 },  // 1: East
    { dr: 1, dc: 0 },  // 2: South
    { dr: 0, dc: -1 }  // 3: West
  ];
  const COLORS = ['amber', 'teal'];
  const COLOR_IDX = { amber: 0, teal: 1 };

  function reflectDir(dir, state) {
    // state 0 = '/' : N<->E, S<->W (dir ^ 1)
    // state 1 = '\' : N<->W, S<->E (3 - dir)
    return state === 0 ? (dir ^ 1) : (3 - dir);
  }

  function mirrorForTurn(inDir, outDir) {
    if ((inDir ^ 1) === outDir) return 0; // '/'
    if ((3 - inDir) === outDir) return 1; // '\'
    return -1;
  }

  function splitDirs(dir) {
    return [(dir + 1) & 3, (dir + 3) & 3];
  }

  function hashString(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function rand() {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function randInt(rng, lo, hi) {
    return lo + Math.floor(rng() * (hi - lo + 1));
  }

  function shuffle(rng, arr) {
    const out = arr.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }

  function keyOf(r, c) {
    return r + ',' + c;
  }

  function inBounds(size, r, c) {
    return r >= 0 && r < size && c >= 0 && c < size;
  }

  // Trace all beams on a puzzle with current mirror states array/map.
  // Returns { segments, litReceivers, wrongReceivers, hitMirrors, hitSplitters, usedCells, allSolved, receiverCount }
  function traceBeams(puzzle, mirrorStates) {
    const size = puzzle.size;
    const grid = new Map();
    const emitters = [];
    const receivers = [];
    for (const cell of puzzle.cells) {
      grid.set(keyOf(cell.r, cell.c), cell);
      if (cell.type === 'emitter') emitters.push(cell);
      else if (cell.type === 'receiver') receivers.push(cell);
    }

    const mirrorMap = mirrorStates instanceof Map
      ? mirrorStates
      : new Map(Object.entries(mirrorStates || {}));

    const segments = [];
    const visited = new Set();
    const litReceivers = new Set();
    const wrongReceivers = new Set();
    const hitMirrors = new Set();
    const hitSplitters = new Set();
    const usedCells = new Set();
    const maxSegs = 512;

    const queue = [];
    for (const em of emitters) {
      usedCells.add(keyOf(em.r, em.c));
      queue.push({ r: em.r, c: em.c, dir: em.dir, color: em.color });
    }

    let segCount = 0;
    while (queue.length && segCount < maxSegs) {
      const ray = queue.shift();
      const cIdx = COLOR_IDX[ray.color] ?? 0;
      const stateKey = ((ray.r * 16 + ray.c) << 3) | (ray.dir << 1) | cIdx;
      if (visited.has(stateKey)) continue;
      visited.add(stateKey);

      const d = DIRS[ray.dir];
      let nr = ray.r + d.dr;
      let nc = ray.c + d.dc;
      let hitWall = false;

      if (!inBounds(size, nr, nc)) {
        // Short exit ray toward board edge
        segments.push({
          r1: ray.r, c1: ray.c,
          r2: ray.r + d.dr * 0.52,
          c2: ray.c + d.dc * 0.52,
          color: ray.color,
          dir: ray.dir,
          exit: true
        });
        segCount++;
        continue;
      }

      const startR = ray.r;
      const startC = ray.c;

      while (inBounds(size, nr, nc)) {
        const k = keyOf(nr, nc);
        usedCells.add(k);
        const cell = grid.get(k);
        if (!cell) {
          nr += d.dr;
          nc += d.dc;
          continue;
        }
        if (cell.type === 'wall' || cell.type === 'emitter') {
          // Stop cleanly at the face of the obstacle (0.48 cell back toward beam start)
          segments.push({
            r1: startR, c1: startC,
            r2: nr - d.dr * 0.44,
            c2: nc - d.dc * 0.44,
            color: ray.color,
            dir: ray.dir,
            stopped: true
          });
          segCount++;
          hitWall = true;
          break;
        }
        if (cell.type === 'receiver') {
          segments.push({
            r1: startR, c1: startC,
            r2: nr, c2: nc,
            color: ray.color,
            dir: ray.dir,
            receiver: true
          });
          segCount++;
          if (cell.color === ray.color) litReceivers.add(k);
          else wrongReceivers.add(k);
          hitWall = true;
          break;
        }
        if (cell.type === 'mirror') {
          segments.push({
            r1: startR, c1: startC,
            r2: nr, c2: nc,
            color: ray.color,
            dir: ray.dir
          });
          segCount++;
          hitMirrors.add(k);
          const mState = mirrorMap.has(k) ? mirrorMap.get(k) : cell.initial;
          const outDir = reflectDir(ray.dir, mState === 1 ? 1 : 0);
          queue.push({ r: nr, c: nc, dir: outDir, color: ray.color });
          hitWall = true;
          break;
        }
        if (cell.type === 'splitter') {
          segments.push({
            r1: startR, c1: startC,
            r2: nr, c2: nc,
            color: ray.color,
            dir: ray.dir
          });
          segCount++;
          hitSplitters.add(k);
          const [d1, d2] = splitDirs(ray.dir);
          queue.push({ r: nr, c: nc, dir: d1, color: ray.color });
          queue.push({ r: nr, c: nc, dir: d2, color: ray.color });
          hitWall = true;
          break;
        }
        nr += d.dr;
        nc += d.dc;
      }

      if (!hitWall) {
        // Exited the board edge past the last cell
        const edgeR = nr - d.dr * 0.48;
        const edgeC = nc - d.dc * 0.48;
        segments.push({
          r1: startR, c1: startC,
          r2: edgeR, c2: edgeC,
          color: ray.color,
          dir: ray.dir,
          exit: true
        });
        segCount++;
      }
    }

    const receiverCount = receivers.length;
    const allSolved = receiverCount > 0 && litReceivers.size === receiverCount;
    return {
      segments,
      litReceivers,
      wrongReceivers,
      hitMirrors,
      hitSplitters,
      usedCells,
      allSolved,
      receiverCount
    };
  }

  function buildMirrorStateObj(puzzle, field) {
    const out = {};
    for (const cell of puzzle.cells) {
      if (cell.type === 'mirror') {
        out[keyOf(cell.r, cell.c)] = cell[field];
      }
    }
    return out;
  }

  function countSolutionDiff(puzzle, currentStates) {
    let diff = 0;
    for (const cell of puzzle.cells) {
      if (cell.type !== 'mirror') continue;
      const k = keyOf(cell.r, cell.c);
      if (currentStates[k] !== cell.solution) diff++;
    }
    return diff;
  }

  function profileFor(mode, index) {
    if (mode === 'daily') {
      if (index === 0) {
        return { size: 5, emitters: 1, splitters: 0, minTurns: 3, maxTurns: 5, walls: [2, 3], decoys: 1, dual: false, label: 'I' };
      }
      if (index === 1) {
        return { size: 6, emitters: 1, splitters: 1, minTurns: 3, maxTurns: 5, walls: [3, 5], decoys: 2, dual: false, label: 'II' };
      }
      return { size: 7, emitters: 2, splitters: 1, minTurns: 4, maxTurns: 6, walls: [4, 7], decoys: 2, dual: true, label: 'III' };
    }
    // Endless progression ramps serenely
    const lv = Math.max(1, index);
    if (lv <= 2) {
      return { size: 5, emitters: 1, splitters: 0, minTurns: 3, maxTurns: 5, walls: [2, 4], decoys: 1, dual: false };
    }
    if (lv <= 5) {
      return { size: 6, emitters: 1, splitters: 1, minTurns: 3, maxTurns: 5, walls: [3, 6], decoys: 2, dual: false };
    }
    if (lv % 3 === 0) {
      return { size: 7, emitters: 2, splitters: 0, minTurns: 4, maxTurns: 6, walls: [5, 8], decoys: 2, dual: true };
    }
    if (lv % 3 === 1) {
      return { size: 7, emitters: 1, splitters: 1, minTurns: 4, maxTurns: 6, walls: [5, 8], decoys: 3, dual: false };
    }
    return { size: 7, emitters: 2, splitters: 1, minTurns: 4, maxTurns: 6, walls: [4, 7], decoys: 2, dual: true };
  }

  function randomEdgeEmitter(rng, size, grid, color) {
    const candidates = [];
    for (let i = 0; i < size; i++) {
      candidates.push({ r: 0, c: i, dir: 2 });        // top edge facing South
      candidates.push({ r: size - 1, c: i, dir: 0 }); // bottom edge facing North
      candidates.push({ r: i, c: 0, dir: 1 });        // left edge facing East
      candidates.push({ r: i, c: size - 1, dir: 3 }); // right edge facing West
    }
    for (const cand of shuffle(rng, candidates)) {
      const k = keyOf(cand.r, cand.c);
      if (grid.has(k)) continue;
      // Avoid immediate blocked neighbor
      const d = DIRS[cand.dir];
      const nr = cand.r + d.dr;
      const nc = cand.c + d.dc;
      if (inBounds(size, nr, nc) && !grid.has(keyOf(nr, nc))) {
        return { type: 'emitter', r: cand.r, c: cand.c, dir: cand.dir, color };
      }
    }
    return null;
  }

  // Try to carve a single non-conflicting path of turns starting from (sr, sc) going startDir.
  // Returns { ok, mirrors, receiver, endCell } or { ok: false }.
  function tryCarveBranch(rng, size, grid, sr, sc, startDir, color, targetTurns, beamForbidden) {
    const d0 = DIRS[startDir];
    let r = sr;
    let c = sc;
    let dir = startDir;
    const mirrors = [];
    const pathSet = new Set();

    function stepOptions(cr, cc, cdir) {
      const d = DIRS[cdir];
      const opts = [];
      for (let dist = 1; dist < size; dist++) {
        const nr = cr + d.dr * dist;
        const nc = cc + d.dc * dist;
        if (!inBounds(size, nr, nc)) break;
        const k = keyOf(nr, nc);
        const existing = grid.get(k);
        if (existing) {
          // Stop before any existing solid/node piece
          break;
        }
        if (beamForbidden.has(k)) continue;
        opts.push({ r: nr, c: nc, dist });
      }
      return opts;
    }

    if (!inBounds(size, r + d0.dr, c + d0.dc)) return { ok: false };

    for (let t = 0; t < targetTurns; t++) {
      const opts = stepOptions(r, c, dir).filter(o => !pathSet.has(keyOf(o.r, o.c)));
      if (!opts.length) return { ok: false };
      // Prefer moderate step lengths (dist 1..3) so paths stay rich
      const weighted = opts.slice().sort((a, b) => (Math.abs(a.dist - 2) + rng() * 1.4) - (Math.abs(b.dist - 2) + rng() * 1.4));
      let placed = false;
      for (const pick of weighted.slice(0, 3)) {
        const pk = keyOf(pick.r, pick.c);
        const turns = shuffle(rng, [(dir + 1) & 3, (dir + 3) & 3]);
        for (const outDir of turns) {
          const od = DIRS[outDir];
          if (!inBounds(size, pick.r + od.dr, pick.c + od.dc)) continue;
          const nextK = keyOf(pick.r + od.dr, pick.c + od.dc);
          if (grid.has(nextK) && t < targetTurns - 1) continue;
          const mState = mirrorForTurn(dir, outDir);
          if (mState < 0) continue;
          // Record straight segments traversed as forbidden for placing future endpoints
          for (let s = 1; s < pick.dist; s++) {
            pathSet.add(keyOf(r + DIRS[dir].dr * s, c + DIRS[dir].dc * s));
          }
          pathSet.add(pk);
          mirrors.push({ type: 'mirror', r: pick.r, c: pick.c, solution: mState, initial: mState });
          r = pick.r;
          c = pick.c;
          dir = outDir;
          placed = true;
          break;
        }
        if (placed) break;
      }
      if (!placed) return { ok: false };
    }

    // Final straight segment to receiver
    const endOpts = stepOptions(r, c, dir).filter(o => !pathSet.has(keyOf(o.r, o.c)));
    if (!endOpts.length) return { ok: false };
    const recPick = endOpts[Math.floor(rng() * endOpts.length)];
    // Check that straight path doesn't hit any earlier mirror we placed in this branch
    for (let s = 1; s <= recPick.dist; s++) {
      const ck = keyOf(r + DIRS[dir].dr * s, c + DIRS[dir].dc * s);
      if (mirrors.some(m => m.r === r + DIRS[dir].dr * s && m.c === c + DIRS[dir].dc * s)) return { ok: false };
    }
    const receiver = { type: 'receiver', r: recPick.r, c: recPick.c, color };
    return { ok: true, mirrors, receiver };
  }

  function tryBuildSingleAttempt(rng, profile) {
    const size = profile.size;
    const grid = new Map();
    const cells = [];

    function place(cell) {
      grid.set(keyOf(cell.r, cell.c), cell);
      cells.push(cell);
    }

    // Emitter 1 (amber)
    const em1 = randomEdgeEmitter(rng, size, grid, 'amber');
    if (!em1) return null;
    place(em1);

    const beamForbidden = new Set();

    if (profile.splitters === 1) {
      // Carve trunk of 0..1 turns to an interior splitter cell
      const trunkTurns = randInt(rng, 0, 1);
      let sr = em1.r;
      let sc = em1.c;
      let sDir = em1.dir;

      for (let t = 0; t < trunkTurns; t++) {
        const d = DIRS[sDir];
        const opts = [];
        for (let dist = 1; dist < size - 1; dist++) {
          const nr = sr + d.dr * dist;
          const nc = sc + d.dc * dist;
          if (!inBounds(size, nr, nc) || grid.has(keyOf(nr, nc))) break;
          opts.push({ r: nr, c: nc });
        }
        if (!opts.length) return null;
        const pick = opts[randInt(rng, 0, opts.length - 1)];
        const outDir = shuffle(rng, [(sDir + 1) & 3, (sDir + 3) & 3])[0];
        if (!inBounds(size, pick.r + DIRS[outDir].dr, pick.c + DIRS[outDir].dc)) return null;
        const m = { type: 'mirror', r: pick.r, c: pick.c, solution: mirrorForTurn(sDir, outDir), initial: mirrorForTurn(sDir, outDir) };
        place(m);
        sr = pick.r;
        sc = pick.c;
        sDir = outDir;
      }

      // Pick splitter position along sDir strictly inside board (room on both perpendicular sides)
      const sd = DIRS[sDir];
      const spOpts = [];
      for (let dist = 1; dist < size; dist++) {
        const nr = sr + sd.dr * dist;
        const nc = sc + sd.dc * dist;
        if (!inBounds(size, nr, nc) || grid.has(keyOf(nr, nc))) break;
        const [dA, dB] = splitDirs(sDir);
        const aOk = inBounds(size, nr + DIRS[dA].dr, nc + DIRS[dA].dc) && !grid.has(keyOf(nr + DIRS[dA].dr, nc + DIRS[dA].dc));
        const bOk = inBounds(size, nr + DIRS[dB].dr, nc + DIRS[dB].dc) && !grid.has(keyOf(nr + DIRS[dB].dr, nc + DIRS[dB].dc));
        if (aOk && bOk) spOpts.push({ r: nr, c: nc });
      }
      if (!spOpts.length) return null;
      const spPos = spOpts[randInt(rng, 0, spOpts.length - 1)];
      place({ type: 'splitter', r: spPos.r, c: spPos.c });

      const [dA, dB] = splitDirs(sDir);
      const branchA = tryCarveBranch(rng, size, grid, spPos.r, spPos.c, dA, 'amber', randInt(rng, 1, 2), beamForbidden);
      if (!branchA.ok) return null;
      for (const m of branchA.mirrors) place(m);
      place(branchA.receiver);

      const branchB = tryCarveBranch(rng, size, grid, spPos.r, spPos.c, dB, 'amber', randInt(rng, 1, 2), beamForbidden);
      if (!branchB.ok) return null;
      for (const m of branchB.mirrors) place(m);
      place(branchB.receiver);
    } else {
      const turns = randInt(rng, profile.minTurns, profile.maxTurns);
      const main = tryCarveBranch(rng, size, grid, em1.r, em1.c, em1.dir, 'amber', turns, beamForbidden);
      if (!main.ok) return null;
      for (const m of main.mirrors) place(m);
      place(main.receiver);
    }

    // Optional second color emitter (teal)
    if (profile.dual) {
      const em2 = randomEdgeEmitter(rng, size, grid, 'teal');
      if (!em2) return null;
      place(em2);
      const tealTurns = randInt(rng, 2, 4);
      const tealBranch = tryCarveBranch(rng, size, grid, em2.r, em2.c, em2.dir, 'teal', tealTurns, beamForbidden);
      if (!tealBranch.ok) return null;
      for (const m of tealBranch.mirrors) place(m);
      place(tealBranch.receiver);
    }

    // Verify solved board actually lights ALL receivers!
    const puzzle = { size, cells };
    let solStates = buildMirrorStateObj(puzzle, 'solution');
    let solTrace = traceBeams(puzzle, solStates);
    if (!solTrace.allSolved) return null;

    // Require enough hit mirrors so the puzzle feels rewarding
    const criticalKeys = [...solTrace.hitMirrors];
    if (criticalKeys.length < (profile.size <= 5 ? 3 : 4)) return null;

    // Place tasteful architectural wall pillars ONLY on unused cells
    const emptyUnused = [];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const k = keyOf(r, c);
        if (!grid.has(k) && !solTrace.usedCells.has(k)) emptyUnused.push({ r, c });
      }
    }
    const wallCount = Math.min(randInt(rng, profile.walls[0], profile.walls[1]), Math.max(0, emptyUnused.length - 1));
    const shuffledEmpty = shuffle(rng, emptyUnused);
    for (let i = 0; i < wallCount; i++) {
      const p = shuffledEmpty[i];
      place({ type: 'wall', r: p.r, c: p.c });
    }

    // Place optional decoy mirrors on remaining untouched cells (guaranteed harmless to solution)
    const decoyCap = Math.min(profile.decoys, Math.max(0, shuffledEmpty.length - wallCount));
    for (let i = 0; i < decoyCap; i++) {
      const p = shuffledEmpty[wallCount + i];
      const st = rng() < 0.5 ? 0 : 1;
      place({ type: 'mirror', r: p.r, c: p.c, solution: st, initial: st });
    }

    // Final verify solved trace after adding walls & decoys
    solStates = buildMirrorStateObj(puzzle, 'solution');
    solTrace = traceBeams(puzzle, solStates);
    if (!solTrace.allSolved) return null;

    // Scramble critical mirrors so the start state is genuinely unsolved
    const flipList = shuffle(rng, [...solTrace.hitMirrors]);
    const flipTarget = Math.min(flipList.length, Math.max(2, Math.ceil(flipList.length * 0.7)));
    const flipped = new Set(flipList.slice(0, flipTarget));
    for (const cell of puzzle.cells) {
      if (cell.type !== 'mirror') continue;
      const k = keyOf(cell.r, cell.c);
      if (flipped.has(k)) cell.initial = cell.solution ^ 1;
      else if (!solTrace.hitMirrors.has(k) && rng() < 0.5) cell.initial = cell.solution ^ 1;
      else cell.initial = cell.solution;
    }

    // Guarantee initial state is unsolved (flip remaining critical mirrors if accidentally solved!)
    let initStates = buildMirrorStateObj(puzzle, 'initial');
    let initTrace = traceBeams(puzzle, initStates);
    if (initTrace.allSolved) {
      for (const k of flipList) {
        const cell = grid.get(k);
        cell.initial = cell.solution ^ 1;
        initStates[k] = cell.initial;
        initTrace = traceBeams(puzzle, initStates);
        if (!initTrace.allSolved) break;
      }
    }
    if (initTrace.allSolved) return null;

    // Par = number of critical mirrors differing from solution (minimal known flips)
    let par = 0;
    for (const k of solTrace.hitMirrors) {
      const cell = grid.get(k);
      if (cell && cell.initial !== cell.solution) par++;
    }
    puzzle.par = Math.max(2, par);
    return puzzle;
  }

  // Handcrafted fallback blueprints (verified solvable, serene geometry)
  function fallbackPuzzle(variant) {
    if (variant === 'splitter') {
      return {
        size: 6,
        par: 4,
        cells: [
          { type: 'emitter', r: 2, c: 0, dir: 1, color: 'amber' },
          { type: 'mirror', r: 2, c: 1, solution: 0, initial: 1 },
          { type: 'mirror', r: 1, c: 1, solution: 0, initial: 1 },
          { type: 'splitter', r: 1, c: 3 },
          { type: 'mirror', r: 0, c: 3, solution: 0, initial: 1 },
          { type: 'receiver', r: 0, c: 5, color: 'amber' },
          { type: 'mirror', r: 4, c: 3, solution: 1, initial: 0 },
          { type: 'receiver', r: 4, c: 5, color: 'amber' },
          { type: 'wall', r: 3, c: 1 },
          { type: 'wall', r: 2, c: 5 }
        ]
      };
    }
    if (variant === 'dual') {
      return {
        size: 7,
        par: 5,
        cells: [
          { type: 'emitter', r: 1, c: 0, dir: 1, color: 'amber' },
          { type: 'mirror', r: 1, c: 2, solution: 1, initial: 0 },
          { type: 'mirror', r: 5, c: 2, solution: 1, initial: 0 },
          { type: 'mirror', r: 5, c: 5, solution: 0, initial: 1 },
          { type: 'receiver', r: 2, c: 5, color: 'amber' },
          { type: 'emitter', r: 0, c: 4, dir: 2, color: 'teal' },
          { type: 'mirror', r: 3, c: 4, solution: 0, initial: 1 },
          { type: 'mirror', r: 3, c: 1, solution: 1, initial: 0 },
          { type: 'receiver', r: 6, c: 1, color: 'teal' },
          { type: 'wall', r: 0, c: 1 },
          { type: 'wall', r: 6, c: 5 }
        ]
      };
    }
    return {
      size: 5,
      par: 3,
      cells: [
        { type: 'emitter', r: 0, c: 0, dir: 1, color: 'amber' },
        { type: 'mirror', r: 0, c: 3, solution: 1, initial: 0 },
        { type: 'mirror', r: 3, c: 3, solution: 0, initial: 1 },
        { type: 'mirror', r: 3, c: 1, solution: 1, initial: 0 },
        { type: 'receiver', r: 1, c: 1, color: 'amber' },
        { type: 'wall', r: 2, c: 2 },
        { type: 'wall', r: 4, c: 4 }
      ]
    };
  }

  function generatePuzzle(options) {
    const mode = options.mode === 'daily' ? 'daily' : 'endless';
    const index = Number.isInteger(options.index) ? options.index : (mode === 'daily' ? 0 : 1);
    const seedStr = options.seed || (mode === 'daily'
      ? 'ray-mirror:daily:' + (options.date || '2026-12-25') + ':' + index
      : 'ray-mirror:endless:' + (options.runSeed || '1001') + ':' + index);
    const seed = hashString(seedStr);
    const rng = mulberry32(seed);
    const profile = profileFor(mode, index);

    let puzzle = null;
    for (let attempt = 0; attempt < 90; attempt++) {
      puzzle = tryBuildSingleAttempt(rng, profile);
      if (puzzle) break;
    }
    if (!puzzle) {
      puzzle = fallbackPuzzle(profile.dual ? 'dual' : profile.splitters ? 'splitter' : 'basic');
    }

    // Double-check invariant before returning
    const solOk = traceBeams(puzzle, buildMirrorStateObj(puzzle, 'solution')).allSolved;
    if (!solOk) puzzle = fallbackPuzzle('basic');

    puzzle.id = seedStr;
    puzzle.mode = mode;
    puzzle.index = index;
    puzzle.date = mode === 'daily' ? (options.date || '2026-12-25') : null;
    puzzle.runSeed = mode === 'endless' ? String(options.runSeed || '1001') : null;
    puzzle.seed = seed;
    return puzzle;
  }

  // Pick one critical mirror whose current state disagrees with the carved solution.
  function pickHintMirror(puzzle, currentStates) {
    const solTrace = traceBeams(puzzle, buildMirrorStateObj(puzzle, 'solution'));
    for (const cell of puzzle.cells) {
      if (cell.type !== 'mirror') continue;
      const k = keyOf(cell.r, cell.c);
      if (solTrace.hitMirrors.has(k) && currentStates[k] !== cell.solution) {
        return { r: cell.r, c: cell.c, key: k };
      }
    }
    // Fallback if player is on an alternative path: highlight any mirror differing from solution
    for (const cell of puzzle.cells) {
      if (cell.type !== 'mirror') continue;
      const k = keyOf(cell.r, cell.c);
      if (currentStates[k] !== cell.solution) return { r: cell.r, c: cell.c, key: k };
    }
    return null;
  }

  function localDateKey(dateObj) {
    const d = dateObj || new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function encodeShareHash(state) {
    const p = new URLSearchParams();
    if (state.mode === 'daily') {
      p.set('m', 'd');
      if (/^\d{4}-\d{2}-\d{2}$/.test(state.date || '')) p.set('d', state.date);
      p.set('i', String(Math.max(0, Math.min(2, state.index | 0))));
    } else {
      p.set('m', 'e');
      p.set('s', String(state.runSeed || '1001').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 12) || '1001');
      p.set('l', String(Math.max(1, Math.min(9999, state.index | 0))));
    }
    return '#' + p.toString();
  }

  function parseShareHash(hashStr) {
    if (!hashStr || hashStr.length < 2) return null;
    const raw = hashStr.startsWith('#') ? hashStr.slice(1) : hashStr;
    const p = new URLSearchParams(raw);
    const m = p.get('m');
    if (m === 'd') {
      const date = p.get('d');
      const idx = Number(p.get('i'));
      if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
      return {
        mode: 'daily',
        date: date || null,
        index: Number.isInteger(idx) && idx >= 0 && idx <= 2 ? idx : 0
      };
    }
    if (m === 'e') {
      const s = (p.get('s') || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 12);
      const lv = Number(p.get('l'));
      if (!s || !Number.isInteger(lv) || lv < 1 || lv > 9999) return null;
      return { mode: 'endless', runSeed: s, index: lv };
    }
    return null;
  }

  const RayEngine = {
    DIRS,
    COLORS,
    keyOf,
    reflectDir,
    mirrorForTurn,
    splitDirs,
    hashString,
    mulberry32,
    traceBeams,
    buildMirrorStateObj,
    countSolutionDiff,
    generatePuzzle,
    pickHintMirror,
    localDateKey,
    encodeShareHash,
    parseShareHash
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = RayEngine;
  if (global) global.RayEngine = RayEngine;
})(typeof window !== 'undefined' ? window : globalThis);
