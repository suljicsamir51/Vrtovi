const express=require('express'),{WebSocketServer}=require('ws'),crypto=require('crypto');
const app=express();app.use(express.static(__dirname+'/public'));
const srv=app.listen(process.env.PORT||3000),wss=new WebSocketServer({server:srv});
const D=[['r1','Krvavi Trn','r',1,[1,3]],['r2','Rđava Usta','r',1,[2,2]],['r3','Plamena Pijavica','r',1,[1,4]],
['b1','Utopljeni Lopoč','b',1,[1,3]],['b2','Ledeni Šapat','b',1,[2,2]],['b3','Mrtvo Oko','b',1,[1,4]],
['y1','Sumporna Muha','y',1,[1,3]],['y2','Zlatni Gutljaj','y',1,[2,2]],['y3','Žuta Kuga','y',1,[1,4]],
['r4','Srce Tame','r',2,[3,7]],['r5','Grimizno Ždrijelo','r',2,[2,8]],
['b4','Dubinski Lanternar','b',2,[3,7]],['b5','Leš-Lotos','b',2,[2,8]],
['y4','Kralj Polena','y',2,[3,7]],['y5','Sjetva Kuge','y',2,[2,8]],
['k1','Crni Cvijet Smrti','k',2,[0,0],'Cilj −5'],['w1','Bijeli Anđeo Gnijezda','w',2,[0,0],'Kisik +5']];
const SP={};D.forEach(([id,n,c,k,o,d])=>SP[id]={id,n,c,k,o,d});
const rooms={},shuf=a=>{for(let i=a.length;i>1;){const j=Math.random()*i--|0;[a[i],a[j]]=[a[j],a[i]]}return a};
const lg=(r,s)=>{r.log.push(s);if(r.log.length>40)r.log.shift()};
const mil=p=>{const t=Math.min(4,p.ox/10|0)+[90,80,70,60].filter(x=>p.goal<=x).length;p.tok.free+=t-p.mil;p.mil=t};
const mvOx=(p,n)=>{p.ox=Math.min(100,p.ox+n);mil(p)},mvGoal=(p,n)=>{p.goal=Math.max(1,p.goal-n);mil(p)};
const botan=(p,n)=>{p.botan+=n;mvGoal(p,n)};
function chk(r,p){const c={r:0,b:0,y:0};p.garden.forEach(u=>{const k=SP[u.s].c;if(k in c)c[k]++});
 [['r3',c.r>=3,5,'3 crvene'],['b3',c.b>=3,5,'3 plave'],['y3',c.y>=3,5,'3 žute'],['rby',c.r&&c.b&&c.y,5,'crvena+plava+žuta'],['t8',p.garden.length>=8,8,'8 biljaka']]
 .forEach(([g,ok,v,t])=>{if(ok&&!p.goals[g]){p.goals[g]=1;lg(r,`${p.name} ispunjava cilj (${t}): Cilj −${v}`);mvGoal(p,v)}})}
function draw(r,p,n){while(n--){if(!r.deck.length){r.deck=shuf(r.disc);r.disc=[]}if(r.deck.length)p.hand.push(r.deck.pop())}}
function put(r,p,u){p.hand=p.hand.filter(x=>x!==u);p.garden.push(u);const s=SP[u.s];lg(r,`${p.name} sadi: ${s.n}`);
 if(s.k==2&&p.tok.e)botan(p,p.tok.e*3),lg(r,`Evolucija: ${p.name} +${p.tok.e*3} botaničara`);
 if(u.s=='k1')mvGoal(p,5);if(u.s=='w1')mvOx(p,5);chk(r,p)}
function adv(r,p){while(!p.pend&&p.q.length){const a=p.q.shift(),L=a.l;
 if(a.c=='tend'){const n=[2,4,6][L-1];botan(p,n);lg(r,`${p.name} njeguje baštu: +${n} botaničara`)}
 else if(a.c=='draw'){draw(r,p,L==3?2:1);if(L!=2&&p.hand.length)p.pend={t:'discard'}}
 else if(L>1){if(p.hand.some(u=>L==3||SP[u.s].k==1))p.pend={t:'place',l:L};else lg(r,`${p.name}: sadnja propada (nema odgovarajuće karte)`)}}
 tick(r)}
function tick(r){if(r.phase!='resolve'||r.players.some(p=>p.pend||p.q.length))return;
 r.players.forEach(p=>{const c={};p.garden.forEach(u=>c[u.s]=(c[u.s]||0)+1);let o=0;
  for(const s in c)o+=c[s]*SP[s].o[c[s]-1];o+=p.tok.g*p.garden.length;mvOx(p,o);lg(r,`Runda ${r.round}: ${p.name} dobija +${o} kisika`)});
 if(!r.endAt&&r.players.some(p=>p.ox>=p.goal)){r.endAt=r.round+1;lg(r,'Kraj je blizu: ostali igraju još jednu rundu!')}
 if(r.endAt&&r.round>=r.endAt){const m=Math.max(...r.players.map(p=>p.ox-p.goal));r.win=r.players.filter(p=>p.ox-p.goal==m).map(p=>p.name+' (razmak '+m+')');r.phase='over';return}
 r.round++;r.phase='plan';r.players.forEach(p=>{p.ready=0;p.plan=null})}
function go(r){r.phase='resolve';r.players.forEach(p=>{p.q=p.plan.o.map(c=>({c,l:p.plan.l[c]}))});r.players.forEach(p=>adv(r,p))}
function newP(name,ws){return{id:crypto.randomBytes(3).toString('hex'),token:crypto.randomBytes(12).toString('hex'),name:name.slice(0,16)||'Botaničar',ws,ox:0,goal:100,botan:0,mil:0,hand:[],garden:[],goals:{},tok:{free:0,g:0,e:0},q:[],pend:null,ready:0,plan:null}}
function reset(r){r.phase='plan';r.round=1;r.win=null;r.endAt=0;r.log=[];r.disc=[];
 r.deck=shuf(D.flatMap(([id,,c])=>Array.from({length:c=='k'||c=='w'?1:2},()=>({s:id}))).map((u,i)=>({...u,u:i})));
 r.players.forEach(p=>Object.assign(p,{ox:0,goal:100,botan:0,mil:0,hand:[],garden:[],goals:{},tok:{free:0,g:0,e:0},q:[],pend:null,ready:0,plan:null}));
 r.players.forEach(p=>draw(r,p,3))}
function view(r,me){return{t:'st',code:r.code,token:me.token,me:me.id,host:r.host,phase:r.phase,round:r.round,win:r.win,endAt:r.endAt,log:r.log.slice(-10),
 hand:me.hand,pend:me.pend,
 players:r.players.map(p=>({id:p.id,name:p.name,on:!!p.ws,ox:p.ox,goal:p.goal,botan:p.botan,tok:p.tok,hand:p.hand.length,garden:p.garden,goals:p.goals,ready:p.ready,busy:!!(p.pend||p.q?.length)}))}}
const sync=r=>r.players.forEach(p=>p.ws&&p.ws.send(JSON.stringify(view(r,p))));
function drop(ws){const r=ws.r,p=ws.p;ws.r=ws.p=null;if(!r)return;
 if(r.phase=='lobby'||r.phase=='over'){r.players=r.players.filter(x=>x!==p)}else{r.players=r.players.filter(x=>x!==p);lg(r,`${p.name} napušta bašču`);
  if(r.players.length<2){r.phase='over';r.win=r.players.map(x=>x.name)}else if(r.phase=='plan'&&r.players.every(x=>x.ready))go(r);else tick(r)}
 if(!r.players.length)delete rooms[r.code];else{if(r.host==p.id)r.host=r.players[0].id;sync(r)}}
wss.on('connection',ws=>{ws.send(JSON.stringify({t:'hi',sp:SP}));
 const err=m=>ws.send(JSON.stringify({t:'err',m}));
 ws.on('close',()=>{const r=ws.r,p=ws.p;if(!r)return;p.ws=null;if(r.phase=='lobby')drop(ws);else sync(r)});
 ws.on('message',raw=>{let m;try{m=JSON.parse(raw)}catch{return}
  if(m.t=='create'&&!ws.r){let code;do code=Array.from({length:4},()=>'ABCDEFGHJKMNPRSTUVZ'[Math.random()*19|0]).join('');while(rooms[code]);
   const p=newP(m.name,ws),r=rooms[code]={code,host:p.id,players:[p],phase:'lobby',round:1,log:[],deck:[],disc:[]};ws.r=r;ws.p=p;return sync(r)}
  if(m.t=='join'&&!ws.r){const r=rooms[String(m.code).toUpperCase()];if(!r)return err('Soba ne postoji.');
   if(r.phase!='lobby')return err('Igra je već počela.');if(r.players.length>=4)return err('Soba je puna (max 4).');
   const p=newP(m.name,ws);r.players.push(p);ws.r=r;ws.p=p;return sync(r)}
  if(m.t=='re'){const r=rooms[m.code],p=r&&r.players.find(x=>x.token==m.token);if(!p)return ws.send(JSON.stringify({t:'left'}));
   if(p.ws&&p.ws!==ws){p.ws.r=p.ws.p=null;p.ws.close()}p.ws=ws;ws.r=r;ws.p=p;return sync(r)}
  const r=ws.r,p=ws.p;if(!r)return;
  if(m.t=='leave'){drop(ws);return ws.send(JSON.stringify({t:'left'}))}
  if(m.t=='start'&&r.host==p.id&&r.phase=='lobby'){if(r.players.length<2)return err('Trebaju najmanje 2 igrača.');reset(r)}
  else if(m.t=='again'&&r.host==p.id&&r.phase=='over')r.phase='lobby';
  else if(m.t=='plan'&&r.phase=='plan'&&!p.ready){const K=['place','draw','tend'],o=m.order,l=m.lv||{};
   if(Array.isArray(o)&&o.length==3&&K.every(k=>o.includes(k)&&[1,2,3].includes(l[k]))&&new Set(K.map(k=>l[k])).size==3){p.plan={o,l};p.ready=1;if(r.players.every(x=>x.ready))go(r)}}
  else if(m.t=='alloc'&&p.tok.free>0&&(m.to=='g'||m.to=='e')){p.tok.free--;p.tok[m.to]++}
  else if(m.t=='choose'&&p.pend&&Array.isArray(m.ids)){const cs=[...new Set(m.ids)].map(i=>p.hand.find(u=>u.u===i));if(cs.some(c=>!c))return;
   const P=p.pend;
   if(P.t=='discard'){if(cs.length!=1)return;p.hand=p.hand.filter(x=>x!==cs[0]);r.disc.push(cs[0]);p.pend=null;lg(r,`${p.name} baca kartu`)}
   else{const k1=cs.every(c=>SP[c.s].k==1);
    const ok=P.l==2?cs.length==1&&k1:(cs.length==1)||(cs.length==2&&k1);
    if(!ok)return err('Neispravan izbor za to polje.');p.pend=null;cs.forEach(c=>put(r,p,c))}
   adv(r,p)}
  sync(r)})});
