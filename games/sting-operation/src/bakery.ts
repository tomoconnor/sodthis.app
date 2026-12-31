/** The shop front, mended a bit at a time: one repair for each level won. */
const REPAIRS: readonly (readonly [broken: string, mended: string, news: string])[] = [
  ['<path fill="#6b5565" d="M88 128l8-9 9 5 8-10 11 14z"/>', '', 'The front step has been swept.'],
  [
    '<path fill="#4a3a48" d="M22 80h44v34H22z"/><path stroke="#8a5a3c" stroke-width="7" d="M20 84l48 26M20 112l48-28"/>',
    '<path fill="#ffe3a0" d="M22 80h44v34H22z"/><path fill="#f08aa4" d="M34 102h20v10H34z"/><circle cx="44" cy="99" r="3" fill="#d8344f"/>',
    'There is glass in the window again. You can see your face in it. You look tired.',
  ],
  [
    '<path fill="#4a3a48" d="M134 80h44v34h-44z"/><path stroke="#8a5a3c" stroke-width="7" d="M132 97h48"/>',
    '<path fill="#ffe3a0" d="M134 80h44v34h-44z"/><path fill="#c98a4a" d="M140 104h14v8h-14zM158 100h14v12h-14z"/>',
    'The other window is in. It nearly matches.',
  ],
  [
    '<circle cx="100" cy="70" r="4" fill="#4a3a48"/>',
    '<circle cx="100" cy="70" r="11" fill="#ffc94d55"/><circle cx="100" cy="70" r="5" fill="#ffc94d"/>',
    'The light over the door works. It hums, but so do you.',
  ],
  [
    '<path fill="#4a3a48" d="M86 80h28v48H86z"/><path fill="#7a4a3a" d="M90 84l24 6-6 40-22-6z"/>',
    '<path fill="#d9534a" d="M86 80h28v48H86z"/><path fill="#ffe3a0" d="M91 85h18v16H91z"/><circle cx="109" cy="108" r="2" fill="#ffc94d"/>',
    'The door is back on its hinges and off its hornets.',
  ],
  [
    '<path fill="#7a5f70" d="M150 24l5 5 6-7 5 6v8h-16z"/>',
    '<path fill="#8a6f80" d="M150 10h16v26h-16z"/><g fill="#fff6e688"><circle cx="160" cy="4" r="4"/><circle cx="167" cy="-3" r="5"/></g>',
    'Smoke from the chimney. The good sort.',
  ],
  [
    '<path fill="#8a4a55" d="M14 66h40l-6 12-9-6-8 9-9-8-8 5z"/>',
    `<path fill="#fff6e6" d="M14 66h172l6 12H8z"/><path fill="#d8344f" d="${[0, 2, 4, 6, 8].map((i) => `M${14 + i * 19.1} 66h19.1l${i < 4 ? -0.6 : 0.6} 12h-20.4z`).join('')}"/>`,
    'The awning is up. The microwave is not to be mentioned.',
  ],
  [
    '<path fill="#5c4a5a" d="M48 46h104v16H48z"/><text x="100" y="59" fill="#fff6e6" font-size="13" text-anchor="middle" letter-spacing="3">B K  Y</text>',
    '<path fill="#2b2430" d="M48 46h104v16H48z"/><text x="100" y="59" fill="#ffc94d" font-size="13" text-anchor="middle" letter-spacing="3">BAKERY</text>',
    'The sign has all its letters. People had been asking for a Bky.',
  ],
  [
    '<path fill="#2b2430" d="M56 22l14-4 12 8 6 12H58z"/>',
    '',
    'The hole in the roof has been filled, mostly with roof.',
  ],
  [
    '<path fill="#4a3a48" d="M112 24h20v14h-20z"/>',
    '<path fill="#ffe3a0" d="M112 24h20v14h-20z"/><path stroke="#6b5565" stroke-width="2" d="M122 24v14"/>',
    'Somebody has moved in upstairs. They pay rent in jam jars.',
  ],
  [
    '',
    `<g transform="translate(0 -16)"><path fill="none" stroke="#fff6e6" d="M10 40q90 12 180 0"/>${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<path fill="${['#ffc94d', '#5fd0bd', '#f08aa4'][i % 3]}" d="M${20 + i * 21} ${42 + (i === 0 || i === 7 ? 0 : i === 1 || i === 6 ? 2 : 3)}h9l-4.5 9z"/>`).join('')}</g>`,
    'Bunting. It was going cheap, as the fete had wasps.',
  ],
  [
    '',
    '<g><circle cx="196" cy="104" r="6" fill="#e8b890"/><path fill="#5aa9e0" d="M189 111h14v17h-14z"/><circle cx="214" cy="107" r="5" fill="#b98a6a"/><path fill="#8fbf6a" d="M208 113h12v15h-12z"/></g>',
    'There is a queue.',
  ],
];

export const newsOf = (level: number): string => REPAIRS[level][2];

/** `won` says which levels have been won. */
export const bakery = (won: readonly boolean[]): string => {
  const at = (i: number): string => REPAIRS[i][won[i] ? 1 : 0];
  const count = won.filter(Boolean).length;
  return `<svg class="bakery" viewBox="0 -10 226 142" role="img" aria-label="The bakery, ${count} of ${REPAIRS.length} repairs done"><path fill="#1d162055" d="M0 128h226v4H0z"/>${at(5)}<path fill="#6b5565" d="M20 14h160l14 30H6z"/><path fill="#a37f8c" d="M12 44h176v84H12z"/>${[8, 9, 1, 2, 4, 6, 7, 3, 10, 0, 11].map(at).join('')}</svg>`;
};
