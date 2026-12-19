// Procedurno crtanje čudovišta-biljaka: strašno tijelo, prelijep cvijet.
const PAL = {
  r: { a: '#ff6b8b', b: '#8f1038', c: '#ffd6e0' }, b: { a: '#6aa6ff', b: '#12369a', c: '#d6e6ff' },
  y: { a: '#ffd04a', b: '#8a5a00', c: '#fff3bd' }, k: { a: '#4a2a72', b: '#10081c', c: '#d3a8ff' },
  w: { a: '#ffffff', b: '#7fc3e4', c: '#fffbe8' },
};
function rng(s) { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => ((h = Math.imul(h ^ h >>> 15, 2246822507) + 1013904223 | 0) >>> 0) / 4294967296; }
const f1 = n => Math.round(n * 10) / 10;

function plantArt(sp) {
  const P = PAL[sp.c], R = rng(sp.id), II = sp.k === 2, u = 'a' + sp.id, dark = sp.c === 'k';
  const n = 5 + (R() * 4 | 0), eyes = 2 + (R() * 2 | 0), teeth = 5 + (R() * 3 | 0);
  let s = `<svg class="art" viewBox="0 0 120 140" role="img" aria-label="${sp.n}"><defs>
  <radialGradient id="${u}g"><stop offset="0" stop-color="${P.a}" stop-opacity=".55"/><stop offset="1" stop-color="${P.a}" stop-opacity="0"/></radialGradient>
  <linearGradient id="${u}p" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="${P.b}"/><stop offset=".55" stop-color="${P.a}"/><stop offset="1" stop-color="${P.c}"/></linearGradient>
  <linearGradient id="${u}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a7058"/><stop offset="1" stop-color="#0b1713"/></linearGradient></defs>
  <circle cx="60" cy="58" r="${II ? 58 : 48}" fill="url(#${u}g)"/>`;
  for (let i = 0; i < 5; i++) { const x = 46 + i * 7, dx = (R() - .5) * 46;
    s += `<path d="M${x} 108 C${f1(x + dx * .3)} 120 ${f1(x + dx)} 123 ${f1(x + dx * 1.25)} ${f1(131 + R() * 5)}" stroke="#1c3b31" stroke-width="3" fill="none" stroke-linecap="round"/>`; }
  s += `<path d="M60 84 L60 58" stroke="#2c5a49" stroke-width="7" stroke-linecap="round"/>`;
  [[-1, 76], [1, 70]].forEach(([d, y]) => { s += `<path d="M60 ${y + 4} Q${60 + d * 26} ${y} ${60 + d * 34} ${y - 22} Q${60 + d * 16} ${y - 14} 60 ${y - 6}Z" fill="#2c5a49"/><path d="M${60 + d * 34} ${y - 22} l${d * 3} -7" stroke="${P.c}" stroke-width="1.6" stroke-linecap="round"/>`; });
  s += `<ellipse cx="60" cy="98" rx="25" ry="19" fill="url(#${u}b)" stroke="#0a1310"/>
  <ellipse cx="60" cy="101" rx="16" ry="7.5" fill="#14030b"/>`;
  for (let i = 0; i < teeth; i++) { const x = 45 + i * (30 / (teeth - 1)); s += `<path d="M${f1(x - 2.2)} 95.5 L${f1(x)} 100.5 L${f1(x + 2.2)} 95.5Z" fill="#f3ece0"/>`; }
  for (let i = 1; i < teeth - 1; i++) { const x = 45 + i * (30 / (teeth - 1)) + 1; s += `<path d="M${f1(x - 1.8)} 107 L${f1(x)} 102.5 L${f1(x + 1.8)} 107Z" fill="#f3ece0" opacity=".9"/>`; }
  for (let i = 0; i < eyes; i++) { const x = eyes === 2 ? 50 + i * 20 : 46 + i * 14, y = 88 + (i % 2) * 1.5;
    s += `<circle cx="${x}" cy="${y}" r="4.2" fill="${P.c}"/><ellipse cx="${x}" cy="${y}" rx="1.1" ry="3.4" fill="#12040b"/>`; }
  s += `<g class="bloom">`;
  if (II) { for (let i = 0; i < n + 2; i++) s += `<ellipse cx="0" cy="-27" rx="9" ry="22" transform="translate(60 46) rotate(${f1(360 / (n + 2) * i + 8)})" fill="${P.a}" opacity=".35"/>`;
    s += `<circle cx="60" cy="46" r="40" fill="none" stroke="${P.c}" stroke-width=".7" stroke-dasharray="2 4" opacity=".7"/>`; }
  if (sp.c === 'w') [-1, 1].forEach(d => s += `<path d="M60 52 Q${60 + d * 50} 20 ${60 + d * 52} 58 Q${60 + d * 34} 46 60 58Z" fill="#fff" opacity=".85"/><path d="M60 52 Q${60 + d * 40} 34 ${60 + d * 44} 64" stroke="${P.b}" stroke-width=".8" fill="none"/>`);
  for (let i = 0; i < n; i++) s += `<ellipse cx="0" cy="-17" rx="8.5" ry="20" transform="translate(60 46) rotate(${f1(360 / n * i)})" fill="url(#${u}p)" stroke="${dark ? P.c : P.b}" stroke-opacity="${dark ? .9 : .4}" stroke-width=".8"/>`;
  for (let i = 0; i < n; i++) s += `<ellipse cx="0" cy="-10" rx="5.5" ry="12" transform="translate(60 46) rotate(${f1(360 / n * i + 180 / n)})" fill="${P.c}" opacity="${dark ? .35 : .85}"/>`;
  s += dark ? `<circle cx="60" cy="46" r="8" fill="#08040f" stroke="${P.c}"/><circle cx="57" cy="45" r="1.8" fill="${P.c}"/><circle cx="63" cy="45" r="1.8" fill="${P.c}"/>`
    : `<circle cx="60" cy="46" r="6" fill="#fff6c9"/><circle cx="60" cy="46" r="3" fill="${P.a}"/>`;
  s += `</g>`;
  for (let i = 0; i < 7; i++) s += `<circle class="spore" style="animation-delay:${f1(R() * 4)}s" cx="${f1(8 + R() * 104)}" cy="${f1(10 + R() * 90)}" r="${f1(.8 + R() * 1.4)}" fill="${P.c}" opacity=".7"/>`;
  return s + '</svg>';
}
