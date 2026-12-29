// The title spins up one letter at a time: each flicks through a few coloured symbols, then pops
// into place. The first U lands as a mug of coffee and the first O as a cup seen from above.
const GLYPHS = [...'✦✂☎✈❖✿☂♜✪⌘❄♞✚☯⚑✎◆♫⚙☕'].map((g) => `${g}\uFE0E`);
const COLOURS = ['#FFC53D', '#FF7A59', '#FF5C8A', '#B78CFF', '#ffffff'];
const COFFEE = {
  U: `<svg viewBox="0 0 34 36" aria-hidden="true"><g class="steam"><path d="M9 6q-2.4-2.4 0-5"/><path d="M15 6q2.4-2.4 0-5"/></g>
    <path class="brew" d="M4 16h16v7a8 8 0 0 1-16 0z"/><path d="M3 9v14a9 9 0 0 0 18 0V9"/><path d="M21 13h4a5 5 0 0 1 0 10h-4"/></svg>`,
  O: `<svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="20" r="14.4"/><circle class="brew" cx="18" cy="20" r="10.6"/>
    <path class="art" d="M18 26.5c-4.6-3.4-6.6-5.8-5.6-8.4 1-2.4 4.4-2.4 5.6.3 1.200-2.700 4.600-2.700 5.600-.3 1 2.600-1 5-5.600 8.400z"/></svg>`,
};
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const calm = matchMedia('(prefers-reduced-motion: reduce)');

export function setWordmark(el, text) {
  const used = new Set();
  el.replaceChildren(
    ...[...text].map((ch) => {
      const s = document.createElement('span');
      const art = !used.has(ch) && COFFEE[ch];
      used.add(ch);
      s.className = `wl${art ? ` wl-${ch}` : ''}`;
      s.innerHTML = `<i class="face"></i><i class="glyph"></i>`;
      if (art) s.firstChild.innerHTML = art;
      else s.firstChild.textContent = ch === ' ' ? '\u00a0' : ch;
      s.setAttribute('aria-hidden', 'true');
      return s;
    }),
  );
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', text);
}

let run = 0;
export async function playWordmark(el) {
  const letters = [...el.querySelectorAll('.wl')];
  const me = ++run; // a newer run takes over from this one
  if (!letters.length || calm.matches) return;
  for (const l of letters) l.className = l.className.replace(/ (wait|spin|pop)\b/g, '') + ' wait';
  await Promise.all(
    letters.map(async (l, i) => {
      await new Promise((r) => setTimeout(r, 90 + i * 85));
      if (me !== run) return;
      l.classList.replace('wait', 'spin');
      const g = l.querySelector('.glyph');
      for (let n = 0; n < 5; n++) {
        g.textContent = pick(GLYPHS);
        g.style.color = COLOURS[(i + n) % COLOURS.length];
        await new Promise((r) => setTimeout(r, 62));
        if (me !== run) return;
      }
      l.style.setProperty('--spark', COLOURS[i % 4]);
      l.classList.replace('spin', 'pop');
    }),
  );
}
