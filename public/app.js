'use strict';
// Posljednja bašta — sučelje. Pravila i mreža su na serveru; ovdje se samo prikazuje stanje i šalju igračeve odluke.
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const RM = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
const PC = ['#ff7ac8', '#69b4ff', '#ffb347', '#f3efe4'];
// Zadane vrijednosti važe samo ako stari server ne pošalje konstante u 'hi' poruci.
const DEF = { oxMil: [10, 20, 30, 40, 60, 70, 80, 90], goalMil: [90, 80, 70, 60], tend: [2, 4, 6], draw: [1, 1, 2], discard: [1, 0, 1], cost: { 1: 2, 2: 4 } };
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } },
  del(k) { try { localStorage.removeItem(k); } catch { } },
};
const ACT = {
  plant: { n: 'Postavljanje biljaka', ic: 'plant' },
  draw: { n: 'Izvlačenje biljaka', ic: 'draw' },
  tend: { n: 'Njegovanje bašte', ic: 'tend' },
};

let ws, HI = null, S = null, online = false;
let LP = ['tend', 'plant', 'draw'];      // lokalni (još nepotvrđeni) raspored akcija
let SEL = [];                            // odabrane karte iz ruke
let dragging = false, dirtyPrev, hasDirty = false;
let tab = 'plan', tabKey = '', seenU = null;

const H = k => (HI && HI[k]) || DEF[k];
const sg = n => n > 0 ? '+' + n : n < 0 ? '−' + Math.abs(n) : '0';


// ---------- zvuk (WebAudio, bez fajlova) ----------
const SFX = (() => {
  let ac = null, on = store.get('pbsnd') !== 0;
  const ctx = () => { if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { } } if (ac && ac.state === 'suspended') ac.resume(); return ac; };
  const tone = (f, t0, d, type = 'sine', v = .12, f2) => {
    const c = ctx(); if (!c || !on) return; const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + t0;
    o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + .02); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + d + .05);
  };
  return {
    plant() { tone(180, 0, .25, 'triangle', .14, 90); tone(330, .25, .2, 'sine', .1, 520); tone(660, .42, .35, 'sine', .08); },
    rare() { this.plant(); [523, 659, 784, 1047].forEach((f, i) => tone(f, .5 + i * .09, .5, 'sine', .09)); },
    oxy() { tone(740, 0, .18, 'sine', .08); tone(988, .1, .3, 'sine', .08); },
    token() { [660, 880, 1320].forEach((f, i) => tone(f, i * .07, .25, 'triangle', .08)); },
    up() { tone(300, 0, .3, 'sawtooth', .05, 600); tone(600, .25, .35, 'sine', .09); },
    win() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * .12, .6, 'sine', .1)); },
    lose() { [392, 330, 262].forEach((f, i) => tone(f, i * .18, .5, 'triangle', .09)); },
    get on() { return on; }, toggle() { on = !on; store.set('pbsnd', on ? 1 : 0); if (on) this.oxy(); return on; },
    unlock: ctx,
  };
})();
document.addEventListener('pointerdown', () => SFX.unlock(), { once: true });

// ---------- sadnja: kartica leti iz ruke, zemlja zasvijetli, korijenje, polen ----------
const PCOL = { r: '#ff6b8b', b: '#6aa6ff', y: '#ffd04a', k: '#b58aff', w: '#ffffff' };
function pollen(el, col, n = 14) {
  if (RM.matches || !el || !el.animate) return;
  const r = el.getBoundingClientRect(); if (!r.width) return;
  for (let i = 0; i < n; i++) {
    const d = document.createElement('i'); d.className = 'pol'; d.style.background = col;
    d.style.left = r.left + r.width / 2 + 'px'; d.style.top = r.top + r.height * .55 + 'px'; $('fly').appendChild(d);
    const a = Math.random() * 6.283, s = 30 + Math.random() * 60;
    d.animate([{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: `translate(${Math.cos(a) * s}px,${Math.sin(a) * s - 40}px) scale(.2)`, opacity: 0 }],
      { duration: 700 + Math.random() * 400, easing: 'cubic-bezier(.2,.7,.3,1)' }).onfinish = () => d.remove();
  }
}
function plantFx(id) {
  const s = HI.sp[id], el = [...document.querySelectorAll('#gardenP .pc.sprout')].find(e => e.querySelector(`[data-id="${id}"]`)) || document.querySelector('#gardenP .pc.sprout');
  const rare = s.k === 2; rare ? SFX.rare() : SFX.plant();
  if (!el) return;
  el.classList.add(rare ? 'sprout2' : 'sprout1');
  const from = $('handP').getBoundingClientRect(), to = el.getBoundingClientRect();
  if (!RM.matches && el.animate && from.width && to.width) {
    const g = document.createElement('img'); g.className = 'ghost-card'; g.src = `images/${id}.webp`; g.style.left = from.left + from.width / 2 - 30 + 'px'; g.style.top = from.top + 10 + 'px'; $('fly').appendChild(g);
    const dx = to.left + to.width / 2 - from.left - from.width / 2, dy = to.top + to.height / 2 - from.top - 10 - 40;
    g.animate([{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: 'translate(0,-34px) scale(1.4)', opacity: 1, offset: .25 }, { transform: `translate(${dx}px,${dy}px) scale(.8)`, opacity: .9, offset: 1 }], { duration: rare ? 1000 : 750, easing: 'cubic-bezier(.3,.7,.3,1)' }).onfinish = () => g.remove();
    el.style.setProperty('--hold', (rare ? 900 : 650) + 'ms');
  }
  setTimeout(() => pollen(el, PCOL[s.c], rare ? 26 : 12), RM.matches ? 0 : (rare ? 900 : 650));
}

// ---------- botanički dnevnik (localStorage, bez prijave) ----------
const JR = () => Object.assign({ seen: {}, games: 0, wins: 0, best: null }, store.get('pbj') || {});
function jrPlanted(ids) { const j = JR(); ids.forEach(i => j.seen[i] = (j.seen[i] || 0) + 1); store.set('pbj', j); }
function journalHTML() {
  const j = JR(), sp = Object.values(HI.sp), got = sp.filter(s => j.seen[s.id]).length;
  return `<h2 id="modalTitle">Botanički dnevnik</h2><p class="muted">Otkriveno ${got} / ${sp.length} biljaka · partija: ${j.games} · pobjeda: ${j.wins}${j.best != null ? ` · najbolji razmak: ${sg(j.best)}` : ''}</p>
  <div class="jr">${sp.map(s => j.seen[s.id] ? `<div class="jc c-${s.c}"><span class="artw"><img class="art-img" src="images/${s.id}.webp" alt=""></span><b>${esc(s.n)}</b><small>${esc(s.f)}</small><em>posađena ×${j.seen[s.id]}</em></div>` : `<div class="jc lock"><span class="artw"><img class="art-img" src="images/${s.id}.webp" alt=""></span><b>???</b><small>Posadi je da otkriješ</small></div>`).join('')}</div>${closeBtn}`;
}
function loseTip(me, win) {
  const g = me.garden.map(u => HI.sp[u.s]), c2 = g.filter(s => s.k === 2).length, ids = g.map(s => s.id), dup = ids.length - new Set(ids).size;
  if (me.pool >= 2) return `Na kraju si imao ${me.pool} neiskorištenih botaničara. Probaj ih ranije potrošiti na Cilj ili sadnju.`;
  if (!c2) return 'Nisi posadio nijednu biljku klase II. Probaj štedjeti botaničare za polje 3.';
  if (!dup) return 'Svaka biljka u tvojoj bašti je bila jedinstvena. Drugi primjerak iste biljke daje bonus kisika.';
  if (!me.g && !me.e) return 'Nisi uložio nijedan token unapređenja. Growth daje kisik svakoj biljci, Evolution botaničare za klasu II.';
  return `${win.name} je bio ispred za ${win.gap - (me.ox - me.goal)}. Probaj drugačiji redoslijed akcija na poljima 1, 2 i 3.`;
}
let jrDone = null;

// ---------- veza ----------
function connect() {
  const sock = ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host);
  sock.onopen = () => {
    online = true; conn();
    const s = store.get('pb'); if (s && s.code && s.token) tx({ t: 're', code: s.code, token: s.token });
  };
  sock.onmessage = e => {
    let m; try { m = JSON.parse(e.data); } catch { return; }
    if (m.t === 'hi') { HI = m; $('heroArt').innerHTML = plantArt(HI.sp.k1); render(null); }
    else if (m.t === 'st') onState(m);
    else if (m.t === 'err') { toast(m.m); if (!S) $('homeErr').textContent = m.m; }
    else if (m.t === 'left') { S = null; SEL = []; seenU = null; store.del('pb'); render(null); }
  };
  sock.onclose = () => { if (sock !== ws) return; online = false; conn(); setTimeout(connect, 1500); };
  sock.onerror = () => { try { sock.close(); } catch { } };
}
function conn() { $('conn').classList.toggle('hidden', online); }
function tx(o) {
  if (ws && ws.readyState === 1) { ws.send(JSON.stringify(o)); return true; }
  toast('Nema veze sa serverom. Pokušavam ponovo…'); return false;
}
function toast(t) {
  const el = $('toast'); el.textContent = t; el.classList.add('on');
  clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('on'), 3000);
}
function onState(m) {
  const prev = S; S = m;
  store.set('pb', { code: m.code, token: m.token });
  SEL = SEL.filter(u => S.hand.some(c => c.u === u));
  if (dragging) { if (!hasDirty) { hasDirty = true; dirtyPrev = prev; } return; }   // ne diraj DOM usred povlačenja
  render(prev);
}
function flush() { if (hasDirty) { hasDirty = false; const p = dirtyPrev; dirtyPrev = null; render(p); } }

// ---------- pomoćno ----------
const me = () => S.players.find(p => p.id === S.me);
const live = () => S.players.filter(p => !p.done);
const col = p => PC[p.idx % 4];
const cntOf = p => { const c = {}; p.garden.forEach(u => c[u.s] = (c[u.s] || 0) + 1); return c; };
const perPlant = (s, n, g) => s.o[Math.min(n, 2) - 1] + g;                      // kisik po biljci kad imaš n primjeraka
function prod(p) { const c = cntOf(p); let o = 0; for (const k in c) o += c[k] * perPlant(HI.sp[k], c[k], p.g); return o; }
function gainOne(p, id, c) {                                                      // koliko kisika dodaje još jedan primjerak
  const s = HI.sp[id]; if (s.fx) return 0; const n = c[id] || 0;
  return (n + 1) * perPlant(s, n + 1, p.g) - (n ? n * perPlant(s, n, p.g) : 0);
}
function show(id) {
  ['home', 'lobby', 'game'].forEach(x => $(x).classList.toggle('hidden', x !== id));
  document.body.classList.toggle('ingame', id === 'game');
}
function setHTML(el, html) {
  if (el._h === html) return false;
  const a = document.activeElement, fk = a && el.contains(a) && a.dataset ? a.dataset.fk : null;
  el.innerHTML = html; el._h = html;
  if (fk) { const n = el.querySelector(`[data-fk="${fk}"]`); if (n && !n.disabled) n.focus({ preventScroll: true }); }
  return true;
}
const names = list => list.map(p => esc(p.name)).join(', ');
const nextOx = m => H('oxMil').find(t => m.ox < t);
const nextGoal = m => H('goalMil').find(t => m.goal > t);

// ---------- render ----------
function render(prev) {
  if (!HI) return;
  if (!S || !me()) { S = null; show('home'); closeModal(); $('over').classList.add('hidden'); return; }
  if (S.phase === 'lobby') { seenU = null; closeModal(); $('over').classList.add('hidden'); return renderLobby(); }
  show('game'); renderGame(prev);
}
function renderLobby() {
  show('lobby'); $('roomCode').textContent = S.code;
  $('lobbyList').innerHTML = S.players.map(p => `<li style="--c:${col(p)}"><i class="dot"></i><b>${esc(p.name)}</b><span class="muted">${p.id === S.host ? 'domaćin' : ''}${p.id === S.me ? ' · ti' : ''}${!p.on ? ' · offline' : ''}</span></li>`).join('');
  const host = S.host === S.me;
  $('startBtn').classList.toggle('hidden', !host);
  $('lobbyHint').textContent = S.players.length < 2 ? 'Čekamo još bar jednog igrača (2–4).' : host ? 'Možete početi.' : 'Čekamo da domaćin pokrene igru.';
  $('startBtn').disabled = S.players.length < 2;
}
function renderGame(prev) {
  const m = me();
  if (m.plan && !dragging) LP = m.plan.slice();
  renderTop(m); renderTrack(m); renderCtx(m); renderPlan(m); renderHand(m); renderGarden(m); renderDock(m); renderTabs(m); renderOver();
  animateDiff(prev, m);
}

function renderTop(m) {
  const L = live();
  $('gcode').textContent = S.code;
  $('phase').textContent = S.phase === 'plan' ? `Krug ${S.round} · planiranje ${L.filter(p => p.ready).length}/${L.length}`
    : S.phase === 'resolve' ? `Krug ${S.round} · polje ${S.step}/3` : 'Kraj igre';
  let t = '', c = '';
  if (S.phase !== 'over') {
    if (S.lastRound && S.round >= S.lastRound) { t = 'Zadnji krug'; c = 'last'; }
    else if (S.lastRound) { t = 'Neko je na cilju — još jedan krug'; c = 'last'; }
    else if (!m.done && m.ox >= m.goal) { t = 'Tvoj kisik je na cilju — kraj za tebe na kraju kruga'; c = 'ok'; }
  }
  const p = $('pill'); p.textContent = t; p.className = 'pill ' + c + (t ? '' : ' hidden');
}

// ----- zajednička traka (DOM se gradi jednom, zatim samo pomjera markere da kliznu) -----
function renderTrack(m) {
  const el = $('track'), OX = H('oxMil'), GM = H('goalMil');
  const sig = S.players.map(p => p.id + ':' + p.idx).join() + '|' + S.me;
  if (el._sig !== sig) {
    el._sig = sig;
    let ticks = '', grid = '', stars = '';
    for (let v = 0; v <= 100; v += 10) { ticks += `<span style="left:${v}%">${v}</span>`; grid += `<i style="left:${v}%"></i>`; }
    [...new Set([...OX, ...GM])].sort((a, b) => a - b).forEach(t => {
      const why = [OX.includes(t) ? `kisik prijeđe ${t}` : '', GM.includes(t) ? `Cilj padne na ${t}` : ''].filter(Boolean).join(' / ');
      stars += `<span class="star" data-t="${t}" style="left:${t}%" title="Token unapređenja: ${why}">${ICON.tok}</span>`;
    });
    const lanes = S.players.map(p => `<div class="tk-row lane" data-pid="${p.id}" style="--c:${col(p)}">
      <div class="lb"><div class="l1"><i class="dot"></i><b class="nm">${esc(p.name)}</b>${p.id === S.me ? '<em class="you">ti</em>' : ''}<em class="st"></em></div>
        <div class="l2"><span class="v ox" title="Kisik">${ICON.ox}<b class="vo"></b></span><span class="v gl" title="Cilj">${ICON.goal}<b class="vg"></b></span><span class="gp" title="Razmak = kisik − cilj. Pobjeđuje najveći razmak."><small>razmak</small><b class="vd"></b></span></div></div>
      <div class="plot">${grid}<div class="band"></div><b class="mk ox"></b><b class="mk gl"></b></div></div>`).join('');
    el.innerHTML = `<p class="sr" id="trSum"></p>
      <div class="tk-row tk-legend"><div class="lb"><span class="lg"><span class="sw ox">${ICON.ox}</span>Kisik</span><span class="lg"><span class="sw gl">${ICON.goal}</span>Cilj</span></div>
        <div class="plot"><div class="stars">${stars}</div><div class="ticks">${ticks}</div></div></div>${lanes}`;
  }
  const nx = nextOx(m), ng = nextGoal(m), sum = [];
  el.querySelectorAll('.star').forEach(s => {
    const t = +s.dataset.t; s.classList.toggle('nx', t === nx || t === ng);
    s.classList.toggle('got', !(t === nx || t === ng) && (OX.includes(t) ? m.ox >= t : true) && (GM.includes(t) ? m.goal <= t : true));
  });
  S.players.forEach(p => {
    const lane = el.querySelector(`.lane[data-pid="${p.id}"]`); if (!lane) return;
    const gap = p.ox - p.goal;
    lane.classList.toggle('done', p.done); lane.classList.toggle('offline', !p.on);
    const b = lane.querySelector('.band'); b.style.left = Math.min(p.ox, p.goal) + '%'; b.style.width = Math.abs(p.goal - p.ox) + '%'; b.classList.toggle('hit', p.ox >= p.goal);
    const mo = lane.querySelector('.mk.ox'), mg = lane.querySelector('.mk.gl');
    mo.style.left = p.ox + '%'; mg.style.left = p.goal + '%'; mo.title = `${p.name}: kisik ${p.ox}`; mg.title = `${p.name}: cilj ${p.goal}`;
    lane.querySelector('.vo').textContent = p.ox; lane.querySelector('.vg').textContent = p.goal;
    const vd = lane.querySelector('.vd'); vd.textContent = sg(gap); vd.classList.toggle('pos', gap >= 0);
    lane.querySelector('.st').textContent = p.done ? 'na cilju' : !p.on ? 'offline' : S.phase === 'plan' ? (p.ready ? 'spreman' : 'planira') : p.busy ? 'bira' : '';
    lane.querySelector('.st').className = 'st' + (p.ready && S.phase === 'plan' ? ' ok' : '') + (p.done ? ' ok' : '') + (!p.on ? ' warn' : '');
    sum.push(`${p.name}: kisik ${p.ox}, cilj ${p.goal}, razmak ${gap}`);
  });
  $('trSum').textContent = sum.join('. ');
}

// ----- kontekstualna traka: uvijek kaže šta je sljedeći korak -----
const selCost = () => SEL.reduce((a, u) => { const c = S.hand.find(h => h.u === u); return a + (c ? H('cost')[HI.sp[c.s].k] : 0); }, 0);
function ctxState(m) {
  const P = S.pend, r = { tone: 'wait', t: '', s: '', b: [] };
  if (S.phase === 'over') { r.t = 'Igra je završena'; return r; }
  if (m.done) {
    r.t = 'Dosegao si cilj';
    r.s = S.lastRound && S.round >= S.lastRound ? 'Čekaš da ostali završe zadnji krug.' : `Ostali igraju još jedan krug. Tvoj razmak: ${sg(m.ox - m.goal)}.`;
    return r;
  }
  if (P && P.t === 'discard') {
    r.tone = 'act'; r.t = 'Baci 1 kartu iz ruke';
    r.s = SEL.length ? `Bacaš: ${esc(HI.sp[S.hand.find(c => c.u === SEL[0]).s].n)}` : 'Klikni kartu koju ti ne treba.';
    r.b = [{ act: 'discard', label: 'Baci odabranu', primary: 1, dis: SEL.length !== 1 }];
  } else if (P && P.t === 'plant') {
    const cost = selCost(), C = H('cost');
    r.tone = 'act'; r.t = `Polje ${P.l}: posadi ${P.l === 2 ? '1 biljku klase I' : '2× klasa I ili 1× klasa II'}`;
    r.s = !SEL.length ? `Odaberi iz ruke · klasa I košta ${C[1]}, klasa II ${C[2]} botaničara.`
      : cost > m.pool ? `<span class="bad">Treba ${cost} botaničara, imaš ${m.pool}.</span>` : `Cijena ${cost} od ${m.pool} botaničara.`;
    r.b = [{ act: 'plant', label: SEL.length ? `Posadi (−${cost})` : 'Posadi', primary: 1, dis: !SEL.length || cost > m.pool }, { act: 'skip', label: 'Odustani' }];
  } else if (S.phase === 'plan') {
    const wait = live().filter(p => !p.ready && p.id !== m.id);
    if (!m.ready) {
      r.tone = 'act'; r.t = 'Poredaj akcije na polja 1–3';
      r.s = 'Povuci kartice ili koristi strelice. Polja se rješavaju redom 1 → 2 → 3.' + (m.free ? ' Imaš slobodan token — uloži ga desno.' : '');
      r.b = [{ act: 'ready', label: 'Potvrdi plan', primary: 1 }];
    } else {
      r.t = wait.length ? `Plan potvrđen. Čekaš: ${names(wait)}` : 'Plan potvrđen';
      r.s = 'Dok čekaš možeš potrošiti botaničare ili tokene.';
      r.b = [{ act: 'unready', label: 'Promijeni plan' }];
    }
  } else {
    const busy = S.players.filter(p => p.busy && p.id !== m.id);
    r.t = busy.length ? `Čekaš: ${names(busy)} (bira)` : `Rješava se polje ${S.step}…`;
    const k = m.plan && m.plan[S.step - 1]; r.s = k ? `Tvoja akcija na polju ${S.step}: ${ACT[k].n}` : '';
  }
  return r;
}
function renderCtx(m) {
  const c = ctxState(m);
  const ic = c.tone === 'act' ? '<i class="pulse"></i>' : '<i class="waitd"><b></b><b></b><b></b></i>';
  const btns = c.b.map(b => `<button class="${b.primary ? 'big' : 'ghost'}" data-act="${b.act}" data-fk="cx-${b.act}" ${b.dis ? 'disabled' : ''}>${b.label}</button>`).join('');
  setHTML($('ctx'), `<div class="ctx-in ${c.tone}"><div class="ctx-ic" aria-hidden="true">${ic}</div><div class="ctx-t"><b>${c.t}</b><span>${c.s}</span></div><div class="ctx-b">${btns}</div></div>`);
}

// ----- akcione kartice na poljima -----
function rewardHTML(k, i) {
  if (k === 'tend') return `<b class="rw">+${H('tend')[i]}</b> ${ICON.bot} botaničara`;
  if (k === 'draw') { const d = H('draw')[i], x = H('discard')[i]; return `Vuci <b class="rw">${d}</b> ${d === 1 ? 'kartu' : 'karte'}` + (x ? `, baci <b class="rw">${x}</b>` : ''); }
  return ['Ništa se ne sadi', 'Posadi <b class="rw">1</b> biljku klase I', 'Posadi <b class="rw">2×</b> klasa I ili <b class="rw">1×</b> klasa II'][i];
}
function shortReward(k, j) {
  if (k === 'tend') return '+' + H('tend')[j];
  if (k === 'draw') { const d = H('draw')[j], x = H('discard')[j]; return `vuci ${d}` + (x ? `, baci ${x}` : ''); }
  return ['—', '1× I', '2× I ili 1× II'][j];
}
function renderPlan(m) {
  const edit = S.phase === 'plan' && !m.ready && !m.done, order = m.plan || LP;
  let h = '<div class="fields">';
  for (let i = 0; i < 3; i++) {
    const k = order[i], cur = S.phase === 'resolve' && S.step === i + 1, past = S.phase === 'resolve' && S.step > i + 1;
    const strip = [0, 1, 2].map(j => `<span class="${j === i ? 'on' : ''}"><i>${j + 1}</i>${shortReward(k, j)}</span>`).join('');
    h += `<div class="slot ${cur ? 'cur' : ''} ${past ? 'past' : ''}" data-slot="${i}">
      <div class="sh"><span class="sn">Polje ${i + 1}</span>${past ? `<span class="ok">${ICON.check}gotovo</span>` : ''}${edit ? `<span class="mvb">
        <button data-act="mv" data-i="${i}" data-d="-1" data-fk="mvl${i}" aria-label="Pomjeri akciju ${ACT[k].n} ulijevo" ${i === 0 ? 'disabled' : ''}>◀</button>
        <button data-act="mv" data-i="${i}" data-d="1" data-fk="mvr${i}" aria-label="Pomjeri akciju ${ACT[k].n} udesno" ${i === 2 ? 'disabled' : ''}>▶</button></span>` : ''}</div>
      <div class="ac a-${k} ${edit ? 'drag' : ''}" data-k="${k}" data-i="${i}" ${edit ? `tabindex="0" data-fk="ac-${k}" role="group" aria-label="${ACT[k].n}, polje ${i + 1}. Strelice lijevo i desno mijenjaju polje."` : ''}>
        <div class="ac-h">${ICON[ACT[k].ic]}<b>${ACT[k].n}</b></div>
        <div class="ac-r">${rewardHTML(k, i)}</div>
        <div class="ac-s" aria-hidden="true">${strip}</div>
      </div></div>`;
  }
  setHTML($('plan'), h + '</div>' + (m.done ? '<p class="muted center donep">Dosegao si cilj — gledaš ostale.</p>' : ''));
  if (edit) document.querySelectorAll('#plan .ac.drag').forEach(dragInit);
}
function dragInit(card) {
  const idx = +card.dataset.i;
  card.onkeydown = e => {
    if (e.key === 'ArrowLeft' && idx > 0) { e.preventDefault(); swap(idx, idx - 1); }
    else if (e.key === 'ArrowRight' && idx < 2) { e.preventDefault(); swap(idx, idx + 1); }
  };
  card.onpointerdown = e => {
    if (e.button > 0 || e.target.closest('button')) return;
    const sx = e.clientX, sy = e.clientY; let moved = false;
    const slots = [...document.querySelectorAll('#plan .slot')];
    const at = x => slots.findIndex(s => { const r = s.getBoundingClientRect(); return x >= r.left && x <= r.right; });
    try { card.setPointerCapture(e.pointerId); } catch { }
    card.onpointermove = v => {
      const dx = v.clientX - sx, dy = v.clientY - sy;
      if (!moved && Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      if (!moved) { moved = true; dragging = true; card.classList.add('lift'); }
      card.style.transform = `translate(${dx}px,${dy * .3}px) rotate(${Math.max(-8, Math.min(8, dx / 40))}deg)`;
      const t = at(v.clientX); slots.forEach((s, i) => s.classList.toggle('tgt', i === t && i !== idx));
    };
    const end = v => {
      card.onpointermove = card.onpointerup = card.onpointercancel = null;
      try { card.releasePointerCapture(e.pointerId); } catch { }
      slots.forEach(s => s.classList.remove('tgt')); card.style.transform = ''; card.classList.remove('lift');
      const t = at(v.clientX), ok = moved && v.type === 'pointerup' && t >= 0 && t !== idx;
      dragging = false;
      if (ok) swap(idx, t); else flush();
    };
    card.onpointerup = card.onpointercancel = end;
  };
}
function swap(a, b) { [LP[a], LP[b]] = [LP[b], LP[a]]; hasDirty = false; dirtyPrev = null; render(null); }

// ----- biljke: jasan prikaz "koliko daje" -----
function yieldRows(s, act, g) {
  if (s.fx) return `<span class="fxr">Pri sadnji: <b>${esc(s.fx)}</b></span>`;
  return `<span class="yr ${act === 1 ? 'on' : ''}"><span>1 komad</span><b>${s.o[0] + g}${ICON.ox}</b></span>
    <span class="yr ${act === 2 ? 'on' : ''}"><span>2+ komada</span><b>${s.o[1] + g}${ICON.ox}</b><small>po komadu</small></span>`;
}
function handCard(c, m, cnt, P) {
  const s = HI.sp[c.s], C = H('cost'), owned = cnt[c.s] || 0, g = m.g, gain = gainOne(m, c.s, cnt);
  const pick = !!P, dim = P && P.t === 'plant' && ((P.l === 2 && s.k !== 1) || C[s.k] > m.pool);
  const sel = SEL.includes(c.u), bonus = owned === 1 && !s.fx && s.o[1] > s.o[0];
  const tag = pick && !dim ? 'button' : 'div';
  const foot = s.fx ? '' : `<span class="gain">+${gain}${ICON.ox}<small>kisika po krugu</small></span>`;
  const rib = owned && !s.fx ? `<span class="rib ${bonus ? 'bonus' : ''}">${bonus ? 'Drugi komad = bonus!' : `u bašti ×${owned}`}</span>` : '';
  return `<${tag} class="pc c-${s.c} ${pick && !dim ? 'pick' : ''} ${dim ? 'dim' : ''} ${sel ? 'sel' : ''}" ${tag === 'button' ? `type="button" data-act="card" data-u="${c.u}" data-fk="h${c.u}" aria-pressed="${sel}"` : dim ? 'aria-disabled="true"' : ''}>
    <span class="pc-t"><span class="cls" title="Klasa ${s.k === 1 ? 'I' : 'II'}">${s.k === 1 ? 'I' : 'II'}</span><span class="cost" title="Cijena sadnje u botaničarima">${ICON.bot}${C[s.k]}</span></span>
    ${plantArt(s)}<b class="pn">${esc(s.n)}</b>${yieldRows(s, owned + 1 >= 2 ? 2 : 1, g)}${foot}${rib}</${tag}>`;
}
function renderHand(m) {
  const P = S.pend, cnt = cntOf(m), el = $('handP');
  el.classList.toggle('want', !!P);
  const cards = S.hand.map(c => handCard(c, m, cnt, P)).join('') || '<p class="muted empty">Ruka je prazna. Akcija „Izvlačenje biljaka“ vuče nove karte.</p>';
  setHTML(el, `<div class="ph"><h2>Ruka <span class="cn">${S.hand.length}</span></h2><span class="muted">špil: ${S.deck}</span></div>
    <div class="cards" role="group" aria-label="Karte u ruci">${cards}</div>`);
}
function renderGarden(m) {
  const cnt = cntOf(m), el = $('gardenP'), ids = Object.keys(cnt), p = prod(m);
  const fresh = new Set(); m.garden.forEach(u => { if (seenU && !seenU.has(u.u)) fresh.add(u.s); });
  const cards = ids.map(id => {
    const s = HI.sp[id], n = cnt[id], per = perPlant(s, n, m.g), gain = gainOne(m, id, cnt), bonus = n === 1 && !s.fx && s.o[1] > s.o[0];
    const foot = s.fx ? '' : `<span class="tot">daje <b>${n * per}</b>${ICON.ox}</span><span class="nxt ${bonus ? 'bonus' : ''}">${bonus ? `Fali još 1 komad do bonusa: +${gain}` : `još 1 komad: +${gain}`}</span>`;
    return `<div class="pc c-${s.c} g ${fresh.has(id) ? 'sprout' : ''}"><span class="pc-t"><span class="cls">${s.k === 1 ? 'I' : 'II'}</span><span class="cnt" title="Primjeraka u bašti">×${n}</span></span>
      ${plantArt(s)}<b class="pn">${esc(s.n)}</b>${yieldRows(s, n >= 2 ? 2 : 1, m.g)}${foot}</div>`;
  }).join('') || '<p class="muted empty">Bašta je pusta. Sadi biljke da dobiješ kisik.</p>';
  const C = { r: 0, b: 0, y: 0 }; m.garden.forEach(u => { const k = HI.sp[u.s].c; if (k in C) C[k]++; });
  const pr = { red3: [C.r, 3], blue3: [C.b, 3], yel3: [C.y, 3], rby: [(C.r > 0) + (C.b > 0) + (C.y > 0), 3], p8: [m.garden.length, 8] };
  const goals = HI.goals.map(g => { const [a, t] = pr[g.id], done = m.goals[g.id];
    return `<span class="gb ${done ? 'ok' : ''}" title="Prvi put kad ispuniš: Cilj −${g.v}">${done ? ICON.check : ''}${esc(g.t)} <b>${done ? '' : Math.min(a, t) + '/' + t}</b><em>${ICON.goal}−${g.v}</em></span>`; }).join('');
  setHTML(el, `<div class="ph"><h2>Moja bašta <span class="cn">${m.garden.length}</span></h2>
    <button class="eor" data-act="help" data-h="plants" title="Kisik koji dobijaš na kraju kruga. Klikni za objašnjenje biljaka." aria-label="Na kraju kruga dobijaš ${p} kisika. Objašnjenje biljaka."><span>Na kraju kruga</span><b>${sg(p)}${ICON.ox}</b><small>${m.ox} → ${Math.min(100, m.ox + p)}</small></button></div>
    <div class="cards">${cards}</div><div class="gbs"><span class="muted">Bonus za prvi put:</span>${goals}</div>`);
  seenU = new Set(m.garden.map(u => u.u));
}

// ----- dock: botaničari + unapređenja -----
function renderDock(m) {
  const lock = m.done || S.phase === 'over', n = m.garden.length, C = H('cost');
  const seeds = Array.from({ length: Math.min(m.pool, 12) }, () => `<span class="seed">${ICON.bot}</span>`).join('') + (m.pool > 12 ? `<span class="more">+${m.pool - 12}</span>` : '') || '<span class="muted">Nemaš botaničara. Njegovanje bašte ih daje.</span>';
  const gmil = H('goalMil');
  const spend = [1, 5, m.pool].map((x, i) => {
    const k = Math.min(x, m.pool), g2 = Math.max(0, m.goal - k), tk = gmil.filter(t => m.goal > t && g2 <= t).length;
    const dis = lock || m.pool < 1 || (i === 1 && m.pool < 5) || (i === 2 && m.pool < 1);
    return `<button class="sp" data-act="goal" data-n="${x}" data-fk="sp${i}" ${dis ? 'disabled' : ''}>${ICON.goal}<span>${i === 2 ? `Sve (−${m.pool})` : `Cilj −${x}`}</span><small>${dis ? '&nbsp;' : `${m.goal} → ${g2}${tk ? ` · +${tk}✦` : ''}`}</small></button>`;
  }).join('');
  const ng = nextGoal(m), nx = nextOx(m), no = S.pend && S.pend.t === 'plant';
  const nextLines = `${nx != null ? `<li>${ICON.ox}Kisik doseže <b>${nx}</b> <em>još ${nx - m.ox}</em></li>` : ''}${ng != null ? `<li>${ICON.goal}Cilj pada na <b>${ng}</b> <em>još ${m.goal - ng} botaničara</em></li>` : ''}`;
  const evo = m.e * 3;
  const html = `<section class="panel res bot"><div class="ph"><h2>${ICON.bot}Botaničari</h2><button class="help" data-act="help" data-h="bot" aria-label="Šta su botaničari i kako se troše?">?</button></div>
    <div class="stock" id="stock" role="img" aria-label="Zaliha: ${m.pool} botaničara"><div class="seeds">${seeds}</div><div class="bign">${m.pool}</div></div>
    <p class="hint">Sadnja (klasa I ${C[1]}, II ${C[2]}) ili <b>Cilj −1</b> po botaničaru:</p>
    ${no ? '<p class="note">Čeka te sadnja — ne troši sve na Cilj.</p>' : ''}
    <div class="spend" role="group" aria-label="Pomjeri svoj Cilj unazad">${spend}</div></section>
  <section class="panel res up"><div class="ph"><h2>${ICON.tok}Unapređenja</h2><button class="help" data-act="help" data-h="tok" aria-label="Kako se dobijaju tokeni i šta rade Growth i Evolution?">?</button></div>
    <div class="free ${m.free ? 'has' : ''}" id="tokBadge"><b>${m.free}</b><span>${m.free === 1 ? 'slobodan token' : 'slobodnih tokena'}</span></div>
    <div class="ups">
      <div class="u g" id="upG"><div class="uh">${ICON.growth}<b>Growth</b><span class="lv" title="Nivo">${m.g}</span></div>
        <p>Svaka tvoja biljka daje <b>+${m.g}</b> kisika.</p><p class="live">${n} ${n === 1 ? 'biljka' : 'biljaka'} → <b>${sg(m.g * n)}</b> po krugu</p>
        <button data-act="tok" data-to="g" data-fk="tg" ${m.free && !lock ? '' : 'disabled'}>Uloži token<small>→ +${m.g + 1} po biljci (${sg((m.g + 1) * n)})</small></button></div>
      <div class="u e" id="upE"><div class="uh">${ICON.evo}<b>Evolution</b><span class="lv" title="Nivo">${m.e}</span></div>
        <p>Kad posadiš biljku klase II: <b>+${evo}</b> botaničara.</p><p class="live">Svaki token dodaje <b>+3</b> po sadnji</p>
        <button data-act="tok" data-to="e" data-fk="te" ${m.free && !lock ? '' : 'disabled'}>Uloži token<small>→ +${evo + 3} po sadnji</small></button></div>
    </div>
    <p class="perm">Ulaganje je trajno.</p>
    <ul class="nextl"><li class="nh">Sljedeći token:</li>${nextLines || '<li class="muted">Sve sa trake je skupljeno.</li>'}</ul></section>`;
  setHTML($('dock'), html);
}

// ----- mobilni tabovi -----
function renderTabs(m) {
  const key = `${S.phase}|${S.round}|${S.step}|${S.pend ? S.pend.t + (S.pend.l || '') : ''}|${m.ready}`;
  if (key !== tabKey) { tabKey = key; tab = S.pend ? 'hand' : 'plan'; }
  $('game').dataset.tab = tab;
  const T = [['plan', 'Akcije', ''], ['hand', 'Ruka', S.hand.length], ['garden', 'Bašta', m.garden.length], ['res', 'Resursi', `${m.pool}${m.free ? ' ✦' + m.free : ''}`]];
  setHTML($('tabs'), T.map(([t, n, c]) => `<button data-act="tab" data-t="${t}" data-fk="tab-${t}" aria-pressed="${tab === t}" class="${tab === t ? 'on' : ''} ${t === 'hand' && S.pend ? 'need' : ''}">${n}${c !== '' ? ` <i>${c}</i>` : ''}</button>`).join(''));
}

function renderOver() {
  const o = $('over'), was = !o.classList.contains('hidden');
  o.classList.toggle('hidden', S.phase !== 'over'); if (S.phase !== 'over') return;
  const w = S.win;
  $('overIn').innerHTML = `<h2 id="overTitle">Bašta je procvjetala</h2><p class="win">${esc(w[0].name)} pobjeđuje!</p>
    <ol class="rank">${w.map(r => `<li style="--c:${PC[r.idx % 4]}"><i class="dot"></i><b>${esc(r.name)}</b><span>razmak ${sg(r.gap)}</span><small>${r.plants} biljaka</small></li>`).join('')}</ol>
    <p class="muted center">Razmak = kisik − cilj. Pobjeđuje najveći.</p>
    <div class="row c">${S.host === S.me ? '<button class="big" data-act="again">Nova partija</button>' : '<span class="muted">Domaćin pokreće novu partiju.</span>'}<button class="ghost" data-act="leave">Izađi</button></div>`;
  if (!was) {
    const me = S.players.find(x => x.id === S.me), mine = w.find(x => x.id === S.me), won = w[0].id === S.me;
    if (jrDone !== S.code + S.round) {
      jrDone = S.code + S.round; const j = JR(); j.games++; if (won) j.wins++; if (mine && (j.best == null || mine.gap > j.best)) j.best = mine.gap; store.set('pbj', j);
      won ? SFX.win() : SFX.lose();
      if (!won && me && mine) $('overIn').insertAdjacentHTML('beforeend', `<p class="tip">${loseTip(me, w[0])}</p>`);
    }
    const b = $('overIn').querySelector('button'); b && b.focus();
  }
}

// ---------- animacije koje objašnjavaju promjenu ----------
function floatAt(pid, kind, at, text) {
  const plot = document.querySelector(`.lane[data-pid="${pid}"] .plot`); if (!plot) return;
  const f = document.createElement('span'); f.className = 'fl ' + kind; f.style.left = at + '%'; f.textContent = text; plot.appendChild(f);
  setTimeout(() => f.remove(), 1700);
}
function flash(el) { if (!el) return; el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 1100); }
function fly(n, from, to) {
  if (RM.matches || !from || !to || !n) return;
  const a = from.getBoundingClientRect(), b = to.getBoundingClientRect(); if (!a.width || !b.width) return;
  const sx = a.left + a.width / 2, sy = a.top + a.height / 2, dx = b.left + b.width / 2 - sx, dy = b.top + b.height / 2 - sy;
  for (let i = 0; i < Math.min(n, 8); i++) {
    const d = document.createElement('i'); d.className = 'fly'; d.innerHTML = ICON.bot; d.style.left = sx - 11 + 'px'; d.style.top = sy - 11 + 'px'; $('fly').appendChild(d);
    if (!d.animate) { d.remove(); continue; }
    const an = d.animate([{ transform: 'translate(0,0) scale(.5)', opacity: 0 }, { opacity: 1, offset: .15 }, { transform: `translate(${dx}px,${dy}px) scale(1)`, opacity: 1, offset: .9 }, { transform: `translate(${dx}px,${dy}px) scale(.4)`, opacity: 0 }],
      { duration: 800, delay: i * 80, easing: 'cubic-bezier(.25,.7,.3,1)', fill: 'backwards' });
    an.onfinish = () => d.remove();
  }
}
function animateDiff(prev, m) {
  if (!prev || prev.phase === 'lobby' || RM.matches) return;
  const by = {}; prev.players.forEach(p => by[p.id] = p);
  S.players.forEach(p => {
    const o = by[p.id]; if (!o) return;
    if (p.ox > o.ox) floatAt(p.id, 'ox', p.ox, '+' + (p.ox - o.ox));
    if (p.goal < o.goal) floatAt(p.id, 'gl', p.goal, '−' + (o.goal - p.goal));
  });
  const o = by[m.id]; if (!o) return;
  const stock = $('stock');
  if (m.garden.length > o.garden.length) { const ng = m.garden.filter(u => !o.garden.some(x => x.u === u.u)); jrPlanted(ng.map(u => u.s)); setTimeout(() => plantFx(ng[ng.length - 1].s), 30); }
  else if (m.ox > o.ox) SFX.oxy();
  if (m.free > o.free) SFX.token(); if (m.g > o.g || m.e > o.e) SFX.up();
  if (m.pool > o.pool) { flash(stock); fly(m.pool - o.pool, m.garden.length > o.garden.length ? $('gardenP') : document.querySelector('.slot.cur') || $('plan'), stock); }
  else if (m.pool < o.pool) {
    const d = o.pool - m.pool, toGoal = Math.min(d, Math.max(0, o.goal - m.goal));
    if (toGoal) fly(toGoal, stock, document.querySelector(`.lane[data-pid="${m.id}"] .mk.gl`));
    if (d - toGoal) fly(d - toGoal, stock, $('gardenP'));
  }
  if (m.free > o.free) flash($('tokBadge'));
  if (m.g > o.g) flash($('upG')); if (m.e > o.e) flash($('upE'));
}

// ---------- modali ----------
let lastFocus = null;
function openModal(html) {
  lastFocus = document.activeElement; $('modalIn').innerHTML = html; $('modal').classList.remove('hidden');
  const f = $('modalIn').querySelector('[data-act="closeModal"]'); if (f) f.focus();
}
function closeModal() {
  if ($('modal').classList.contains('hidden')) return;
  $('modal').classList.add('hidden'); if (lastFocus && lastFocus.focus && document.contains(lastFocus)) lastFocus.focus();
}
const closeBtn = '<div class="row c"><button class="big" data-act="closeModal">Razumijem</button></div>';
function helpHTML(h) {
  const C = H('cost'), OX = H('oxMil'), GM = H('goalMil');
  if (h === 'rules') return `<h2 id="modalTitle">Kako se igra</h2>
    <p>Svaki igrač ima <b>Kisik</b> (kreće od 0) i <b>Cilj</b> (kreće od 100) na zajedničkoj traci. Igra staje kad nečiji Kisik dosegne njegov Cilj; ostali tada igraju još jedan krug. Pobjeđuje najveći <b>razmak</b> (kisik − cilj).</p>
    <h3>Krug</h3><ol><li>Rasporedi tri akcije na polja 1, 2, 3 i potvrdi plan.</li><li>Kad su svi spremni, polja se rješavaju redom 1 → 2 → 3.</li><li>Na kraju kruga svaka biljka daje kisik.</li></ol>
    <h3>Botaničari</h3><p>Dobijaš ih akcijom Njegovanje bašte (${H('tend').join('/')} po polju). Troše se na sadnju (klasa I = ${C[1]}, klasa II = ${C[2]}) ili pomjeraju tvoj Cilj: 1 botaničar = Cilj −1.</p>
    <h3>Biljke</h3><p>Prvi broj je kisik kad imaš 1 komad vrste, drugi je kisik <b>po komadu</b> kad imaš 2 ili više komada iste vrste.</p>
    <h3>Tokeni unapređenja</h3><p>Dobijaš ih kad Kisik pređe ${OX.join(', ')} i kad Cilj padne na ${GM.join(', ')}. Ulažu se trajno u Growth ili Evolution.</p>
    <h3>Bonus ciljevi</h3><p>Prvi put kad skupiš 3 iste boje, sve tri boje ili 8 biljaka, tvoj Cilj se sam pomjera unazad.</p>${closeBtn}`;
  if (h === 'bot') return `<h2 id="modalTitle">Botaničari</h2><p>Tvoja zaliha je prikazana desno. Dobijaš ih akcijom <b>Njegovanje bašte</b>: ${H('tend').map((x, i) => `+${x} na polju ${i + 1}`).join(', ')}. Evolution ih dodaje pri sadnji biljke klase II.</p>
    <p>Troše se na dva načina:</p><ul><li><b>Sadnja</b>: klasa I košta ${C[1]}, klasa II košta ${C[2]} (cijena je na kartici).</li><li><b>Cilj −1</b> po botaničaru (dugmad „Cilj −1“, „−5“, „Sve“). Što je Cilj niži, igra se završava brže.</li></ul>${closeBtn}`;
  if (h === 'plants') return `<h2 id="modalTitle">Kako čitati biljku</h2><p>Svaka biljka ima dva reda:</p>
    <ul><li><b>1 komad</b> — koliko kisika daje kad ti je to jedina biljka te vrste.</li><li><b>2+ komada</b> — koliko kisika daje <b>svaki komad</b> kad imaš dva ili više iste vrste.</li></ul>
    <p>Istaknuti red je onaj koji trenutno važi. Na kartici u ruci to je red koji bi važio nakon sadnje, a „+N“ je koliko kisika po krugu dobijaš tom sadnjom. Brojevi već uključuju tvoj Growth.</p>
    <p class="ex">Primjer: <i>Krvavi Trn</i> daje 1 kad ga imaš jednog, a 3 po komadu kad ih imaš dva. Drugi komad zato dodaje 5 (6 umjesto 1).</p>${closeBtn}`;
  const m = me();
  return `<h2 id="modalTitle">Tokeni unapređenja</h2><p>Dobijaš ih kad prijeđeš polje na traci (označeno ${ICON.tok}):</p>
    <p class="ms-l"><span>Kisik doseže:</span> ${OX.map(t => `<span class="ms ${m.ox >= t ? 'got' : ''}">${t}</span>`).join('')}</p>
    <p class="ms-l"><span>Cilj pada na:</span> ${GM.map(t => `<span class="ms ${m.goal <= t ? 'got' : ''}">${t}</span>`).join('')}</p>
    <p>Svaki token ulažeš <b>trajno</b> (ne može se vratiti) u jedno od dva unapređenja:</p>
    <ul><li><b>Growth</b>: svaka tvoja biljka daje +1 kisik po tokenu. <i>Growth 2 = svaka biljka +2; sa 5 biljaka to je +10 po krugu.</i></li>
    <li><b>Evolution</b>: kad posadiš biljku klase II dobiješ 3 botaničara po tokenu. <i>Evolution 2 = +6 botaničara po posađenoj biljci klase II.</i></li></ul>${closeBtn}`;
}

// ---------- događaji ----------
function pickCard(u) {
  const P = S.pend, c = S.hand.find(x => x.u === u); if (!c || !P) return;
  const s = HI.sp[c.s];
  if (SEL.includes(u)) SEL = SEL.filter(x => x !== u);
  else if (P.t === 'discard' || P.l === 2) SEL = [u];
  else {
    const ks = SEL.map(x => HI.sp[S.hand.find(h => h.u === x).s].k);
    SEL = (s.k === 2 || ks.includes(2) || ks.length >= 2) ? [u] : [...SEL, u];
  }
  render(null);
}
function copyText(t) {
  if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(t).then(() => true, () => false);
  const ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch { } ta.remove(); return Promise.resolve(ok);
}
function act(a, b) {
  const name = $('name').value.trim();
  if (a === 'create') { store.set('pbname', name); tx({ t: 'create', name }); }
  else if (a === 'join') { store.set('pbname', name); $('homeErr').textContent = ''; if (!$('code').value.trim()) { $('homeErr').textContent = 'Upiši kod sobe (4 slova).'; $('code').focus(); } else tx({ t: 'join', name, code: $('code').value }); }
  else if (a === 'copy') copyText(`${location.origin}/?r=${S.code}`).then(ok => toast(ok ? 'Link je kopiran.' : `Kod sobe: ${S.code}`));
  else if (a === 'start') tx({ t: 'start' });
  else if (a === 'leave') { if (S.phase === 'lobby' || S.phase === 'over') tx({ t: 'leave' }); else openModal('<h2 id="modalTitle">Izaći iz partije?</h2><p>Ako izađeš, napuštaš baštu i ne možeš se vratiti u ovu partiju.</p><div class="row c"><button class="big" data-act="leaveNow">Izađi</button><button class="ghost" data-act="closeModal">Ostani</button></div>'); }
  else if (a === 'leaveNow') { closeModal(); tx({ t: 'leave' }); }
  else if (a === 'again') tx({ t: 'again' });
  else if (a === 'rules') openModal(helpHTML('rules'));
  else if (a === 'journal') openModal(journalHTML());
  else if (a === 'help') openModal(helpHTML(b.dataset.h));
  else if (a === 'closeModal') closeModal();
  else if (a === 'tab') { tab = b.dataset.t; render(null); }
  else if (a === 'mv') { const i = +b.dataset.i, j = i + +b.dataset.d; if (j >= 0 && j <= 2) swap(i, j); }
  else if (a === 'ready') tx({ t: 'plan', order: LP });
  else if (a === 'unready') tx({ t: 'unready' });
  else if (a === 'card') pickCard(+b.dataset.u);
  else if (a === 'plant') { if (tx({ t: 'plant', ids: SEL })) SEL = []; }
  else if (a === 'skip') { SEL = []; tx({ t: 'skip' }); }
  else if (a === 'discard') { if (tx({ t: 'discard', id: SEL[0] })) SEL = []; }
  else if (a === 'goal') tx({ t: 'goal', n: +b.dataset.n });
  else if (a === 'tok') tx({ t: 'tok', to: b.dataset.to });
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (b && !b.disabled) act(b.dataset.act, b);
  else if (e.target.id === 'modal') closeModal();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && (e.target.id === 'name' || e.target.id === 'code')) { e.preventDefault(); act($('code').value.trim() ? 'join' : 'create'); return; }
  const open = ['modal', 'over'].map($).find(m => !m.classList.contains('hidden'));
  if (!open) return;
  if (e.key === 'Escape' && open.id === 'modal') { e.preventDefault(); closeModal(); }
  else if (e.key === 'Tab') {                         // fokus ostaje unutar otvorenog prozora
    const f = [...open.querySelectorAll('button,[href],input,[tabindex]:not([tabindex="-1"])')].filter(x => !x.disabled);
    if (!f.length) return; const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
});

// ---------- start ----------
(function init() {
  const n = store.get('pbname'); if (n) $('name').value = n;
  const q = new URLSearchParams(location.search).get('r'); if (q) $('code').value = q.toUpperCase().slice(0, 4);
  show('home'); connect();
})();


// ---------- čestice prašine i polena u pozadini (lagane, pauziraju se kad je tab skriven) ----------
(() => {
  const cv = $('dust'); if (!cv || RM.matches) return; const c = cv.getContext('2d'); let W, Hh, P = [];
  const fit = () => { W = cv.width = innerWidth; Hh = cv.height = innerHeight; P = Array.from({ length: Math.min(40, W / 30 | 0) }, () => ({ x: Math.random() * W, y: Math.random() * Hh, r: .6 + Math.random() * 1.8, v: .1 + Math.random() * .3, ph: Math.random() * 6, y2: Math.random() < .35 })); };
  fit(); addEventListener('resize', fit);
  (function loop(t) {
    if (!document.hidden) {
      c.clearRect(0, 0, W, Hh);
      P.forEach(q => { q.y -= q.v; q.x += Math.sin(t / 2000 + q.ph) * .25; if (q.y < -5) { q.y = Hh + 5; q.x = Math.random() * W; }
        c.globalAlpha = .25 + .2 * Math.sin(t / 900 + q.ph); c.fillStyle = q.y2 ? '#ffe9a0' : '#bfe8c8'; c.beginPath(); c.arc(q.x, q.y, q.r, 0, 6.283); c.fill(); });
    }
    requestAnimationFrame(loop);
  })(0);
})();
