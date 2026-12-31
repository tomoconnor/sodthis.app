/** Starts a game behind the loading screen that `gamePage` puts in its page, and says so if it fails. */
export async function boot(load: () => Promise<unknown>): Promise<void> {
  const loading = document.querySelector<HTMLElement>('#loading');
  try {
    // Starting up can hold everything else up, so let the loading screen appear first.
    await painted();
    await load();
    await painted();
    loading?.remove();
  } catch (e) {
    loading?.classList.add('failed');
    // Browsers word a failed download differently, but all of them call it a TypeError about a module.
    const offline = e instanceof TypeError && /module/i.test(e.message);
    const why = offline ? 'Check your connection, then reload the page.' : e instanceof Error ? e.message : String(e);
    const text = loading?.querySelector('span');
    if (text) text.textContent = `This game could not start. ${why}`;
    throw e;
  }
}

const painted = (): Promise<void> =>
  new Promise((done) => {
    requestAnimationFrame(() => setTimeout(done));
    setTimeout(done, 200); // Hidden tabs draw no frames.
  });
