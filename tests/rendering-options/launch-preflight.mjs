import os from 'node:os';
import { chromium, firefox, webkit } from '@playwright/test';

const gib = bytes => (bytes / 2 ** 30).toFixed(1);
const TITLE = 'Rendering browser preflight';

/** Fail before the matrix if any requested engine cannot start in this runner. */
export default async function launchPreflight(config) {
  // First, so a failed launch still shows which machine it ran on.
  console.log(`Rendering machine: ${os.cpus()[0]?.model ?? 'unknown CPU'}, ${os.cpus().length} CPUs, ${gib(os.totalmem())} GiB memory, ${gib(os.freemem())} GiB free`);
  const engines = { chromium, firefox, webkit };
  const checked = new Set();
  for (const project of config.projects) {
    const name = project.use.browserName ?? 'chromium';
    if (checked.has(name)) continue;
    const engine = engines[name];
    if (!engine) throw new Error(`Unsupported rendering browser: ${name}`);
    let browser;
    try {
      browser = await engine.launch({ ...project.use.launchOptions,
        headless: project.use.headless ?? true });
      const page = await browser.newPage();
      await page.setContent(`<title>${TITLE}</title>`);
      const title = await page.title();
      if (title !== TITLE) throw new Error(`Page execution failed: the page title was ${JSON.stringify(title)}, not ${JSON.stringify(TITLE)}`);
      console.log(`Rendering browser ready: ${name} ${browser.version()}`);
      checked.add(name);
    } catch (error) {
      throw new Error(`Rendering browser preflight failed for ${name}; no matrix cases have run.`, { cause: error });
    } finally {
      await browser?.close();
    }
  }
}
