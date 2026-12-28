// The Funicular Keeper v0.5.0 — headless render check: menu
// over the live slope, cards, HUD ticket, manifest load,
// balance denial, solver-line win, daylight loss, pause /
// settings, deep links, portrait + ultrawide, zero errors.
import { launchGame, makeChecker } from './browser-harness.js';
import { LEVELS, solve } from '../physics.js';

const { check, summary } = makeChecker('render-check');
const game = await launchGame({ width: 1280, height: 720 });
const { page } = game;
const state = () => page.evaluate(() => window.__funicular.state());
const press = async (k, ms = 300) => {
  await page.keyboard.press(k);
  await page.waitForTimeout(ms);
};

try {
  await game.goto('?unlock=1');
  check('menu visible over live slope', await page.locator('#menu').isVisible());
  check('title reads The Funicular Keeper',
    (await page.locator('.title').innerText()).includes('Funicular'));
  check('12 journey cards', (await page.locator('.journey-card').count()) === 12);
  check('12 cards open at M4 under unlock, none sealed',
    (await page.locator('.journey-card:not([disabled])').count()) === 12 &&
    (await page.locator('.journey-card[disabled]').count()) === 0);
  check('live rule chips in menu at M4',
    (await page.locator('#menu-chips .chip.live').count()) === 4);
  check('hook version 0.5.0',
    (await page.evaluate(() => window.__funicular.version)) === '0.5.0');
  await game.shot('docs/screenshots/menu-1280x720.png');

  await page.locator('#how-btn').click();
  await page.waitForTimeout(250);
  check('how overlay opens', await page.locator('#how').isVisible());
  await page.locator('#how .close-btn').click();
  await page.locator('#settings-btn').click();
  await page.waitForTimeout(250);
  check('settings overlay opens with toggles',
    await page.locator('#settings').isVisible() &&
    await page.locator('#set-sound').isVisible() &&
    await page.locator('#set-shake').isVisible() &&
    await page.locator('#set-flash').isVisible());
  await page.locator('#settings .close-btn').click();
  await page.waitForTimeout(250);
  check('back to menu', await page.locator('#menu').isVisible());

  // start journey I from its card
  await page.locator('.journey-card').first().click();
  await page.waitForTimeout(700);
  let s = await state();
  check('journey I playing', s.mode === 'playing' && s.level === 1 && s.turn === 0);
  check('HUD ticket visible', await page.locator('#ticket').isVisible());
  check('turn counter 0 / 11',
    (await page.locator('#turn-count').innerText()).includes('0 / 11'));
  check('sealed rule chips in HUD',
    (await page.locator('#rule-chips .chip.sealed').count()) === 3);
  check('manifest lines + levers visible',
    (await page.locator('.manifest-line').count()) === 3 &&
    await page.locator('#up-btn').isVisible() &&
    await page.locator('#down-btn').isVisible());
  await game.shot('docs/screenshots/journey1-1280x720.png');

  // load Ada by number key, haul refused (unbalanced), named + free
  await press('1');
  s = await state();
  check('key 1 loads Ada into red', s.turn === 1 && s.items[0].loc === 'A');
  await press('e');
  s = await state();
  check('unbalanced haul denied, no turn spent', s.turn === 1 && s.p === 0);
  check('denial named in readout',
    /cable strains/.test(await page.locator('#readout').innerText()));
  await game.shot('docs/screenshots/denial-1280x720.png');

  // load the cheese, haul to the loop, letters to cream, haul, deliver
  await press('2');
  await press('e', 900);
  s = await state();
  check('balanced haul moves cabins', s.p === 1 && s.turn === 3, JSON.stringify(s));
  check('passing loop offers red/cream choice',
    (await page.locator('.cabin-choices .choice').count()) === 2);
  await page.locator('.cabin-choices .choice.cream').click();
  await page.waitForTimeout(300);
  s = await state();
  check('letters ride cream down', s.items[2].loc === 'B');
  await press('e', 900);
  for (let i = 0; i < 3; i++) {
    await page.locator('.manifest-main').nth(i).click();
    await page.waitForTimeout(280);
  }
  await page.locator('#end').waitFor({ state: 'visible', timeout: 15000 });
  s = await state();
  check('journey I won by hand in par', s.status === 'won' && s.turn === LEVELS[0].par,
    JSON.stringify(s));
  check('end overlay with rank seal S',
    (await page.locator('#rank-seal').innerText()).trim() === 'S');
  await game.shot('docs/screenshots/win-1280x720.png');

  // next journey -> II; pause/resume; restart
  await page.locator('#next-btn').click();
  await page.waitForTimeout(700);
  s = await state();
  check('next journey starts II', s.level === 2 && s.mode === 'playing');
  await press('p', 350);
  check('pause overlay', await page.locator('#pause').isVisible());
  await page.locator('#resume-btn').click();
  await page.waitForTimeout(300);
  check('resume returns to play', (await state()).mode === 'playing');
  await press('r', 500);
  s = await state();
  check('R restarts journey II', s.turn === 0 && s.status === 'playing');

  // solver line wins journey III through the real action path
  await page.evaluate((actions) => {
    window.__funicular.start(3);
    for (const a of actions) window.__funicular.act(a);
  }, solve(LEVELS[2]).path);
  await page.locator('#end').waitFor({ state: 'visible', timeout: 15000 });
  s = await state();
  check('solver line wins journey III in par',
    s.status === 'won' && s.turn === LEVELS[2].par, JSON.stringify(s));

  // solver lines win journeys IV-XII through the real action path
  for (const n of [4, 5, 6, 7, 8, 9, 10, 11, 12]) {
    await page.evaluate(({ n: ln, actions }) => {
      window.__funicular.start(ln);
      for (const a of actions) window.__funicular.act(a);
    }, { n, actions: solve(LEVELS[n - 1]).path });
    await page.locator('#end').waitFor({ state: 'visible', timeout: 15000 });
    s = await state();
    check(`solver line wins journey ${n} in par`,
      s.status === 'won' && s.turn === LEVELS[n - 1].par, JSON.stringify(s));
  }

  // M4: live chips own their countdowns on VII/VIII/IX
  await page.evaluate(() => window.__funicular.start(7));
  await page.waitForTimeout(500);
  check('VII wind chip live with gust countdown',
    /wind — gust in 3/.test(await page.locator('#rule-chips').innerText()) &&
    (await page.locator('#rule-chips .chip.live').count()) === 1);
  await page.evaluate(() => {
    window.__funicular.act({ type: 'wait' });
    window.__funicular.act({ type: 'wait' });
    window.__funicular.act({ type: 'wait' });
  });
  await page.waitForTimeout(300);
  check('VII gust chip urgent on the gust beat',
    /GUST this haul/.test(await page.locator('#rule-chips').innerText()));
  await game.shot('docs/screenshots/journey7-gust-1280x720.png');

  await page.evaluate(() => {
    window.__funicular.start(8);
    window.__funicular.act({ type: 'wait' });
    window.__funicular.act({ type: 'wait' });
    window.__funicular.act({ type: 'wait' });
  });
  await page.waitForTimeout(400);
  check('VIII ice chip ICED after 3 idle turns, sand button urgent',
    /ICED/.test(await page.locator('#rule-chips').innerText()) &&
    (await page.locator('#sand-btn.urgent').count()) === 1);
  await press('f', 400);
  check('VIII F sands the cable, chip owns it',
    /sanded/.test(await page.locator('#rule-chips').innerText()));
  await game.shot('docs/screenshots/journey8-iced-1280x720.png');

  await page.evaluate(() => {
    window.__funicular.start(9);
    window.__funicular.act({ type: 'dispatch', dir: 'up' });
    window.__funicular.act({ type: 'dispatch', dir: 'up' });
    window.__funicular.act({ type: 'dispatch', dir: 'down' });
  });
  await page.waitForTimeout(400);
  check('IX brake chip GLOWING at heat 3',
    /GLOWING/.test(await page.locator('#rule-chips').innerText()));
  await game.shot('docs/screenshots/journey9-brake-1280x720.png');

  // daylight loss by waiting
  await page.evaluate(() => {
    window.__funicular.start(1);
    for (let i = 0; i < 15; i++) window.__funicular.act({ type: 'wait' });
  });
  await page.locator('#end').waitFor({ state: 'visible', timeout: 15000 });
  s = await state();
  check('daylight loss settles journey', s.status === 'lost');
  check('loss named in end overlay',
    /daylight/i.test(await page.locator('#end-title').innerText()));
  await game.shot('docs/screenshots/daylight-loss-1280x720.png');

  // deep link straight into journey III
  await game.goto('?level=3&unlock=1');
  s = await state();
  check('deep link ?level=3 starts journey III',
    s.level === 3 && s.mode === 'playing');
  check('6 manifest lines on journey III',
    (await page.locator('.manifest-line').count()) === 6);
  await game.shot('docs/screenshots/journey3-1280x720.png');

  // deep link into journey VI: 7 lines, allowance owned by the ticket
  await game.goto('?level=6&unlock=1');
  s = await state();
  check('deep link ?level=6 starts journey VI',
    s.level === 6 && s.mode === 'playing');
  check('7 manifest lines on journey VI',
    (await page.locator('.manifest-line').count()) === 7);
  check('ticket names capacity + cable allowance',
    /cabins hold 6/.test(await page.locator('#journey-sub').innerText()) &&
    /cable allows/.test(await page.locator('#journey-sub').innerText()));
  await game.shot('docs/screenshots/journey6-1280x720.png');

  // deep link into journey XII: 7 stations, 7 lines, ticket fits
  await game.goto('?level=12&unlock=1');
  s = await state();
  check('deep link ?level=12 starts journey XII',
    s.level === 12 && s.mode === 'playing');
  check('7 manifest lines on journey XII',
    (await page.locator('.manifest-line').count()) === 7);
  check('journey XII ticket fits 720p without scroll',
    await page.evaluate(() => {
      const t = document.getElementById('ticket');
      return t.scrollHeight <= t.clientHeight + 1;
    }));
  // M5 PEAK pass: custom SVG fare icons (no emoji), one-row controls
  check('manifest fare icons are custom SVG, no emoji',
    (await page.locator('.fare-icon svg').count()) === 7 &&
    !/[\u{1F300}-\u{1FAFF}]/u.test(await page.locator('#manifest').innerText()));
  check('controls sit on one row at 1280 wide',
    await page.evaluate(() => {
      const ys = [...document.querySelectorAll('#controls button')]
        .map((b) => b.getBoundingClientRect().top);
      return Math.max(...ys) - Math.min(...ys) < 6;
    }));
  check('journey XII sub names cabins of four',
    /cabins hold 4/.test(await page.locator('#journey-sub').innerText()));
  await game.shot('docs/screenshots/journey12-1280x720.png');

  check('zero console/page errors', game.errors.length === 0,
    game.errors.join(' | '));
} finally {
  await game.close();
}

// portrait + ultrawide smoke
for (const [w, h, label] of [[1080, 2340, 'portrait'], [2560, 1080, 'ultrawide']]) {
  const g2 = await launchGame({ width: w, height: h });
  try {
    await g2.goto('?level=2&unlock=1');
    const s = await g2.page.evaluate(() => window.__funicular.state());
    check(`${label} ${w}x${h} journey II playing`,
      s.level === 2 && s.mode === 'playing');
    check(`${label} ticket visible`,
      await g2.page.locator('#ticket').isVisible());
    await g2.shot(`docs/screenshots/journey2-${w}x${h}.png`);
    check(`${label} zero errors`, g2.errors.length === 0, g2.errors.join(' | '));
  } finally { await g2.close(); }
}

process.exit(summary() ? 1 : 0);
