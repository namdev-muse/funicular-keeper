// The Funicular Keeper v0.5.0 — bot gates + solver
// certification. Exact A* par per journey, replayed through
// the real sim; random / no-input / one-strategy bots must
// lose every journey. Binding-system variants must stay
// solvable (M4 will design levels where each is load-bearing).
import {
  LEVELS, createState, applyAction, legalActions, solve, replay,
} from '../physics.js';

let passed = 0, failed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log('  PASS ' + name); }
  else { failed++; console.error('  FAIL ' + name + (extra !== undefined ? ' — ' + extra : '')); }
}

for (const level of LEVELS) {
  const { par, path } = solve(level);
  check(`journey ${level.n} solver par = declared ${level.par}`,
    par === level.par, `solver ${par}`);
  check(`journey ${level.n} par line replays to a win`,
    replay(level, path).ok);
  check(`journey ${level.n} daylight limit above par, not trivial`,
    level.limit > level.par && level.limit <= level.par + 8,
    `par ${level.par} limit ${level.limit}`);
}

// ---- ablation: each system load-bearing on its teaching
// journey; combined X/XII; XI is the rest beat (par unmoved).
// The sealed-optimal line, replayed under shipped rules, must
// fail — ignoring the system is not a winning strategy.
for (const [n, sys, sealedPar] of [[7, 'wind', 19], [8, 'ice', 21], [9, 'brake', 22]]) {
  const level = LEVELS[n - 1];
  const sealed = structuredClone(level);
  sealed.rules = { wind: false, ice: false, brake: false }; sealed.limit = 99;
  const sp = solve(sealed);
  check(`journey ${n} sealed par ${sealedPar}, ${sys} binding par ${level.par} (+${level.par - sealedPar})`,
    sp.par === sealedPar && level.par > sealedPar);
  check(`journey ${n} sealed-optimal line fails under ${sys}`,
    !replay(level, sp.path).ok);
}
for (const [n, sealedPar] of [[10, 24], [12, 26]]) {
  const level = LEVELS[n - 1];
  const sealed = structuredClone(level);
  sealed.rules = { wind: false, ice: false, brake: false }; sealed.limit = 99;
  const sp = solve(sealed);
  check(`journey ${n} all-systems par ${level.par} > sealed ${sealedPar} (+${level.par - sealedPar})`,
    sp.par === sealedPar && level.par > sealedPar);
  check(`journey ${n} sealed-optimal line fails under all three`,
    !replay(level, sp.path).ok);
}
{
  const level = LEVELS[10];
  const sealed = structuredClone(level);
  sealed.rules = { wind: false, ice: false, brake: false }; sealed.limit = 99;
  check('journey XI rest beat: par unmoved under all three',
    solve(sealed).par === level.par);
}

// binding variants of journey III stay solvable
for (const sys of ['wind', 'ice', 'brake']) {
  const v = structuredClone(LEVELS[2]); v.rules[sys] = true; v.limit = 60;
  const { par, path } = solve(v);
  check(`journey III + ${sys} solvable (par ${par})`,
    Number.isFinite(par) && replay(v, path).ok);
}
{
  const v = structuredClone(LEVELS[2]);
  v.rules = { wind: true, ice: true, brake: true }; v.limit = 60;
  const { par, path } = solve(v);
  check(`journey III + all systems solvable (par ${par})`,
    Number.isFinite(par) && replay(v, path).ok);
}

// ---- bots that must lose ----
function runBot(level, choose, maxTurns = 200) {
  let s = createState(level);
  for (let t = 0; t < maxTurns && s.status === 'playing'; t++) {
    const a = choose(level, s, t);
    if (!a) break;
    const r = applyAction(level, s, a);
    if (r.ok) s = r.state;
    else { // a bot stuck on a denial wastes its daylight waiting
      const w = applyAction(level, s, { type: 'wait' });
      if (w.ok) s = w.state; else break;
    }
  }
  return s;
}
// seeded RNG for reproducibility
function rng(seed) {
  let x = seed;
  return () => { x = (x * 16807) % 2147483647; return x / 2147483647; };
}
for (const level of LEVELS) {
  let wins = 0;
  for (let trial = 0; trial < 300; trial++) {
    const rand = rng(1000 + trial * 17 + level.n);
    const s = runBot(level, (lv, st) => {
      const acts = legalActions(lv, st);
      return acts[Math.floor(rand() * acts.length)];
    });
    if (s.status === 'won') wins++;
  }
  // Journey I is the teaching haul (generous daylight): a lucky
  // random line may blunder home rarely; II+ must be shut out.
  check(`journey ${level.n} random bot ${level.n === 1 ? 'wins ≤2/300' : 'wins 0/300'}`,
    level.n === 1 ? wins <= 2 : wins === 0, `${wins} wins`);

  const idle = runBot(level, () => ({ type: 'wait' }));
  check(`journey ${level.n} no-input bot loses`, idle.status === 'lost');

  const spam = runBot(level, (lv, st, t) =>
    ({ type: 'dispatch', dir: t % 2 ? 'down' : 'up' }));
  check(`journey ${level.n} dispatch-spam bot loses`, spam.status !== 'won');

  // greedy: load everything reachable, unload everything aboard,
  // haul up whenever possible — never thinks about balance
  const greedy = runBot(level, (lv, st) => {
    for (const it of st.items)
      if (it.loc === 'A' || it.loc === 'B') return { type: 'unload', id: it.id };
    for (const it of st.items)
      if (it.loc === 'wait') return { type: 'load', id: it.id };
    return { type: 'dispatch', dir: 'up' };
  });
  check(`journey ${level.n} load-all greedy bot loses`, greedy.status !== 'won',
    greedy.status);

  // one-strategy: only ever haul up, loading what's at hand
  const upOnly = runBot(level, (lv, st) => {
    for (const it of st.items) {
      const def = lv.items.find((i) => i.id === it.id);
      if ((it.loc === 'A' || it.loc === 'B')) {
        const pos = it.loc === 'A' ? st.p : lv.stations.length - 1 - st.p;
        if (pos === def.to) return { type: 'unload', id: it.id };
      }
    }
    for (const it of st.items)
      if (it.loc === 'wait') return { type: 'load', id: it.id };
    return { type: 'dispatch', dir: 'up' };
  });
  // Hauling only up is exactly what Journey I teaches; from II
  // on, one-strategy play must fail.
  if (level.n > 1) check(`journey ${level.n} haul-up-only bot loses`,
    upOnly.status !== 'won', upOnly.status);
}

console.log(`bot: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
