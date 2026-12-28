// The Funicular Keeper v0.5.0 — smoke tests: pure sim rules,
// named free denials, sealed depth systems binding correctly.
import {
  VERSION, LEVELS, createState, applyAction, cabinPos,
  cabinWeights, effectiveWeights, gustDue, isIced, rankFor,
} from '../physics.js';

let passed = 0, failed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log('  PASS ' + name); }
  else { failed++; console.error('  FAIL ' + name + (extra !== undefined ? ' — ' + extra : '')); }
}
const L1 = LEVELS[0], L2 = LEVELS[1], L3 = LEVELS[2];
check('VERSION 0.5.0', VERSION === '0.5.0');
check('12 journeys at M4', LEVELS.length === 12);
check('I-VI sealed, VII wind, VIII ice, IX brake, X-XII all (M4)',
  LEVELS.slice(0, 6).every((l) => !l.rules.wind && !l.rules.ice && !l.rules.brake) &&
  LEVELS[6].rules.wind && !LEVELS[6].rules.ice && !LEVELS[6].rules.brake &&
  LEVELS[7].rules.ice && !LEVELS[7].rules.wind && !LEVELS[7].rules.brake &&
  LEVELS[8].rules.brake && !LEVELS[8].rules.wind && !LEVELS[8].rules.ice &&
  LEVELS.slice(9).every((l) => l.rules.wind && l.rules.ice && l.rules.brake));

// start state
let s = createState(L1);
check('cabins start at termini', cabinPos(L1, s).A === 0 && cabinPos(L1, s).B === 2);
check('empty cabins weigh 0', cabinWeights(L1, s).A === 0 && cabinWeights(L1, s).B === 0);

// load + balance denial is named and free
let r = applyAction(L1, s, { type: 'load', id: 'ada' });
check('Ada boards red at Valley', r.ok && r.state.items[0].loc === 'A');
s = r.state;
r = applyAction(L1, s, { type: 'dispatch', dir: 'up' });
check('unbalanced haul refused (2 vs 0, limit 1)', !r.ok && /cable strains/.test(r.message));
check('denial is free (no turn spent)', r.state.turn === s.turn && r.state === s);
r = applyAction(L1, s, { type: 'load', id: 'ada' });
check('double-load refused by name', !r.ok && /already aboard/.test(r.message));
r = applyAction(L1, s, { type: 'load', id: 'cheese' });
check('cheese boards cream at Summit', r.ok && r.state.items[1].loc === 'B');
s = r.state;
check('balanced 2 vs 2', cabinWeights(L1, s).A === 2 && cabinWeights(L1, s).B === 2);
r = applyAction(L1, s, { type: 'dispatch', dir: 'down' });
check('haul down at valley buffer refused', !r.ok && /valley buffer/.test(r.message));

// dispatch moves both cabins oppositely; passing-loop choice; win
s = applyAction(L1, s, { type: 'dispatch', dir: 'up' }).state;
check('cabins pass at Pine Halt', cabinPos(L1, s).A === 1 && cabinPos(L1, s).B === 1);
r = applyAction(L1, s, { type: 'load', id: 'letters', cabin: 'B' });
check('keeper chooses cream cabin at the loop', r.ok && r.state.items[2].loc === 'B');
s = r.state;
s = applyAction(L1, s, { type: 'dispatch', dir: 'up' }).state;
check('cabins swap termini', cabinPos(L1, s).A === 2 && cabinPos(L1, s).B === 0);
s = applyAction(L1, s, { type: 'unload', id: 'ada' }).state;
check('Ada delivered at Summit', s.items[0].loc === 'done');
s = applyAction(L1, s, { type: 'unload', id: 'cheese' }).state;
s = applyAction(L1, s, { type: 'unload', id: 'letters' }).state;
check('journey I won in 8 = par', s.status === 'won' && s.turn === L1.par, s.turn);
check('rank S at par', rankFor(L1, L1.par) === 'S');
check('rank B near limit', rankFor(L1, L1.limit) === 'B');

// unload en route = set down to wait (transfer mechanic)
s = createState(L3);
s = applyAction(L3, s, { type: 'load', id: 'clara' }).state;
s = applyAction(L3, s, { type: 'load', id: 'timber' }).state;
s = applyAction(L3, s, { type: 'dispatch', dir: 'up' }).state;
r = applyAction(L3, s, { type: 'unload', id: 'clara' });
check('set down at Pine Halt to wait', r.ok && r.state.items[0].loc === 'wait' &&
  r.state.items[0].station === 1);

// capacity + no-cabin denials
s = createState(L3);
s = applyAction(L3, s, { type: 'load', id: 'clara' }).state;
s = applyAction(L3, s, { type: 'load', id: 'lamp-oil' }).state;
r = applyAction(L3, s, { type: 'load', id: 'elsa' });
check('no cabin at Midway refused by name', !r.ok && /No cabin stands at Midway/.test(r.message));
const cap = structuredClone(L3); cap.capacity = 3;
s = createState(cap);
s = applyAction(cap, s, { type: 'load', id: 'clara' }).state;
r = applyAction(cap, s, { type: 'load', id: 'lamp-oil' });
check('over-capacity load refused', !r.ok && /full/.test(r.message));

// daylight loss
s = createState(L1);
for (let i = 0; i < L1.limit; i++) s = applyAction(L1, s, { type: 'wait' }).state;
check('waiting out the daylight loses', s.status === 'lost' && s.turn === L1.limit);
r = applyAction(L1, s, { type: 'wait' });
check('settled journey refuses orders', !r.ok);

// sand sealed where ice does not bind
r = applyAction(L1, createState(L1), { type: 'sand' });
check('sand bucket sealed denial', !r.ok && /sealed/.test(r.message));

// ---- depth systems bind when unsealed (M4 preview) ----
// wind: gust adds to upper cabin on schedule
const windy = structuredClone(L2); windy.rules.wind = true;
s = createState(windy);
s = applyAction(windy, s, { type: 'load', id: 'bruno' }).state;
s = applyAction(windy, s, { type: 'load', id: 'stove' }).state;
s = applyAction(windy, s, { type: 'wait' }).state; // turn 3: gust due
check('gust due on 4th beat', gustDue(windy, s));
const ew = effectiveWeights(windy, s);
check('gust loads upper (cream) cabin +2', ew.gust === 'B' && ew.B === 5 && ew.A === 2);
r = applyAction(windy, s, { type: 'dispatch', dir: 'up' });
check('gust breaks balance, named', !r.ok && /gust/.test(r.message));

// ice: idle turns ice the cable; dispatch slips; sand prevents
const icy = structuredClone(L1); icy.rules.ice = true;
s = createState(icy);
s = applyAction(icy, s, { type: 'load', id: 'ada' }).state;
s = applyAction(icy, s, { type: 'load', id: 'cheese' }).state;
s = applyAction(icy, s, { type: 'wait' }).state; // idle 3
check('cable iced after 3 idle turns', isIced(icy, s));
r = applyAction(icy, s, { type: 'dispatch', dir: 'up' });
check('iced dispatch slips, turn spent, no move',
  r.ok && r.state.p === 0 && r.state.turn === s.turn + 1 && /slips/.test(r.message));
check('she stays iced after a slip (sanding is the only cure)',
  isIced(icy, r.state));
const slip2 = applyAction(icy, r.state, { type: 'dispatch', dir: 'up' });
check('second iced haul slips again', slip2.ok && slip2.state.p === 0 &&
  /slips/.test(slip2.message));
s = createState(icy);
s = applyAction(icy, s, { type: 'load', id: 'ada' }).state;
s = applyAction(icy, s, { type: 'load', id: 'cheese' }).state;
s = applyAction(icy, s, { type: 'sand' }).state;
check('sanding clears the ice', !isIced(icy, s));
r = applyAction(icy, s, { type: 'dispatch', dir: 'up' });
check('sanded dispatch hauls', r.ok && r.state.p === 1);

// brake: consecutive hauls heat; full heat refuses; waiting cools
const hot = structuredClone(L3); hot.rules.brake = true;
s = createState(hot);
s = applyAction(hot, s, { type: 'dispatch', dir: 'up' }).state;
s = applyAction(hot, s, { type: 'dispatch', dir: 'up' }).state;
s = applyAction(hot, s, { type: 'dispatch', dir: 'down' }).state;
check('brake heat 3 after 3 hauls', s.heat === 3);
r = applyAction(hot, s, { type: 'dispatch', dir: 'down' });
check('hot brake refuses, free', !r.ok && /brake drum glows/.test(r.message) && r.state.turn === s.turn);
s = applyAction(hot, s, { type: 'wait' }).state;
check('waiting cools the drum', s.heat === 2);
r = applyAction(hot, s, { type: 'dispatch', dir: 'down' });
check('cooled brake hauls again', r.ok);

console.log(`smoke: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
