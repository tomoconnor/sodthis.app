/** Set while a page is being tried a second time, so that it does not reload for ever. */
const RETRIED = 'sodthis:loader:retried';
const RETRY_MS = 1000;

/** Starts a game behind the loading screen that `gamePage` puts in its page, and says so if it fails. */
export async function boot(load: () => Promise<unknown>): Promise<void> {
  const loading = document.querySelector<HTMLElement>('#loading');
  const text = loading?.querySelector('span');
  try {
    // Starting up can hold everything else up, so let the loading screen appear first.
    await painted();
    await load();
    await painted();
    loading?.remove();
    retried(false);
  } catch (e) {
    const lost = downloadFailed(e);
    if (lost && !retried(true)) {
      if (text) text.textContent = 'Lost the connection. Trying again…';
      // Reload the page, because some browsers remember that an import failed.
      setTimeout(() => location.reload(), RETRY_MS);
      return;
    }
    loading?.classList.add('failed');
    const why = lost ? 'Check your connection.' : e instanceof Error ? e.message : String(e);
    if (text) text.textContent = `This game could not start. ${why}`;
    throw e;
  }
}

/** Browsers word this differently, but all call it a TypeError about a module. The other wording is Vite's. */
export const downloadFailed = (e: unknown): boolean =>
  e instanceof Error && ((e instanceof TypeError && /module/i.test(e.message)) || /preload CSS/i.test(e.message));

/** Notes whether this is a second try, and returns what was noted before. Without storage, never try twice. */
function retried(now: boolean): boolean {
  try {
    const before = sessionStorage.getItem(RETRIED) !== null;
    if (now) sessionStorage.setItem(RETRIED, '1');
    else sessionStorage.removeItem(RETRIED);
    return before;
  } catch {
    return true;
  }
}

const painted = (): Promise<void> =>
  new Promise((done) => {
    requestAnimationFrame(() => setTimeout(done));
    setTimeout(done, 200); // Hidden tabs draw no frames.
  });
