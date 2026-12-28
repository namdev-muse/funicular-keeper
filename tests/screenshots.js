// The Funicular Keeper v0.3.0 — screenshot sweep for the
// visual scorecard: menu, each journey, mid-haul, denial, win,
// loss, portrait + ultrawide.
import { launchGame } from './browser-harness.js';
import { LEVELS, solve } from '../physics.js';

const game = await launchGame({ width: 1280, height: 720 });
const { page } = game;
try {
  await game.goto('?unlock=1');
  await game.shot('docs/screenshots/menu-1280x720.png');
  for (const level of LEVELS) {
    await page.evaluate((n) => window.__funicular.start(n), level.n);
    await page.waitForTimeout(800);
    await game.shot(`docs/screenshots/journey${level.n}-1280x720.png`);
    const path = solve(level).path;
    await page.evaluate((actions) => {
      for (const a of actions) window.__funicular.act(a);
    }, path.slice(0, Math.floor(path.length / 2)));
    await page.waitForTimeout(1100);
    await game.shot(`docs/screenshots/journey${level.n}-mid-1280x720.png`);
  }
  // denial + win + loss states
  await page.evaluate(() => {
    window.__funicular.start(1);
    window.__funicular.act({ type: 'load', id: 'ada' });
    window.__funicular.act({ type: 'dispatch', dir: 'up' });
  });
  await page.waitForTimeout(500);
  await game.shot('docs/screenshots/denial-1280x720.png');
  await page.evaluate((actions) => {
    window.__funicular.start(1);
    for (const a of actions) window.__funicular.act(a);
  }, solve(LEVELS[0]).path);
  await page.waitForTimeout(1400);
  await game.shot('docs/screenshots/win-1280x720.png');
  await page.evaluate(() => {
    window.__funicular.start(1);
    for (let i = 0; i < 12; i++) window.__funicular.act({ type: 'wait' });
  });
  await page.waitForTimeout(1200);
  await game.shot('docs/screenshots/daylight-loss-1280x720.png');
  console.log('screenshots: main sweep done, errors:', game.errors.length);
} finally { await game.close(); }

for (const [w, h] of [[1080, 2340], [2560, 1080]]) {
  const g2 = await launchGame({ width: w, height: h });
  try {
    await g2.goto('?unlock=1');
    await g2.shot(`docs/screenshots/menu-${w}x${h}.png`);
    await g2.page.evaluate(() => window.__funicular.start(3));
    await g2.page.waitForTimeout(800);
    await g2.shot(`docs/screenshots/journey3-${w}x${h}.png`);
    await g2.page.evaluate(() => window.__funicular.start(12));
    await g2.page.waitForTimeout(800);
    await g2.shot(`docs/screenshots/journey12-${w}x${h}.png`);
  } finally { await g2.close(); }
}
console.log('screenshots: done');
