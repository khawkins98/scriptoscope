// Stops a run whose browser keeps crashing. Playwright starts a fresh worker and
// browser after every failed test, so CRASH_LIMIT crashes in a row mean the
// environment is broken and no later test can say anything. Run 52829958853 lost
// 50 minutes that way: 192 WebKit tests each failed with `page.goto: Page crashed`.
//
// Only crash messages count. An assertion failure, a timeout or a pass ends the
// streak. The ambiguous "Target page, context or browser has been closed" does
// not count by itself, because an ordinary test bug or timeout also produces it. A
// crash that surfaces through `expect(locator)` or `expect.poll` is reported as a
// failed assertion, so it doesn't count either and ends the streak.
//
// Reporters cannot cancel a run, so this sends Playwright the same SIGINT as
// Ctrl+C. Playwright then ends normally: every reporter still writes its output,
// and the unrun tests stay unrun, so the parity check also fails.
export const CRASH_LIMIT = 5;

const ANSI = /\u001b\[[0-9;]*m/g;
const CRASH = /^(?:Error: )?(?:(?:[\w.]+: )?(?:Page|Target|Browser) crashed\b|browserType\.launch\w*: )/;

/** True when a test result contains a page, target or browser crash. */
export const isCrash = result => ['failed', 'timedOut'].includes(result.status)
  && (result.errors ?? []).some(error => CRASH.test((error.message ?? error.value ?? '').replace(ANSI, '')));

export default class CrashStopReporter {
  constructor({ limit = CRASH_LIMIT, stop = () => process.kill(process.pid, 'SIGINT'), log = console.error } = {}) {
    Object.assign(this, { limit, stop, log, streak: 0, stopped: false });
  }
  onTestEnd(test, result) {
    // A skipped test starts no browser; an interrupted one never finished.
    if (this.stopped || ['skipped', 'interrupted'].includes(result.status)) return;
    this.streak = isCrash(result) ? this.streak + 1 : 0;
    if (this.streak < this.limit) return;
    this.stopped = true;
    const message = `The browser crashed in ${this.streak} tests in a row, so this run stopped early. The remaining tests did not run. Last: ${test.title}`;
    this.log(process.env.GITHUB_ACTIONS ? `::error title=Browser keeps crashing::${message}` : `[rendering] ${message}`);
    this.stop();
  }
  onEnd() {
    if (this.stopped) return { status: 'failed' };
  }
}
