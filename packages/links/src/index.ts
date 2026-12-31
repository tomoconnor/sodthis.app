export const SOURCE_URL = 'https://github.com/tomoconnor/sodthis.app';

/** Links to the homepage and the source code. The AGPL needs the second one, so every page must show it. */
export function siteLinks(): HTMLElement {
  const nav = document.createElement('nav');
  nav.className = 'site-links';
  for (const [text, href] of [
    ['Sod This', '/'],
    ['Source code', SOURCE_URL],
  ]) {
    const a = document.createElement('a');
    a.textContent = text;
    a.href = href;
    nav.append(a);
  }
  return nav;
}
