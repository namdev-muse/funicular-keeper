// The Funicular Keeper v0.4.0 — pure simulation. No DOM, no
// randomness. One readable verb: dispatch the funicular. Two
// cabins hang on one cable over a slope of stations; hauling
// the red cabin one station up hauls the cream cabin one
// station down, and vice versa. Load and unload passengers and
// crates at stations to keep the counterweight honest: a
// dispatch is refused (named, free) when the cabins' weights
// differ by more than the balance limit. Deliver every fare
// and crate to its station before the daylight runs out.
//
// Depth systems bound at M1, unsealed at M4 one at a time
// (wind VII, ice VIII, brake IX, combined X-XII; I-VI sealed):
//   wind  — gusts on a schedule add effective weight to
//           whichever cabin rides uppermost (taught VII).
//   ice   — after idle turns the cable ices; the next dispatch
//           slips a turn unless the keeper sands first (VIII).
//   brake — consecutive dispatches heat the brake drum; at
//           full heat a dispatch is refused until it cools (IX).
// Combined X–XII. Solver: exact BFS over the full sim state
// (cabin position, every item's berth, system phase), replayed
// through applyAction for certification.

export const VERSION = '0.4.0';

const sealed = { wind: false, ice: false, brake: false };

export const LEVELS = [
  {
    n: 1, name: 'The First Haul', sub: 'Dawn over the valley · Journey I',
    stations: ['Valley', 'Pine Halt', 'Summit'],
    balance: 1, capacity: 5, par: 8, limit: 11, rules: { ...sealed },
    items: [
      { id: 'ada', name: 'Ada the schoolmistress', kind: 'passenger', weight: 2, from: 0, to: 2 },
      { id: 'cheese', name: 'a wheel of mountain cheese', kind: 'crate', weight: 2, from: 2, to: 0 },
      { id: 'letters', name: 'a sack of letters', kind: 'crate', weight: 1, from: 1, to: 0 },
    ],
    hint: 'Load Ada below and the cheese above (click their manifest lines), haul up to Pine Halt, and give the letters to the cream cabin heading down.',
  },
  {
    n: 2, name: 'The Passing Loop', sub: 'Pines either side · Journey II',
    stations: ['Valley', 'Pine Halt', 'Larch Halt', 'Summit'],
    balance: 2, capacity: 5, par: 13, limit: 16, rules: { ...sealed },
    items: [
      { id: 'bruno', name: 'Bruno the postman', kind: 'passenger', weight: 2, from: 0, to: 3 },
      { id: 'skis', name: 'a bundle of skis', kind: 'crate', weight: 1, from: 1, to: 3 },
      { id: 'stove', name: 'the summit stove', kind: 'crate', weight: 3, from: 3, to: 0 },
      { id: 'marta', name: 'Marta the goatherd', kind: 'passenger', weight: 1, from: 2, to: 0 },
      { id: 'preserves', name: 'a crate of preserves', kind: 'crate', weight: 1, from: 1, to: 0 },
    ],
    hint: 'The cabins pass each other mid-slope. Board the halts on the way through — a fare left standing costs a whole extra haul.',
  },
  {
    n: 3, name: 'The Keeper’s Manifest', sub: 'First snow on the ridge · Journey III',
    stations: ['Valley', 'Pine Halt', 'Midway', 'Larch Halt', 'Summit'],
    balance: 2, capacity: 5, par: 18, limit: 25, rules: { ...sealed },
    items: [
      { id: 'clara', name: 'Clara the violinist', kind: 'passenger', weight: 2, from: 0, to: 4 },
      { id: 'lamp-oil', name: 'a crate of lamp oil', kind: 'crate', weight: 2, from: 0, to: 3 },
      { id: 'timber', name: 'a stack of larch timber', kind: 'crate', weight: 3, from: 4, to: 0 },
      { id: 'otto', name: 'Otto the shepherd boy', kind: 'passenger', weight: 1, from: 4, to: 1 },
      { id: 'elsa', name: 'Elsa the midwife', kind: 'passenger', weight: 2, from: 2, to: 4 },
      { id: 'honey', name: 'a crate of honey jars', kind: 'crate', weight: 1, from: 2, to: 0 },
    ],
    hint: 'Six lines on the manifest and no cabin takes them all. Choose what rides first — what you leave behind, you haul for twice.',
  },
  {
    n: 4, name: 'The Heavy Sledge', sub: 'A quieter morning · Journey IV',
    stations: ['Valley', 'Pine Halt', 'Larch Halt', 'Summit'],
    balance: 1, capacity: 5, par: 13, limit: 16, rules: { ...sealed },
    items: [
      { id: 'brunner', name: 'Frau Brunner and her luggage', kind: 'passenger', weight: 3, from: 0, to: 3 },
      { id: 'pinecones', name: 'a sack of pine cones', kind: 'crate', weight: 1, from: 1, to: 0 },
      { id: 'tomas', name: 'Tomas the relief keeper', kind: 'passenger', weight: 2, from: 3, to: 1 },
      { id: 'cable-coil', name: 'a coil of spare cable', kind: 'crate', weight: 1, from: 2, to: 3 },
    ],
    hint: 'A rest after the manifest, but the cable allows only one of difference. Heavy fares first — and a passenger may only be riding part of the way down.',
  },
  {
    n: 5, name: 'Market Morning', sub: 'Crates for the valley market · Journey V',
    stations: ['Valley', 'Pine Halt', 'Midway', 'Larch Halt', 'Summit'],
    balance: 1, capacity: 4, par: 20, limit: 25, rules: { ...sealed },
    items: [
      { id: 'greta', name: 'Greta the cheesemaker', kind: 'passenger', weight: 2, from: 0, to: 4 },
      { id: 'cabbage', name: 'a barrel of pickled cabbage', kind: 'crate', weight: 2, from: 0, to: 3 },
      { id: 'plough', name: 'the broken snowplough blade', kind: 'crate', weight: 3, from: 4, to: 0 },
      { id: 'eggs', name: 'a basket of eggs', kind: 'crate', weight: 1, from: 3, to: 0 },
      { id: 'piotr', name: 'Piotr the fiddler', kind: 'passenger', weight: 2, from: 2, to: 4 },
      { id: 'apples', name: 'a sack of dried apples', kind: 'crate', weight: 1, from: 2, to: 0 },
    ],
    hint: 'Market day, and the cabins hold only four apiece. What cannot ride together must wait its turn at a halt — choose whose counterweight each crate becomes.',
  },
  {
    n: 6, name: 'The Long Manifest', sub: 'Six stations, seven lines · Journey VI',
    stations: ['Valley', 'Pine Halt', 'Midway', 'Larch Halt', 'Ridge Halt', 'Summit'],
    balance: 1, capacity: 6, par: 26, limit: 33, rules: { ...sealed },
    items: [
      { id: 'anselm', name: 'Anselm the organist', kind: 'passenger', weight: 2, from: 0, to: 5 },
      { id: 'candles', name: 'a crate of altar candles', kind: 'crate', weight: 2, from: 0, to: 4 },
      { id: 'mast', name: 'the summit weather mast', kind: 'crate', weight: 3, from: 5, to: 0 },
      { id: 'summit-post', name: 'a bundle of summit post', kind: 'crate', weight: 1, from: 5, to: 1 },
      { id: 'rosa', name: 'Rosa the innkeeper', kind: 'passenger', weight: 2, from: 2, to: 0 },
      { id: 'salt', name: 'a sack of rock salt', kind: 'crate', weight: 1, from: 3, to: 5 },
      { id: 'spring-water', name: 'a crate of bottled spring water', kind: 'crate', weight: 2, from: 4, to: 0 },
    ],
    hint: 'Seven lines and the whole mountain to cross — twice. Send the heavy mast down against a laden cabin coming up, and board every halt on the way through.',
  },
  {
    n: 7, name: 'The Windsock Stirs', sub: 'The sock streams sideways · Journey VII',
    stations: ['Valley', 'Pine Halt', 'Midway', 'Larch Halt', 'Summit'],
    balance: 1, capacity: 4, par: 20, limit: 24, rules: { wind: true, ice: false, brake: false },
    items: [
      { id: 'maren', name: 'Maren the signalwoman', kind: 'passenger', weight: 2, from: 0, to: 4 },
      { id: 'signal-flags', name: 'a crate of signal flags', kind: 'crate', weight: 1, from: 0, to: 3 },
      { id: 'water-barrel', name: 'the summit water barrel', kind: 'crate', weight: 3, from: 4, to: 0 },
      { id: 'jonas', name: 'Jonas the woodcutter', kind: 'passenger', weight: 2, from: 4, to: 2 },
      { id: 'charcoal', name: 'a sack of charcoal', kind: 'crate', weight: 2, from: 2, to: 4 },
      { id: 'pine-resin', name: 'a bundle of pine resin', kind: 'crate', weight: 1, from: 1, to: 0 },
    ],
    hint: 'The wind wakes: every fourth beat a gust loads the upper cabin +2 (the chip counts it down). Haul on a gust beat only with the lower cabin heavier — or pass at Midway, where neither cabin rides upper.',
  },
  {
    n: 8, name: 'The Frozen Cable', sub: 'Frost feathers the wire · Journey VIII',
    stations: ['Valley', 'Pine Halt', 'Midway', 'Larch Halt', 'Ridge Halt', 'Summit'],
    balance: 1, capacity: 5, par: 22, limit: 26, rules: { wind: false, ice: true, brake: false },
    items: [
      { id: 'silas', name: 'Silas the ice-cutter', kind: 'passenger', weight: 2, from: 0, to: 5 },
      { id: 'sandbags', name: 'a crate of sandbags', kind: 'crate', weight: 2, from: 0, to: 4 },
      { id: 'lake-ice', name: 'a block of lake ice', kind: 'crate', weight: 3, from: 5, to: 0 },
      { id: 'frost-rope', name: 'a coil of frost rope', kind: 'crate', weight: 1, from: 5, to: 1 },
      { id: 'petra', name: 'Petra the ski teacher', kind: 'passenger', weight: 2, from: 2, to: 5 },
      { id: 'logbook', name: 'the summit logbook', kind: 'crate', weight: 1, from: 3, to: 0 },
    ],
    hint: 'The ice wakes: three turns without a haul and the cable ices — the next haul slips and she stays iced. Sand her first (F), ideally while you load, and board every halt on the way through.',
  },
  {
    n: 9, name: 'The Hot Drum', sub: 'The brake drum ticks as it cools · Journey IX',
    stations: ['Valley', 'Pine Halt', 'Midway', 'Larch Halt', 'Ridge Halt', 'Summit'],
    balance: 1, capacity: 5, par: 24, limit: 28, rules: { wind: false, ice: false, brake: true },
    items: [
      { id: 'oskar', name: 'Oskar the brake-keeper', kind: 'passenger', weight: 2, from: 0, to: 5 },
      { id: 'brake-shoes', name: 'a crate of worn brake shoes', kind: 'crate', weight: 3, from: 5, to: 0 },
      { id: 'axle-grease', name: 'a barrel of axle grease', kind: 'crate', weight: 2, from: 0, to: 4 },
      { id: 'dinner-pail', name: 'the summit dinner pail', kind: 'crate', weight: 1, from: 5, to: 1 },
      { id: 'kindling', name: 'a bundle of kindling', kind: 'crate', weight: 1, from: 2, to: 5 },
      { id: 'lena', name: 'Lena the stationmaster', kind: 'passenger', weight: 2, from: 5, to: 0 },
    ],
    hint: 'The brake wakes: every haul heats the drum, and at heat 3 she refuses until a turn cools her. Loading, unloading or waiting (.) all cool her — plan the long run home in stretches.',
  },
  {
    n: 10, name: 'All Three Weathers', sub: 'Wind, ice and a hot drum · Journey X',
    stations: ['Valley', 'Pine Halt', 'Midway', 'Larch Halt', 'Ridge Halt', 'Summit'],
    balance: 1, capacity: 4, par: 27, limit: 32, rules: { wind: true, ice: true, brake: true },
    items: [
      { id: 'ines', name: 'Ines the mapmaker', kind: 'passenger', weight: 2, from: 0, to: 5 },
      { id: 'survey-stakes', name: 'a crate of survey stakes', kind: 'crate', weight: 1, from: 0, to: 4 },
      { id: 'summit-bell', name: 'the old summit bell', kind: 'crate', weight: 3, from: 5, to: 0 },
      { id: 'storm-rations', name: 'a sack of storm rations', kind: 'crate', weight: 1, from: 5, to: 2 },
      { id: 'rudi', name: 'Rudi the muleteer', kind: 'passenger', weight: 2, from: 2, to: 5 },
      { id: 'lamp-glass', name: 'a crate of lamp glass', kind: 'crate', weight: 1, from: 3, to: 0 },
      { id: 'inn-ledger', name: 'the ridge inn ledger', kind: 'crate', weight: 2, from: 4, to: 1 },
    ],
    hint: 'All three weathers at once. Sanding also cools the drum and shifts the gust beat — one turn can answer two rules. Seven lines in cabins of four: something must wait at a halt.',
  },
  {
    n: 11, name: 'The Quiet Hour', sub: 'A lull between weathers · Journey XI',
    stations: ['Valley', 'Pine Halt', 'Midway', 'Larch Halt', 'Ridge Halt', 'Summit'],
    balance: 2, capacity: 6, par: 17, limit: 21, rules: { wind: true, ice: true, brake: true },
    items: [
      { id: 'asta', name: 'Grandmother Asta', kind: 'passenger', weight: 2, from: 0, to: 5 },
      { id: 'harmonium', name: 'the summit harmonium', kind: 'crate', weight: 3, from: 5, to: 0 },
      { id: 'rowan-berries', name: 'a basket of rowan berries', kind: 'crate', weight: 1, from: 1, to: 5 },
      { id: 'halt-clock', name: 'the larch-halt clock', kind: 'crate', weight: 1, from: 4, to: 0 },
      { id: 'seed-potatoes', name: 'a sack of seed potatoes', kind: 'crate', weight: 2, from: 2, to: 4 },
      { id: 'emil', name: "Emil the fiddler's apprentice", kind: 'passenger', weight: 2, from: 3, to: 1 },
    ],
    hint: 'A lull between weathers: all three rules bind, but roomy cabins and a kind cable forgive. Plan the harmonium down against Asta up and the mountain does the rest.',
  },
  {
    n: 12, name: "The Keeper's Day", sub: 'Every station, every weather · Journey XII',
    stations: ['Valley', 'Pine Halt', 'Midway', 'Larch Halt', 'Ridge Halt', 'Cairn Halt', 'Summit'],
    balance: 1, capacity: 4, par: 31, limit: 36, rules: { wind: true, ice: true, brake: true },
    items: [
      { id: 'wanda', name: 'Wanda the new keeper', kind: 'passenger', weight: 2, from: 0, to: 6 },
      { id: 'brass-fittings', name: 'a crate of brass fittings', kind: 'crate', weight: 1, from: 0, to: 5 },
      { id: 'cable-drum', name: 'the summit cable drum', kind: 'crate', weight: 3, from: 6, to: 0 },
      { id: 'route-maps', name: 'a bundle of route maps', kind: 'crate', weight: 1, from: 6, to: 2 },
      { id: 'caspar', name: 'Caspar the meteorologist', kind: 'passenger', weight: 2, from: 2, to: 6 },
      { id: 'preserved-plums', name: 'a crate of preserved plums', kind: 'crate', weight: 1, from: 4, to: 0 },
      { id: 'pine-coal', name: 'a sack of coal for Pine Halt', kind: 'crate', weight: 2, from: 5, to: 1 },
    ],
    hint: 'Seven stations, cabins of four, and every weather binding. Plan each counterweight two hauls ahead — gust beat, iced cable and hot drum included — and bring Cairn Halt home.',
  },
];

export const SYSTEM_DEFAULTS = {
  gustPeriod: 4, gustWeight: 2, iceIdle: 3, brakeMax: 3,
};

export function createState(level) {
  return {
    level: level.n, p: 0, turn: 0, status: 'playing',
    items: level.items.map((it) => ({ id: it.id, loc: 'wait', station: it.from })),
    heat: 0, idle: 0, sanded: false, lastEvent: null,
  };
}

export const cabinPos = (level, state) => ({
  A: state.p, B: level.stations.length - 1 - state.p,
});

export function cabinWeights(level, state) {
  let A = 0, B = 0;
  for (const s of state.items) {
    const def = level.items.find((i) => i.id === s.id);
    if (s.loc === 'A') A += def.weight;
    if (s.loc === 'B') B += def.weight;
  }
  return { A, B };
}

// A gust binds on the dispatch taken when turn % period is the
// last beat of the cycle, so the chip can count it down.
export function gustDue(level, state) {
  return !!(level.rules.wind &&
    state.turn % SYSTEM_DEFAULTS.gustPeriod === SYSTEM_DEFAULTS.gustPeriod - 1);
}
export function turnsToGust(level, state) {
  if (!level.rules.wind) return null;
  const r = state.turn % SYSTEM_DEFAULTS.gustPeriod;
  return (SYSTEM_DEFAULTS.gustPeriod - 1 - r + SYSTEM_DEFAULTS.gustPeriod) %
    SYSTEM_DEFAULTS.gustPeriod;
}
export function isIced(level, state) {
  return !!(level.rules.ice && state.idle >= SYSTEM_DEFAULTS.iceIdle && !state.sanded);
}

export function effectiveWeights(level, state) {
  const w = cabinWeights(level, state);
  const pos = cabinPos(level, state);
  let gust = null;
  if (gustDue(level, state) && pos.A !== pos.B) {
    gust = pos.A > pos.B ? 'A' : 'B';
    w[gust] += SYSTEM_DEFAULTS.gustWeight;
  }
  return { ...w, gust };
}

function clone(state) {
  return { ...state, items: state.items.map((i) => ({ ...i })) };
}

function finish(level, s, event) {
  s.lastEvent = event;
  if (s.items.every((i) => i.loc === 'done')) s.status = 'won';
  else if (s.turn >= level.limit) s.status = 'lost';
  return s;
}
const deny = (state, message) => ({ ok: false, state, message });

// Every action costs one turn except named denials, which are
// free. Returns { ok, state, message, event } — state is a new
// object on success, the untouched input on denial.
export function applyAction(level, state, action) {
  if (state.status !== 'playing') return deny(state, 'The journey is already settled.');
  const pos = cabinPos(level, state);
  const s = clone(state);

  if (action.type === 'load' || action.type === 'unload') {
    const idx = s.items.findIndex((i) => i.id === action.id);
    if (idx < 0) return deny(state, 'That line is not on the manifest.');
    const it = s.items[idx];
    const def = level.items[idx];
    if (action.type === 'load') {
      if (it.loc === 'done') return deny(state, `${def.name} is already delivered.`);
      if (it.loc !== 'wait') return deny(state, `${def.name} is already aboard.`);
      // At the passing loop both cabins stand together: the
      // keeper chooses (action.cabin); default red.
      let cabin = null;
      if (action.cabin === 'A' || action.cabin === 'B') {
        if (pos[action.cabin] === it.station) cabin = action.cabin;
      } else {
        cabin = pos.A === it.station ? 'A' : pos.B === it.station ? 'B' : null;
      }
      if (!cabin) return deny(state,
        `No cabin stands at ${level.stations[it.station]} — ${def.name} waits on the platform.`);
      const w = cabinWeights(level, state);
      if (w[cabin] + def.weight > level.capacity) return deny(state,
        `The ${cabin === 'A' ? 'red' : 'cream'} cabin is full — ${def.weight} more would break her springs (capacity ${level.capacity}).`);
      it.loc = cabin; it.station = null;
      s.turn++; s.idle++; s.heat = Math.max(0, s.heat - 1);
      return { ok: true, state: finish(level, s, 'load'),
        message: `${def.name} boards the ${cabin === 'A' ? 'red' : 'cream'} cabin at ${level.stations[pos[cabin]]}.` };
    }
    if (it.loc !== 'A' && it.loc !== 'B') return deny(state, `${def.name} is not aboard.`);
    const at = pos[it.loc];
    const delivered = at === def.to;
    it.loc = delivered ? 'done' : 'wait';
    it.station = delivered ? null : at;
    s.turn++; s.idle++; s.heat = Math.max(0, s.heat - 1);
    return { ok: true, state: finish(level, s, delivered ? 'deliver' : 'unload'),
      message: delivered
        ? `${def.name} delivered to ${level.stations[at]}.`
        : `${def.name} steps off at ${level.stations[at]} to wait.` };
  }

  if (action.type === 'dispatch') {
    const dir = action.dir === 'down' ? -1 : 1;
    const next = state.p + dir;
    if (next < 0 || next > level.stations.length - 1) return deny(state,
      dir > 0 ? 'The red cabin already stands at the summit buffer.'
              : 'The red cabin already stands at the valley buffer.');
    if (level.rules.brake && state.heat >= SYSTEM_DEFAULTS.brakeMax) return deny(state,
      'The brake drum glows — let her cool a turn before the next haul.');
    const w = effectiveWeights(level, state);
    const diff = Math.abs(w.A - w.B);
    if (diff > level.balance) return deny(state,
      `The cable strains and holds: ${w.A} against ${w.B} — a difference of ${diff}, and the keeper allows ${level.balance}.` +
      (w.gust ? ' The gust on the upper cabin counts against you.' : ''));
    s.turn++;
    if (isIced(level, state)) {
      // she stays iced after a slip — sanding is the only cure
      s.sanded = false;
      s.heat = Math.max(0, s.heat - 1);
      return { ok: true, state: finish(level, s, 'slip'),
        message: 'The iced cable slips — the cabins shudder and stay. Sand her first next time.' };
    }
    s.p = next; s.idle = 0; s.sanded = false;
    if (level.rules.brake) s.heat = state.heat + 1;
    const np = cabinPos(level, s);
    return { ok: true, state: finish(level, s, 'dispatch'),
      message: `Haul ${dir > 0 ? 'up' : 'down'} — red to ${level.stations[np.A]}, cream to ${level.stations[np.B]}.` };
  }

  if (action.type === 'sand') {
    if (!level.rules.ice) return deny(state,
      'The sand bucket stays sealed — no ice rule binds on this journey yet.');
    if (state.sanded) return deny(state, 'The cable is already sanded.');
    s.turn++; s.idle++; s.sanded = true;
    s.heat = Math.max(0, s.heat - 1);
    return { ok: true, state: finish(level, s, 'sand'),
      message: 'Sand scattered along the cable — she will bite on the next haul.' };
  }

  if (action.type === 'wait') {
    s.turn++; s.idle++;
    s.heat = Math.max(0, s.heat - 1);
    return { ok: true, state: finish(level, s, 'wait'),
      message: 'The keeper watches the light change. A turn of daylight passes.' };
  }

  return deny(state, 'The keeper does not know that order.');
}

export function rankFor(level, turn) {
  if (turn <= level.par + 2) return 'S';
  if (turn <= level.par + Math.max(2, Math.ceil((level.limit - level.par) * 2 / 3))) return 'A';
  return 'B';
}

function stateKey(level, s) {
  const phase = level.rules.wind ? s.turn % SYSTEM_DEFAULTS.gustPeriod : 0;
  return [s.p, phase, s.heat, Math.min(s.idle, SYSTEM_DEFAULTS.iceIdle),
    s.sanded ? 1 : 0,
    ...s.items.map((i) => i.loc === 'wait' ? 'w' + i.station : i.loc)].join('|');
}

export function legalActions(level, state) {
  const acts = [];
  const pos = cabinPos(level, state);
  for (const it of state.items) {
    if (it.loc === 'wait') {
      if (pos.A === it.station && pos.B === it.station) {
        acts.push({ type: 'load', id: it.id, cabin: 'A' },
                  { type: 'load', id: it.id, cabin: 'B' });
      } else acts.push({ type: 'load', id: it.id });
    }
    if (it.loc === 'A' || it.loc === 'B') acts.push({ type: 'unload', id: it.id });
  }
  acts.push({ type: 'dispatch', dir: 'up' }, { type: 'dispatch', dir: 'down' });
  if (level.rules.ice) acts.push({ type: 'sand' });
  if (level.rules.wind || level.rules.brake || level.rules.ice) {
    acts.push({ type: 'wait' });
  }
  return acts;
}

// Exact shortest line by A* over the full sim state. The
// heuristic is admissible: every undelivered line still owes
// its unload (and its load, if waiting), plus at least the
// largest single item's minimum remaining hauls.
function heuristic(level, s) {
  const N = level.stations.length;
  let owed = 0, hauls = 0;
  s.items.forEach((it, i) => {
    if (it.loc === 'done') return;
    const def = level.items[i];
    owed += 1; // the unload
    if (it.loc === 'wait') {
      owed += 1; // the load
      const viaA = Math.abs(s.p - it.station) + Math.abs(it.station - def.to);
      const viaB = Math.abs(s.p - (N - 1 - it.station)) +
        Math.abs((N - 1 - it.station) - (N - 1 - def.to));
      hauls = Math.max(hauls, Math.min(viaA, viaB));
    } else {
      const drop = it.loc === 'A' ? def.to : N - 1 - def.to;
      hauls = Math.max(hauls, Math.abs(s.p - drop));
    }
  });
  return owed + hauls;
}

export function solve(level, maxTurns = 200) {
  const start = createState(level);
  const best = new Map([[stateKey(level, start), 0]]);
  const open = [{ state: start, path: [], g: 0, f: heuristic(level, start) }];
  const before = (a, b) => a.f < b.f || (a.f === b.f && a.g > b.g);
  const push = (node) => {
    open.push(node);
    for (let i = open.length - 1; i > 0;) {
      const parent = (i - 1) >> 1;
      if (!before(open[i], open[parent])) break;
      [open[i], open[parent]] = [open[parent], open[i]]; i = parent;
    }
  };
  const pop = () => {
    const top = open[0], last = open.pop();
    if (open.length) {
      open[0] = last;
      for (let i = 0;;) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < open.length && before(open[l], open[m])) m = l;
        if (r < open.length && before(open[r], open[m])) m = r;
        if (m === i) break;
        [open[i], open[m]] = [open[m], open[i]]; i = m;
      }
    }
    return top;
  };
  while (open.length) {
    const node = pop();
    if (node.state.status === 'won') return { par: node.g, path: node.path };
    if (node.state.status !== 'playing' || node.g >= maxTurns) continue;
    if (node.g > (best.get(stateKey(level, node.state)) ?? Infinity)) continue;
    for (const a of legalActions(level, node.state)) {
      const r = applyAction(level, node.state, a);
      if (!r.ok) continue;
      const g = node.g + 1;
      const k = stateKey(level, r.state);
      if (g >= (best.get(k) ?? Infinity)) continue;
      best.set(k, g);
      push({ state: r.state, path: [...node.path, a], g,
        f: g + heuristic(level, r.state) });
    }
  }
  return { par: Infinity, path: null };
}

export function replay(level, path) {
  let s = createState(level);
  for (const a of path) {
    const r = applyAction(level, s, a);
    if (!r.ok) return { ok: false, state: s, message: r.message };
    s = r.state;
  }
  return { ok: s.status === 'won', state: s };
}
