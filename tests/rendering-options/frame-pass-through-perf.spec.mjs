// #597 HPT36 (docs/spec/engine/hit-regions.md §9.3 HP20): hit-test and frame cost of
// the region clip at the corpus's largest path (dolphin-som document-window,
// content 1280 × 800), against a same-run `hit: 'box'` baseline (no clip).
// WebKit is gated (median elementFromPoint ≤ 3.0 ms; hover frame p95 ≤ baseline + 3 ms;
// drag frame p95 ≤ baseline + one 60 Hz frame, DRAG_P95_OVER_BASELINE_MS below).
// Chromium and Firefox report only, in the weekly release gate (pr-tier.mjs). The release-to-next-frame time (HP49 clip restore) is
// reported in every engine, never gated. Every engine records the runner identity and
// both medians, so a slow runner can be told apart from a regression.
import os from 'node:os';
import { test, expect, MODES, boot, state, settle } from './frame-pass-through-fixture.mjs';

// The drag ceiling is one 60 Hz frame over the same-run box baseline, not 3 ms
// (hit-regions.md HPT36, DECISIONS #16). The clip is suspended during a captured
// drag (HP49), so region and box drag the same pixels, and CI WebKit draws with
// Mesa llvmpipe, whose frame pacing is not a GPU's. Over 14 release runs the
// region-minus-box drag p95 ranged −3 to +4 ms (one +5 ms runner), so +3 ms
// failed about one run in four with no change in code. A dropped frame still fails.
const HOVER_P95_OVER_BASELINE_MS = 3;
const DRAG_P95_OVER_BASELINE_MS = 1000 / 60;

const runner = () => ({ platform: process.platform, arch: process.arch, cpu: os.cpus()[0]?.model ?? 'unknown', cpus: os.cpus().length,
  memoryGB: Math.round(os.totalmem() / 2 ** 30), ci: !!process.env.CI, runnerName: process.env.RUNNER_NAME ?? null, runnerOs: process.env.RUNNER_OS ?? null });

/** Median per-call elementFromPoint cost over 200 frame-band points, timed in 9 batches. */
const hitCost = page => page.evaluate(async () => {
  const f = window.__fpt, o = await f.oracle('A'), band = [];
  for (let y = 0; y < o.C.top; y += 2) for (let x = 0; x < o.W; x += 3) band.push(f.vp('A', [x, y]));
  const pts = Array.from({ length: 200 }, (_, i) => band[Math.floor(i * band.length / 200)]);
  for (const p of pts) document.elementFromPoint(p.x, p.y); // warm
  const per = [];
  for (let b = 0; b < 9; b++) {
    const t = performance.now();
    for (const p of pts) document.elementFromPoint(p.x, p.y);
    per.push((performance.now() - t) / pts.length);
  }
  per.sort((a, b) => a - b);
  return per[4];
});

/** Frame-interval p95 (ms) of rAF deltas while `run` drives the pointer. */
async function frameP95(page, run) {
  await page.evaluate(() => { window.__frames = []; window.__rafOn = true; const tick = t => { window.__frames.push(t); if (window.__rafOn) requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
  await run();
  const frames = await page.evaluate(() => { window.__rafOn = false; return window.__frames; });
  const d = frames.slice(1).map((t, i) => t - frames[i]).sort((a, b) => a - b);
  return { p95: d[Math.min(d.length - 1, Math.floor(d.length * 0.95))] ?? null, frames: d.length };
}

for (const mode of MODES) {
  test(`${mode}: HPT36 region clip cost at 1280 × 800 vs a same-run box baseline (gated in WebKit)`, async ({ page, servers, browserName, browser }, info) => {
    test.setTimeout(600_000);
    await page.setViewportSize({ width: 1600, height: 1200 });
    await boot(page, servers, mode);
    // TRIALS interleaved box/region trials (order alternates), so drift and runner noise hit both
    // modes alike. One sweep yields ~60-80 WebKit drag frames whose p95 moves in whole frames on a
    // shared CI runner (run 41295623416: 22 vs 18 ms in one trial, equal in the other three), so
    // each statistic is the median across trials, not one trial's value.
    const TRIALS = 5;
    const runs = { box: [], region: [] };
    const measure = async hit => {
      await page.evaluate(async hit => { const f = window.__fpt; f.reset(); f.manager(); await f.add('A', { slug: 'dolphin-som', w: 1280, h: 800, left: 10, top: 10, hit }); }, hit);
      expect((await state(page, 'A')).hitEffective, `${hit} measurement runs in ${hit} mode`).toBe(hit);
      if (hit === 'region') expect(await page.evaluate(() => getComputedStyle(window.__fpt.layers('A').L2).clipPath.startsWith('path(')), 'the clip is applied (no size fallback, HP20)').toBe(true);
      const median = await hitCost(page);
      const title = await page.evaluate(async () => { const f = window.__fpt, o = await f.oracle('A'), p = f.points(o); return { out: f.vp('A', p.p_out), in: f.vp('A', p.p_in) }; });
      const hover = await frameP95(page, async () => { await page.mouse.move(20, title.out.y); await page.mouse.move(1290, title.out.y, { steps: 200 }); });
      const drag = await frameP95(page, async () => {
        await page.mouse.move(title.in.x, title.in.y); await page.mouse.down();
        await page.mouse.move(title.in.x + 200, title.in.y + 100, { steps: 200 });
        // HP49 restore cost (report-only): pointerup to the next frame.
        await page.evaluate(() => { window.__release = null; addEventListener('pointerup', () => { const t = performance.now(); requestAnimationFrame(() => { window.__release = performance.now() - t; }); }, { capture: true, once: true }); });
        await page.mouse.up();
      });
      await page.waitForFunction(() => window.__release !== null);
      const restoreMs = await page.evaluate(() => window.__release);
      await settle(page);
      runs[hit].push({ median, hoverP95: hover.p95, dragP95: drag.p95, releaseToFrameMs: restoreMs, frames: [hover.frames, drag.frames] });
    };
    for (let t = 0; t < TRIALS; t++) for (const hit of t % 2 ? ['region', 'box'] : ['box', 'region']) await measure(hit);
    const med = xs => { const v = [...xs].sort((a, b) => a - b); return v[Math.floor(v.length / 2)]; };
    const summary = hit => ({ median: med(runs[hit].map(r => r.median)), hoverP95: med(runs[hit].map(r => r.hoverP95)), dragP95: med(runs[hit].map(r => r.dragP95)),
      releaseToFrameMs: med(runs[hit].map(r => r.releaseToFrameMs)), trials: runs[hit] });
    const results = { box: summary('box'), region: summary('region') };
    const observation = { browserName, browserVersion: browser.version(), mode, runner: runner(), baseline: results.box, region: results.region,
      gate: browserName === 'webkit' ? 'gated' : 'report-only', ceilings: { medianMs: 3.0, hoverP95OverBaselineMs: HOVER_P95_OVER_BASELINE_MS, dragP95OverBaselineMs: DRAG_P95_OVER_BASELINE_MS }, statistic: `median of ${TRIALS} interleaved trials` };
    info.annotations.push({ type: 'observation', description: JSON.stringify(observation) });
    await info.attach('hpt36.json', { body: JSON.stringify(observation, null, 2), contentType: 'application/json' });
    console.log(`HPT36 ${JSON.stringify(observation)}`);
    if (browserName !== 'webkit') return;
    expect(results.region.median, 'WebKit median elementFromPoint (ms), median of trials').toBeLessThanOrEqual(3.0);
    expect(results.region.hoverP95, 'WebKit hover p95 vs baseline (medians of trials)').toBeLessThanOrEqual(results.box.hoverP95 + HOVER_P95_OVER_BASELINE_MS);
    expect(results.region.dragP95, 'WebKit drag p95 vs baseline (medians of trials)').toBeLessThanOrEqual(results.box.dragP95 + DRAG_P95_OVER_BASELINE_MS);
  });
}
