/** Loads the game behind the loading screen in index.html, which stays until the first frame has been drawn. */
const loading = document.querySelector<HTMLElement>('#loading');

const painted = (): Promise<void> =>
  new Promise((done) => {
    requestAnimationFrame(() => setTimeout(done));
    setTimeout(done, 200); // Hidden tabs draw no frames.
  });

try {
  // Building the quarry holds everything up, so let the loading screen appear first.
  await painted();
  await import('./main');
  await painted();
  loading?.remove();
} catch (e) {
  loading?.classList.add('failed');
  const text = loading?.querySelector('span');
  // Browsers word a failed download differently, but all of them call it a TypeError about a module.
  const offline = e instanceof TypeError && /module/i.test(e.message);
  const why = offline ? 'Check your connection, then reload the page.' : e instanceof Error ? e.message : String(e);
  if (text) text.textContent = `Bulldosh could not start. ${why}`;
  throw e;
}

export {};
