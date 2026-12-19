'use strict';
const path = require('path'), http = require('http');
const express = require('express'), { WebSocketServer } = require('ws');
const G = require('./game');

const app = express();
app.use(express.static(path.join(__dirname, 'public')));
app.get('/healthz', (q, s) => s.send('ok'));
const srv = http.createServer(app);
const wss = new WebSocketServer({ server: srv });
const rooms = {};

const send = (ws, o) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)); };
const sync = r => r.players.forEach(p => p.ws && send(p.ws, G.view(r, p)));
const newCode = () => { let c; do c = Array.from({ length: 4 }, () => 'ABCDEFGHJKMNPRSTUVZ'[Math.random() * 19 | 0]).join(''); while (rooms[c]); return c; };

function removePlayer(r, p) {
  r.players = r.players.filter(x => x !== p);
  if (!r.players.length) return delete rooms[r.code];
  if (r.host === p.id) r.host = r.players[0].id;
  if (r.phase !== 'lobby' && r.phase !== 'over') {
    G.tick(r);
    if (r.players.length < 2) { G.finish(r); }
    else { r.log.push({ t: `${p.name} napušta baštu`, p: p.idx }); G.tick(r); }
  }
  sync(r);
}

wss.on('connection', ws => {
  ws.alive = true; ws.on('pong', () => ws.alive = true);
  send(ws, { t: 'hi', sp: G.SP, goals: G.GOALS, cost: G.COST, tend: G.TEND, draw: G.DRAW, discard: G.DISCARD, oxMil: G.OX_MIL, goalMil: G.GOAL_MIL });
  const err = m => send(ws, { t: 'err', m });

  ws.on('close', () => {
    const r = ws.r, p = ws.p; if (!r || p.ws !== ws) return;
    p.ws = null; p.on = false; p.offSince = Date.now();
    if (r.phase === 'lobby') removePlayer(r, p); else sync(r);
  });

  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m.t === 'create' && !ws.r) {
      const p = G.newPlayer(m.name, 0), r = G.newRoom(newCode(), p); rooms[r.code] = r;
      p.ws = ws; ws.r = r; ws.p = p; return sync(r);
    }
    if (m.t === 'join' && !ws.r) {
      const r = rooms[String(m.code || '').toUpperCase().trim()];
      if (!r) return err('Soba ne postoji. Provjeri kod.');
      if (r.phase !== 'lobby') return err('Igra je već počela.');
      if (r.players.length >= G.MAX_PLAYERS) return err('Soba je puna (najviše 4 igrača).');
      const p = G.addPlayer(r, m.name); p.ws = ws; ws.r = r; ws.p = p; return sync(r);
    }
    if (m.t === 're') {
      const r = rooms[m.code], p = r && r.players.find(x => x.token === m.token);
      if (!p) return send(ws, { t: 'left' });
      if (p.ws && p.ws !== ws) { p.ws.r = p.ws.p = null; p.ws.close(); }
      p.ws = ws; p.on = true; p.auto = false; ws.r = r; ws.p = p; return sync(r);
    }
    const r = ws.r, p = ws.p; if (!r) return;
    if (m.t === 'leave') { ws.r = ws.p = null; p.ws = null; removePlayer(r, p); return send(ws, { t: 'left' }); }
    let e = null;
    if (m.t === 'start') {
      if (r.host !== p.id || r.phase !== 'lobby') return;
      if (r.players.length < 2) return err('Trebaju najmanje 2 igrača.');
      G.start(r);
    }
    else if (m.t === 'again') { if (r.host === p.id && r.phase === 'over') { r.phase = 'lobby'; r.players.forEach(x => x.ready = false); } }
    else if (m.t === 'plan') e = G.setPlan(r, p, m.order);
    else if (m.t === 'unready') e = G.unready(r, p);
    else if (m.t === 'plant') e = G.plantChoice(r, p, m.ids);
    else if (m.t === 'skip') e = G.skipPlant(r, p);
    else if (m.t === 'discard') e = G.discardChoice(r, p, m.id);
    else if (m.t === 'goal') e = G.spendGoal(r, p, m.n);
    else if (m.t === 'tok') e = G.spendToken(r, p, m.to);
    if (e) err(e);
    sync(r);
  });
});

// Igrači koji su offline duže od 20 s igraju automatski, da ostali ne čekaju.
setInterval(() => {
  const now = Date.now();
  Object.values(rooms).forEach(r => {
    let ch = false;
    r.players.forEach(p => { if (!p.on && !p.auto && now - p.offSince > G.GRACE_MS) { p.auto = true; ch = true; } });
    if (ch && (r.phase === 'plan' || r.phase === 'resolve')) { G.tick(r); sync(r); }
    if (r.players.every(p => !p.on && now - p.offSince > 30 * 60 * 1000)) delete rooms[r.code];
  });
}, 3000);
setInterval(() => wss.clients.forEach(ws => { if (!ws.alive) return ws.terminate(); ws.alive = false; ws.ping(); }), 25000);

srv.listen(process.env.PORT || 3000, () => console.log('Posljednja bašta radi na portu ' + (process.env.PORT || 3000)));
