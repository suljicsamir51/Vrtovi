'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const PC = ['#ff7ac8', '#4be3b2', '#a98bff', '#f3efe4'];
const COLN = { r: 'crvena', b: 'plava', y: 'žuta', k: 'crna', w: 'bijela' };
const ACT = {
  plant: { n: 'Postavljanje biljaka', f: ['postavi 0 biljaka iz ruke', 'postavi 1 biljku klase I iz ruke', 'postavi 2 biljke klase I ili 1 biljku klase II iz ruke'] },
  draw: { n: 'Izvlačenje biljaka', f: ['vuci 1 kartu, baci 1 kartu', 'vuci 1 kartu', 'vuci 2 karte, baci 1 kartu'] },
  tend: { n: 'Njegovanje bašte', f: ['dobio si 2 botaničara', 'dobio si 4 botaničara', 'dobio si 6 botaničara'] },
};
let ws, HI = null, S = null, LP = ['tend', 'plant', 'draw'], SEL = [], dragging = false, dirty = false, lastPend = '';

// ---------- veza ----------
function connect() {
  ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host);
  ws.onopen = () => { const s = JSON.parse(localStorage.getItem('pb') || 'null'); if (s) tx({ t: 're', code: s.code, token: s.token }); };
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.t === 'hi') { HI = m; $('heroArt').innerHTML = plantArt(HI.sp.r4); }
    else if (m.t === 'st') { S = m; localStorage.setItem('pb', JSON.stringify({ code: m.code, token: m.token })); if (dragging) dirty = true; else render(); }
    else if (m.t === 'err') { toast(m.m); $('homeErr').textContent = m.m; }
    else if (m.t === 'left') { S = null; localStorage.removeItem('pb'); render(); }
  };
  ws.onclose = () => setTimeout(connect, 1500);
}
const tx = o => ws && ws.readyState === 1 && ws.send(JSON.stringify(o));
function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 2800); }

// ---------- pomoćno ----------
const me = () => S.players.find(p => p.id === S.me);
const live = () => S.players.filter(p => !p.done);
const col = p => PC[p.idx % 4];
const sp = c => HI.sp[c.s];
function prod(p) {
  const c = {}; p.garden.forEach(u => c[u.s] = (c[u.s] || 0) + 1); let o = 0;
  for (const k in c) o += c[k] * HI.sp[k].o[Math.min(c[k], 2) - 1];
  return o + p.g * p.garden.length;
}
function show(id) { ['home', 'lobby', 'game'].forEach(x => $(x).classList.toggle('hidden', x !== id)); }

function cardHTML(c, o = {}) {
  const s = sp(c), roman = s.k === 1 ? 'I' : 'II';
  const ox = s.fx ? `<div class="fx">${s.fx}</div>` : `<div class="oxr"><span>1× <b>${s.o[0]}</b></span><span>2× <b>${s.o[1]}</b></span></div>`;
  return `<div class="pc c-${s.c} ${o.cls || ''}" ${o.u != null ? `data-u="${o.u}"` : ''} ${o.tab ? 'tabindex="0" role="button"' : ''}>
    <div class="pc-t"><span class="roman" title="Klasa ${roman}">${roman}</span><span class="cost" title="Cijena u botaničarima">${HI.cost[s.k]}</span></div>
    ${plantArt(s)}<b class="pn">${esc(s.n)}</b>${ox}${o.full ? `<i class="fl">${esc(s.f)}</i>` : ''}${o.badge || ''}</div>`;
}
function actHTML(k, field, o = {}) {
  const a = ACT[k];
  return `<div class="ac a-${k} ${o.drag ? 'drag' : ''}" data-k="${k}"><h4>${a.n}</h4><ul>${a.f.map((t, i) => `<li class="${field === i + 1 ? 'on' : ''}"><b>Polje ${i + 1}:</b> ${t}</li>`).join('')}</ul>
  ${o.drag ? `<div class="arrows"><button data-act="mv" data-d="-1" data-i="${o.i}" aria-label="Pomjeri ulijevo" ${o.i === 0 ? 'disabled' : ''}>◀</button><button data-act="mv" data-d="1" data-i="${o.i}" aria-label="Pomjeri udesno" ${o.i === 2 ? 'disabled' : ''}>▶</button></div>` : ''}</div>`;
}

// ---------- render ----------
function render() {
  if (!HI) return;
  if (!S) return show('home');
  if (S.phase === 'lobby') return renderLobby();
  show('game'); renderGame();
}
function renderLobby() {
  show('lobby'); $('roomCode').textContent = S.code;
  $('lobbyList').innerHTML = S.players.map(p => `<li style="--c:${col(p)}"><i class="dot"></i><b>${esc(p.name)}</b><span class="muted">${p.id === S.host ? 'domaćin' : ''}${p.id === S.me ? ' · ti' : ''}</span></li>`).join('');
  const host = S.host === S.me;
  $('startBtn').classList.toggle('hidden', !host);
  $('lobbyHint').textContent = S.players.length < 2 ? 'Čekamo još bar jednog igrača (2–4).' : host ? 'Možete početi.' : 'Čekamo da domaćin pokrene igru.';
  $('startBtn').disabled = S.players.length < 2;
}
function renderGame() {
  const m = me(), L = live();
  $('gcode').textContent = S.code;
  $('status').textContent = S.phase === 'plan' ? `Krug ${S.round} · planiranje ${L.filter(p => p.ready).length}/${L.length}`
    : S.phase === 'resolve' ? `Krug ${S.round} · rješava se polje ${S.step}` : 'Kraj igre';
  const b = $('banner'); let bt = '';
  if (S.phase === 'over') bt = '';
  else if (m.done) bt = 'Dosegao si cilj. Ostali igraju svoj zadnji krug.';
  else if (S.lastRound && S.round >= S.lastRound) bt = 'Zadnji krug! Nakon njega pobjeđuje najveći razmak.';
  else if (S.lastRound) bt = 'Neko je dosegao cilj. Ostali imaju još jedan krug.';
  else if (m.ox >= m.goal) bt = 'Tvoj kisik je na cilju — igra za tebe završava na kraju kruga.';
  b.textContent = bt; b.classList.toggle('hidden', !bt);
  renderTrack(); renderPlayers(); renderPlan(); renderPrompt(); renderHand(); renderGarden(); renderRes(); renderGoals(); renderLog(); renderOver();
}
function renderTrack() {
  const ms = [10, 20, 30, 40, 60, 70, 80, 90]; let ticks = '', grid = '';
  for (let v = 0; v <= 100; v += 10) { ticks += `<span class="${ms.includes(v) ? 'ms' : ''}" style="left:${v}%">${v}</span>`; grid += `<i style="left:${v}%"></i>`; }
  const lanes = S.players.map(p => `<div class="lane ${p.done ? 'done' : ''}" style="--c:${col(p)}"><div class="band ${p.ox >= p.goal ? 'hit' : ''}" style="left:${Math.min(p.ox, p.goal)}%;width:${Math.abs(p.goal - p.ox)}%"></div>
    <b class="mk ox" style="left:${p.ox}%" title="${esc(p.name)}: kisik ${p.ox}"></b><b class="mk gl" style="left:${p.goal}%" title="${esc(p.name)}: cilj ${p.goal}"></b></div>`).join('');
  $('track').innerHTML = `<div class="tr-head">${S.players.map(p => `<span class="lg" style="--c:${col(p)}"><i></i>${esc(p.name)}</span>`).join('')}<span class="lg muted">● kisik &nbsp;◆ cilj &nbsp;✦ polje s tokenom</span></div>
    <div class="tr-in"><div class="tr-ticks">${ticks}</div><div class="tr-grid">${grid}</div>${lanes}</div>`;
}
function renderPlayers() {
  $('players').innerHTML = S.players.map(p => {
    const plan = p.plan && S.phase !== 'plan' ? `<div class="pl-p">${p.plan.map((k, i) => `<span class="${S.phase === 'resolve' && S.step === i + 1 ? 'cur' : ''}">${i + 1}. ${ACT[k].n.split(' ')[0]}</span>`).join('')}</div>` : '';
    const tags = (p.id === S.host ? '<em>domaćin</em>' : '') + (p.id === S.me ? '<em>ti</em>' : '') + (!p.on ? '<em class="warn">offline</em>' : '') + (p.done ? '<em class="ok">na cilju</em>' : '')
      + (S.phase === 'plan' && !p.done ? (p.ready ? '<em class="ok">spreman</em>' : '<em>planira</em>') : '') + (p.busy ? '<em>bira</em>' : '');
    return `<div class="pl ${p.id === S.me ? 'me' : ''}" style="--c:${col(p)}"><div class="pl-h"><i class="dot"></i><b>${esc(p.name)}</b>${tags}</div>
      <div class="pl-n"><span>Kisik<b>${p.ox}</b></span><span>Cilj<b>${p.goal}</b></span><span>Razmak<b>${p.ox - p.goal}</b></span></div>
      <div class="pl-m"><span title="Botaničari">⚘ ${p.pool}</span><span title="Growth">G${p.g}</span><span title="Evolution">E${p.e}</span><span title="Karte u ruci">▤ ${p.hand}</span><span title="Neiskorišteni tokeni">✦ ${p.free}</span></div>
      <div class="pl-g">${p.garden.map(c => `<span class="gc c-${HI.sp[c.s].c}" title="${esc(HI.sp[c.s].n)}">${HI.sp[c.s].k === 1 ? 'I' : 'II'}</span>`).join('') || '<span class="muted">prazna bašta</span>'}</div>${plan}</div>`;
  }).join('');
}
function renderPlan() {
  const m = me(), editable = S.phase === 'plan' && !m.ready && !m.done, order = m.plan || LP;
  let h = `<div class="ph"><h2>Akcije</h2><span class="muted">${editable ? 'Povuci kartice lijevo-desno ili koristi strelice' : S.phase === 'plan' ? 'Plan je potvrđen' : 'Rješavanje ide s lijeva na desno'}</span></div><div class="fields">`;
  for (let i = 0; i < 3; i++) h += `<div class="slot ${S.phase === 'resolve' && S.step === i + 1 ? 'cur' : ''}"><div class="sh">Polje ${i + 1}</div>${m.done ? '' : actHTML(order[i], i + 1, { drag: editable, i })}</div>`;
  h += '</div>';
  if (S.phase === 'plan' && !m.done) h += m.ready ? `<div class="row c"><span class="muted">Čekaš ostale igrače…</span><button class="ghost" data-act="unready">Promijeni plan</button></div>` : `<div class="row c"><button class="big" data-act="ready">Potvrdi plan</button></div>`;
  $('plan').innerHTML = h;
  if (editable) document.querySelectorAll('#plan .ac.drag').forEach((c, i) => dragInit(c, i));
}
function dragInit(card, idx) {
  card.onpointerdown = e => {
    if (e.target.closest('button')) return;
    const sx = e.clientX, sy = e.clientY; dragging = true; card.setPointerCapture(e.pointerId); card.classList.add('lift');
    card.onpointermove = v => card.style.transform = `translate(${v.clientX - sx}px,${v.clientY - sy}px) rotate(${(v.clientX - sx) / 40}deg)`;
    const end = v => {
      card.onpointermove = card.onpointerup = card.onpointercancel = null; dragging = false;
      const t = [...document.querySelectorAll('#plan .slot')].findIndex(s => { const r = s.getBoundingClientRect(); return v.clientX >= r.left && v.clientX <= r.right; });
      card.style.transform = ''; card.classList.remove('lift');
      if (t >= 0 && t !== idx && v.type === 'pointerup') swap(idx, t); else if (dirty) { dirty = false; render(); }
    };
    card.onpointerup = card.onpointercancel = end;
  };
}
function swap(a, b) { [LP[a], LP[b]] = [LP[b], LP[a]]; dirty = false; render(); }

function renderPrompt() {
  const el = $('prompt'), P = S.pend;
  if (!P) { el.classList.add('hidden'); SEL = []; lastPend = ''; return; }
  const key = P.t + (P.l || '') + S.round + S.step; if (key !== lastPend) { SEL = []; lastPend = key; setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50); }
  const m = me(), cost = SEL.reduce((a, u) => { const c = S.hand.find(h => h.u === u); return a + (c ? HI.cost[sp(c).k] : 0); }, 0);
  if (P.t === 'discard') el.innerHTML = `<h3>Baci jednu kartu</h3><p>Odaberi kartu iz ruke koju više ne trebaš.</p><div class="row c"><button class="big" data-act="discard" ${SEL.length !== 1 ? 'disabled' : ''}>Baci odabranu</button></div>`;
  else el.innerHTML = `<h3>Polje ${P.l}: ${P.l === 2 ? 'posadi 1 biljku klase I' : 'posadi 2 biljke klase I ili 1 klase II'}</h3>
    <p>Odaberi iz ruke. Cijena odabranog: <b>${cost}</b> od ${m.pool} botaničara.</p><div class="row c"><button class="big" data-act="plant" ${SEL.length ? '' : 'disabled'}>Posadi</button><button class="ghost" data-act="skip">Odustani</button></div>`;
  el.classList.remove('hidden');
}
function renderHand() {
  const P = S.pend, m = me();
  $('handN').textContent = `${S.hand.length} karata · špil ${S.deck}`;
  $('hand').innerHTML = S.hand.map(c => {
    const k = sp(c).k, dim = P && P.t === 'plant' && ((P.l === 2 && k !== 1) || HI.cost[k] > m.pool);
    return cardHTML(c, { u: c.u, tab: !!P, cls: `${P && !dim ? 'pick' : ''} ${dim ? 'dim' : ''} ${SEL.includes(c.u) ? 'sel' : ''}`, full: true });
  }).join('') || '<p class="muted">Ruka je prazna. Izvuci nove karte akcijom Izvlačenje biljaka.</p>';
}
function renderGarden() {
  const m = me(), g = {}; m.garden.forEach(c => (g[c.s] = g[c.s] || []).push(c));
  $('gardenN').textContent = `${m.garden.length} biljaka · +${prod(m)} kisika po krugu`;
  $('garden').innerHTML = Object.keys(g).map(id => { const n = g[id].length, s = HI.sp[id], per = s.o[Math.min(n, 2) - 1];
    return cardHTML(g[id][0], { badge: `<span class="cnt">×${n}${s.fx ? '' : ` · ${per} po biljci`}</span>` }); }).join('') || '<p class="muted">Bašta je pusta. Posadi prvu biljku.</p>';
}
function renderRes() {
  const m = me(), can = m.pool > 0 && !m.done && S.phase !== 'over';
  $('res').innerHTML = `<h2>Botaničari</h2><div class="big-n">${m.pool}</div>
    <p class="muted">Troše se na sadnju ili ovdje na Cilj. Cilj pomjeraš samo sebi.</p>
    <div class="row"><button data-act="goal" data-n="1" ${can ? '' : 'disabled'}>Cilj −1</button><button data-act="goal" data-n="5" ${m.pool >= 5 && can ? '' : 'disabled'}>Cilj −5</button><button data-act="goal" data-n="${m.pool}" ${can ? '' : 'disabled'}>Sve (−${m.pool})</button></div>
    <h2 class="sp">Tokeni unapređenja <span class="tokn">${m.free}</span></h2>
    <div class="row"><button data-act="tok" data-to="g" ${m.free && !m.done ? '' : 'disabled'}>Growth +1</button><button data-act="tok" data-to="e" ${m.free && !m.done ? '' : 'disabled'}>Evolution +1</button></div>
    <p class="muted">Growth ${m.g}: svaka biljka daje +${m.g} kisika. Evolution ${m.e}: klasa II daje ${m.e * 3} botaničara.</p>
    <p class="proj">Na kraju kruga: <b>+${prod(m)}</b> kisika</p>`;
}
function renderGoals() {
  const m = me(), c = { r: 0, b: 0, y: 0 }; m.garden.forEach(u => { const k = HI.sp[u.s].c; if (k in c) c[k]++; });
  const pr = { red3: [c.r, 3], blue3: [c.b, 3], yel3: [c.y, 3], rby: [(c.r > 0) + (c.b > 0) + (c.y > 0), 3], p8: [m.garden.length, 8] };
  $('goals').innerHTML = `<h2>Tvoji ciljevi</h2>` + HI.goals.map(g => { const [a, t] = pr[g.id], done = m.goals[g.id];
    return `<div class="goal ${done ? 'ok' : ''}"><span>${g.t}</span><b>${done ? '✓' : `${Math.min(a, t)}/${t}`}</b><small>Cilj −${g.v}</small></div>`; }).join('');
}
function renderLog() {
  $('log').innerHTML = `<h2>Šta se desilo</h2><ul>${S.log.slice(-14).reverse().map(l => `<li style="--c:${l.p >= 0 ? PC[l.p % 4] : 'var(--mute)'}">${esc(l.t)}</li>`).join('')}</ul>`;
}
function renderOver() {
  const o = $('over'); o.classList.toggle('hidden', S.phase !== 'over'); if (S.phase !== 'over') return;
  const w = S.win;
  $('overIn').innerHTML = `<h2>Bašta je procvjetala</h2><p class="win">${esc(w[0].name)} pobjeđuje!</p><ol class="rank">${w.map(r => `<li style="--c:${PC[r.idx % 4]}"><i class="dot"></i><b>${esc(r.name)}</b><span>razmak ${r.gap}</span><small>${r.plants} biljaka</small></li>`).join('')}</ol>
    <div class="row c">${S.host === S.me ? '<button class="big" data-act="again">Nova partija</button>' : '<span class="muted">Domaćin pokreće novu partiju.</span>'}<button class="ghost" data-act="leave">Izađi</button></div>`;
}

// ---------- pravila ----------
$('rulesIn').innerHTML = `<h2>Kako se igra</h2>
<p>Svaki igrač ima <b>Kisik</b> (kreće od 0) i <b>Cilj</b> (kreće od 100) na zajedničkoj traci. Igra staje kad nečiji Kisik dosegne njegov Cilj; ostali tada imaju još jedan krug. Pobjeđuje najveći razmak (kisik − cilj).</p>
<h3>Krug</h3><ol><li>Rasporedi tri svoje akcije na polja 1, 2, 3 i potvrdi.</li><li>Kad su svi spremni, polja se rješavaju redom: prvo polje 1, pa 2, pa 3.</li><li>Na kraju svaka biljka daje kisik. Biljka s dvije kopije daje više po komadu.</li></ol>
<h3>Botaničari</h3><p>Dobijaš ih njegovanjem bašte. Sadnja ih košta (klasa I: 2, klasa II: 4). Ostatak sam rasporediš: svaki botaničar pomjera tvoj Cilj za 1 unazad.</p>
<h3>Tokeni unapređenja</h3><p>Dobijaš ih kad Kisik pređe 10, 20, 30, 40, 60, 70, 80 i 90, i kad Cilj padne na 90, 80, 70 i 60. Growth daje svim biljkama +1 kisik. Evolution daje 3 botaničara za svaku posađenu biljku klase II.</p>
<h3>Ciljevi</h3><p>Prvi put kad skupiš 3 iste boje, ili sve tri boje, ili 8 biljaka, tvoj Cilj se sam pomjera unazad. Ostalima se ne mijenja.</p>
<div class="row c"><button class="big" data-act="closeRules">Razumijem</button></div>`;

// ---------- događaji ----------
document.addEventListener('click', e => {
  const pc = e.target.closest('.pc.pick');
  if (pc && S && S.pend) return pickCard(+pc.dataset.u);
  const b = e.target.closest('[data-act]'); if (!b) return;
  const a = b.dataset.act, name = $('name').value.trim();
  if (a === 'create') tx({ t: 'create', name });
  else if (a === 'join') tx({ t: 'join', name, code: $('code').value });
  else if (a === 'copy') { navigator.clipboard && navigator.clipboard.writeText(`${location.origin}/?r=${S.code}`); toast('Link je kopiran.'); }
  else if (a === 'start') tx({ t: 'start' });
  else if (a === 'leave') { if (S.phase === 'lobby' || S.phase === 'over' || confirm('Izaći iz partije?')) tx({ t: 'leave' }); }
  else if (a === 'again') tx({ t: 'again' });
  else if (a === 'rules') $('rulesM').classList.remove('hidden');
  else if (a === 'closeRules') $('rulesM').classList.add('hidden');
  else if (a === 'mv') { const i = +b.dataset.i; swap(i, i + +b.dataset.d); }
  else if (a === 'ready') { tx({ t: 'plan', order: LP }); }
  else if (a === 'unready') tx({ t: 'unready' });
  else if (a === 'plant') { tx({ t: 'plant', ids: SEL }); SEL = []; }
  else if (a === 'skip') tx({ t: 'skip' });
  else if (a === 'discard') { tx({ t: 'discard', id: SEL[0] }); SEL = []; }
  else if (a === 'goal') tx({ t: 'goal', n: +b.dataset.n });
  else if (a === 'tok') tx({ t: 'tok', to: b.dataset.to });
});
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.pc.pick')) { e.preventDefault(); pickCard(+e.target.dataset.u); } });
function pickCard(u) {
  const P = S.pend, c = S.hand.find(x => x.u === u); if (!c) return;
  if (SEL.includes(u)) SEL = SEL.filter(x => x !== u);
  else if (P.t === 'discard' || P.l === 2) SEL = [u];
  else {
    const k = sp(c).k, ks = SEL.map(x => sp(S.hand.find(h => h.u === x)).k);
    SEL = (k === 2 || ks.includes(2) || ks.length >= 2) ? [u] : [...SEL, u];
  }
  render();
}
$('rulesM').addEventListener('click', e => { if (e.target.id === 'rulesM') $('rulesM').classList.add('hidden'); });
const q = new URLSearchParams(location.search).get('r'); if (q) $('code').value = q.toUpperCase();
connect(); show('home');
