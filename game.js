'use strict';
// Pravila igre "Posljednja bašta" - čista logika, bez mreže. Sve vrijednosti za balans su ovdje na vrhu.
const crypto = require('crypto');
const rid = n => crypto.randomBytes(n).toString('hex');

const COST = { 1: 2, 2: 4 };               // cijena sadnje u botaničarima po klasi
const TEND = [2, 4, 6];                    // njegovanje bašte: polje 1/2/3
const DRAW = [1, 1, 2], DISCARD = [1, 0, 1];
const START_HAND = 4, MAX_PLAYERS = 4, GRACE_MS = 20000;
const OX_MIL = [10, 20, 30, 40, 60, 70, 80, 90];   // kisik prelazi polje -> token
const GOAL_MIL = [90, 80, 70, 60];                 // cilj prelazi polje -> token

// id, ime, boja (r/b/y/k/w), klasa, [kisik sa 1 kopijom, kisik po biljci sa 2+ kopije], opis
const SPECIES = [
  ['r1', 'Krvavi Trn', 'r', 1, [1, 3], 'Cvjeta tek kad osjeti miris željeza.'],
  ['r2', 'Rđava Usta', 'r', 1, [2, 2], 'Žvaće ogradu i ispljune ružu.'],
  ['r3', 'Plamena Pijavica', 'r', 1, [1, 4], 'Pije toplinu, vraća svjetlost.'],
  ['b1', 'Utopljeni Lopoč', 'b', 1, [1, 3], 'Diše ispod površine, cvjeta iznad nje.'],
  ['b2', 'Ledeni Šapat', 'b', 1, [2, 2], 'Šapuće imena onih koji su ga zalijevali.'],
  ['b3', 'Mrtvo Oko', 'b', 1, [1, 4], 'Nikad ne trepće. Latice su mu od stakla.'],
  ['y1', 'Sumporna Muha', 'y', 1, [1, 3], 'Mami insekte, hrani se njihovim sjajem.'],
  ['y2', 'Zlatni Gutljaj', 'y', 1, [2, 2], 'Njegov nektar ima ukus sjećanja.'],
  ['y3', 'Žuta Kuga', 'y', 1, [1, 4], 'Zaraza koja miriše na proljeće.'],
  ['r4', 'Srce Tame', 'r', 2, [3, 7], 'Kuca sporo. Cvijet mu je veliki kao mjesec.'],
  ['r5', 'Grimizno Ždrijelo', 'r', 2, [2, 8], 'Pjeva dok guta oblake.'],
  ['b4', 'Dubinski Lanternar', 'b', 2, [3, 7], 'Svjetiljka iz ponora koja rasvjetljava baštu.'],
  ['b5', 'Leš-Lotos', 'b', 2, [2, 8], 'Iz truleži diže najčistiji cvijet.'],
  ['y4', 'Kralj Polena', 'y', 2, [3, 7], 'Kruna od zlatne prašine, ruke od trnja.'],
  ['y5', 'Sjetva Kuge', 'y', 2, [2, 8], 'Svaka sjemenka je mala zora.'],
  ['k1', 'Crni Cvijet Smrti', 'k', 2, [0, 0], 'Kad ga posadiš, cilj se približava.', 'Cilj −5'],
  ['w1', 'Bijeli Anđeo Gnijezda', 'w', 2, [0, 0], 'Diše umjesto tebe.', 'Kisik +5'],
];
const SP = {};
SPECIES.forEach(([id, n, c, k, o, f, fx]) => SP[id] = { id, n, c, k, o, f, fx });

const GOALS = [
  { id: 'red3', t: '3 crvene biljke', v: 5 }, { id: 'blue3', t: '3 plave biljke', v: 5 },
  { id: 'yel3', t: '3 žute biljke', v: 5 }, { id: 'rby', t: 'Crvena + plava + žuta', v: 5 },
  { id: 'p8', t: '8 biljaka ukupno', v: 8 },
];
function goalOk(id, c, total) {
  return id === 'red3' ? c.r >= 3 : id === 'blue3' ? c.b >= 3 : id === 'yel3' ? c.y >= 3
    : id === 'rby' ? c.r && c.b && c.y : total >= 8;
}

const shuffle = a => { for (let i = a.length; i > 1;) { const j = Math.random() * i-- | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const log = (r, t, p = -1) => { r.log.push({ t, p }); if (r.log.length > 60) r.log.shift(); };
const live = r => r.players.filter(p => !p.done);

function newPlayer(name, idx) {
  return { id: rid(3), token: rid(12), name: (name || '').trim().slice(0, 16) || 'Botaničar', idx, on: true, auto: false, offSince: 0, ...fresh() };
}
function fresh() {
  return { ox: 0, goal: 100, pool: 0, free: 0, g: 0, e: 0, mo: {}, mg: {}, hand: [], garden: [], goals: {}, plan: null, ready: false, pend: null, done: false };
}
function newRoom(code, host) {
  return { code, host: host.id, players: [host], phase: 'lobby', round: 0, step: 0, log: [], deck: [], disc: [], lastRound: null, win: null };
}
function addPlayer(r, name) {
  const used = r.players.map(p => p.idx);
  let idx = 0; while (used.includes(idx)) idx++;
  const p = newPlayer(name, idx); r.players.push(p); return p;
}

function start(r) {
  const sets = r.players.length >= 3 ? 2 : 1, d = [];
  let u = 0;
  for (let s = 0; s < sets; s++) SPECIES.forEach(([id,, c]) => {
    for (let i = 0; i < (c === 'k' || c === 'w' ? 1 : 2); i++) d.push({ u: u++, s: id });
  });
  r.deck = shuffle(d); r.disc = []; r.log = []; r.win = null; r.lastRound = null;
  r.players.forEach(p => { Object.assign(p, fresh()); draw(r, p, START_HAND); });
  r.round = 1; r.step = 0; r.phase = 'plan';
  log(r, 'Bašta se budi. Prvi krug počinje.');
  tick(r);
}
function draw(r, p, n) {
  while (n-- > 0) {
    if (!r.deck.length) { r.deck = shuffle(r.disc); r.disc = []; }
    if (!r.deck.length) break;
    p.hand.push(r.deck.pop());
  }
}
function mil(r, p) {
  let n = 0;
  OX_MIL.forEach(t => { if (p.ox >= t && !p.mo[t]) { p.mo[t] = 1; n++; } });
  GOAL_MIL.forEach(t => { if (p.goal <= t && !p.mg[t]) { p.mg[t] = 1; n++; } });
  if (n) { p.free += n; log(r, `${p.name} dobija ${n} ${n === 1 ? 'token' : 'tokena'} unapređenja`, p.idx); }
}
const mvOx = (r, p, n) => { p.ox = Math.min(100, p.ox + n); mil(r, p); };
const mvGoal = (r, p, n) => { p.goal = Math.max(0, p.goal - n); mil(r, p); };
const counts = p => { const c = { r: 0, b: 0, y: 0 }; p.garden.forEach(u => { const k = SP[u.s].c; if (k in c) c[k]++; }); return c; };
function checkGoals(r, p) {
  const c = counts(p);
  GOALS.forEach(g => {
    if (!p.goals[g.id] && goalOk(g.id, c, p.garden.length)) {
      p.goals[g.id] = 1; log(r, `${p.name} ispunjava cilj „${g.t}“: Cilj −${g.v}`, p.idx); mvGoal(r, p, g.v);
    }
  });
}
function production(p) {
  const c = {}; p.garden.forEach(u => c[u.s] = (c[u.s] || 0) + 1);
  let o = 0; for (const s in c) o += c[s] * SP[s].o[Math.min(c[s], 2) - 1];
  return o + p.g * p.garden.length;
}

function put(r, p, card) {
  p.hand = p.hand.filter(x => x !== card); p.garden.push(card);
  const s = SP[card.s];
  log(r, `${p.name} sadi: ${s.n}`, p.idx);
  if (s.k === 2 && p.e) { p.pool += p.e * 3; log(r, `Evolucija: ${p.name} dobija ${p.e * 3} botaničara`, p.idx); }
  if (card.s === 'k1') { log(r, `${s.n} uvija stvarnost: ${p.name} Cilj −5`, p.idx); mvGoal(r, p, 5); }
  if (card.s === 'w1') { log(r, `${s.n} diše: ${p.name} Kisik +5`, p.idx); mvOx(r, p, 5); }
  checkGoals(r, p);
}

function runAction(r, p) {
  const L = r.step, key = p.plan[L - 1];
  if (key === 'tend') { p.pool += TEND[L - 1]; log(r, `${p.name} njeguje baštu: +${TEND[L - 1]} botaničara`, p.idx); }
  else if (key === 'draw') {
    draw(r, p, DRAW[L - 1]); log(r, `${p.name} vuče ${DRAW[L - 1]}`, p.idx);
    if (DISCARD[L - 1] && p.hand.length) p.pend = { t: 'discard' };
  } else if (L === 1) log(r, `${p.name}: polje 1 ne sadi ništa`, p.idx);
  else {
    const ok = p.hand.some(c => SP[c.s].k === 1 && p.pool >= COST[1]) || (L === 3 && p.hand.some(c => p.pool >= COST[2] && SP[c.s].k === 2));
    if (ok) p.pend = { t: 'plant', l: L };
    else log(r, `${p.name}: sadnja propada (nema karte ili botaničara)`, p.idx);
  }
}
function autoPend(r, p) {
  if (p.pend.t === 'discard') { r.disc.push(p.hand.shift()); p.pend = null; }
  else { p.pend = null; log(r, `${p.name} preskače sadnju`, p.idx); }
}
function advance(r) {
  for (let g = 0; g < 10; g++) {
    if (r.phase !== 'resolve') return;
    live(r).forEach(p => { if (p.pend && p.auto) autoPend(r, p); });
    if (live(r).some(p => p.pend)) return;
    if (r.step >= 3) return endRound(r);
    r.step++; log(r, `— Polje ${r.step} —`);
    live(r).forEach(runAction.bind(null, r));
  }
}
function endRound(r) {
  live(r).forEach(p => { const o = production(p); mvOx(r, p, o); log(r, `Krug ${r.round}: ${p.name} +${o} kisika`, p.idx); });
  live(r).forEach(p => { if (p.ox >= p.goal) { p.done = true; log(r, `${p.name} je dosegao cilj (${p.ox} / ${p.goal})`, p.idx); } });
  if (r.lastRound == null && r.players.some(p => p.done)) { r.lastRound = r.round + 1; log(r, 'Kraj je blizu: ostali igraju još jedan krug.'); }
  if ((r.lastRound != null && r.round >= r.lastRound) || !live(r).length) return finish(r);
  r.round++; r.step = 0; r.phase = 'plan';
  live(r).forEach(p => { p.ready = false; p.plan = null; });
  tick(r);
}
function finish(r) {
  r.phase = 'over';
  r.win = r.players.map(p => ({ id: p.id, name: p.name, idx: p.idx, gap: p.ox - p.goal, plants: p.garden.length }))
    .sort((a, b) => b.gap - a.gap || b.plants - a.plants);
  log(r, `Pobjednik: ${r.win[0].name}`);
}
// Poziva se kad god se nešto promijeni: automatski odigra offline igrače i pokrene sljedeću fazu.
function tick(r) {
  if (r.phase === 'plan') {
    live(r).forEach(p => { if (p.auto && !p.ready) { p.plan = ['draw', 'plant', 'tend']; p.ready = true; } });
    if (live(r).every(p => p.ready)) { r.phase = 'resolve'; r.step = 0; r.players.forEach(p => { if (!p.done && !p.plan) p.plan = ['draw', 'plant', 'tend']; }); advance(r); }
  } else if (r.phase === 'resolve') advance(r);
}

// ---- Akcije igrača; vraćaju tekst greške ili null ----
function setPlan(r, p, order) {
  const ok = Array.isArray(order) && order.length === 3 && ['plant', 'draw', 'tend'].every(k => order.includes(k));
  if (r.phase !== 'plan' || p.done || p.ready || !ok) return 'Neispravan plan.';
  p.plan = order.slice(); p.ready = true; tick(r); return null;
}
function unready(r, p) { if (r.phase === 'plan' && p.ready) { p.ready = false; p.plan = null; } return null; }
function plantChoice(r, p, ids) {
  const P = p.pend; if (!P || P.t !== 'plant') return 'Nema sadnje.';
  const cs = [...new Set(ids || [])].map(u => p.hand.find(c => c.u === u));
  if (!cs.length || cs.some(c => !c)) return 'Odaberi karte iz ruke.';
  const ks = cs.map(c => SP[c.s].k);
  if (P.l === 2 && !(cs.length === 1 && ks[0] === 1)) return 'Na polju 2 sadiš 1 biljku klase I.';
  if (P.l === 3 && !(cs.length === 1 || (cs.length === 2 && ks.every(k => k === 1)))) return 'Na polju 3: 2 biljke klase I ili 1 klase II.';
  const cost = ks.reduce((a, k) => a + COST[k], 0);
  if (cost > p.pool) return `Treba ti ${cost} botaničara.`;
  p.pool -= cost; p.pend = null; cs.forEach(c => put(r, p, c)); advance(r); return null;
}
function skipPlant(r, p) { if (!p.pend || p.pend.t !== 'plant') return null; p.pend = null; log(r, `${p.name} odustaje od sadnje`, p.idx); advance(r); return null; }
function discardChoice(r, p, u) {
  const c = p.hand.find(x => x.u === u);
  if (!p.pend || p.pend.t !== 'discard' || !c) return 'Odaberi kartu za bacanje.';
  p.hand = p.hand.filter(x => x !== c); r.disc.push(c); p.pend = null; log(r, `${p.name} baca kartu`, p.idx); advance(r); return null;
}
function spendGoal(r, p, n) {
  n = n | 0; if (!['plan', 'resolve'].includes(r.phase) || p.done || n < 1 || n > p.pool) return 'Nema toliko botaničara.';
  p.pool -= n; mvGoal(r, p, n); log(r, `${p.name} troši ${n} botaničara: Cilj −${n}`, p.idx); return null;
}
function spendToken(r, p, to) {
  if (!['plan', 'resolve'].includes(r.phase) || p.done || p.free < 1 || (to !== 'g' && to !== 'e')) return 'Nemaš tokena.';
  p.free--; p[to]++; return null;
}

function view(r, me) {
  const open = r.phase === 'resolve' || r.phase === 'over';
  return {
    t: 'st', code: r.code, me: me.id, token: me.token, host: r.host, phase: r.phase, round: r.round, step: r.step,
    lastRound: r.lastRound, win: r.win, deck: r.deck.length, log: r.log.slice(-30), hand: me.hand, pend: me.pend,
    players: r.players.map(p => ({
      id: p.id, name: p.name, idx: p.idx, on: p.on, ox: p.ox, goal: p.goal, pool: p.pool, free: p.free, g: p.g, e: p.e,
      hand: p.hand.length, garden: p.garden, goals: p.goals, ready: p.ready, done: p.done, busy: !!p.pend,
      plan: (open || p === me) ? p.plan : null,
    })),
  };
}
module.exports = { SP, SPECIES, GOALS, COST, TEND, DRAW, DISCARD, OX_MIL, GOAL_MIL, MAX_PLAYERS, GRACE_MS, newPlayer, newRoom, addPlayer, start, tick, setPlan, unready, plantChoice, skipPlant, discardChoice, spendGoal, spendToken, view, production, finish, advance };
