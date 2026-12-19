const socket=io();
const $=id=>document.getElementById(id);
let room=null, hand=[], garden=[], me=null, modalMode=null, selected=[], localPlan=[null,null,null];
const actions={plant:{name:"Postavljanje biljaka",desc:["0 biljaka","1 biljka klase I","2 klase I ili 1 klase II"]},draw:{name:"Izvlačenje biljaka",desc:["Vuci 1, odbaci 1","Vuci 1","Vuci 2, odbaci 1"]},care:{name:"Njegovanje bašte",desc:["+2 botaničara","+4 botaničara","+6 botaničara"]}};
socket.on("connect",()=>$("connection").textContent="VEZA USPOSTAVLJENA");
socket.on("disconnect",()=>$("connection").textContent="VEZA PREKINUTA");
function show(id){["lobbyScreen","roomScreen","gameScreen"].forEach(x=>$(x).classList.toggle("hidden",x!==id));}
function err(t){$("lobbyError").textContent=t||""}
function call(event,data={}){return new Promise(resolve=>socket.emit(event,data,resolve));}
$("createBtn").onclick=async()=>{err("");const r=await call("createRoom",{name:$("nameInput").value});if(r.ok){$("roomCode").textContent=r.code;show("roomScreen")}else err(r.error)};
$("joinBtn").onclick=async()=>{err("");const r=await call("joinRoom",{name:$("nameInput").value,code:$("codeInput").value});if(r.ok){$("roomCode").textContent=r.code;show("roomScreen")}else err(r.error)};
$("leaveBtn").onclick=()=>{socket.emit("leaveRoom");room=null;show("lobbyScreen")};
$("copyBtn").onclick=()=>navigator.clipboard?.writeText(room?.code||$("roomCode").textContent);
$("startBtn").onclick=async()=>{const r=await call("startGame");if(!r.ok)alert(r.error)};
socket.on("room",r=>{room=r;me=r.players.find(p=>p.id===socket.id);if(!me)return;
$("roomCode").textContent=r.code;$("gameCode").textContent=r.code;$("playerCount").textContent=`${r.players.length}/4`;
$("playersLobby").innerHTML=r.players.map(p=>`<div class="player-row"><i class="player-dot"></i><b>${esc(p.name)}</b><small>${p.id===r.host?"DOMAĆIN":p.id===socket.id?"TI":"VRTLAR"}</small></div>`).join("");
$("startBtn").classList.toggle("hidden",r.started||r.host!==socket.id);$("startHint").textContent=r.players.length<2?"Potrebna su najmanje 2 igrača.":"Svi su spremni? Domaćin može otvoriti baštu.";
if(r.started){show("gameScreen");renderGame(r);refreshHand();}else show("roomScreen");
});
function esc(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
async function refreshHand(){if(!room?.started)return;const d=await new Promise(res=>socket.emit("getHand",res));hand=d.hand||[];garden=d.garden||[];renderCards();}
function renderGame(r){$("roundNum").textContent=r.round;$("phasePill").textContent=r.phase==="finished"?"ZAVRŠENO":"PLANIRANJE";
const players=r.players;const max=Math.max(100,...players.map(p=>p.oxygen));$("racePlayers").innerHTML=players.map(p=>`<div class="race-row"><span class="race-name">${esc(p.name)}</span><div class="bar"><div class="oxygen-bar" style="width:${Math.min(100,p.oxygen)}%"></div><i class="goal-line" style="left:${Math.min(100,p.goal)}%"></i></div><span class="race-numbers">${p.oxygen} / ${p.goal}</span></div>`).join("");
$("botanists").textContent=me.botanists;$("upgrades").textContent=me.upgrades;$("growth").textContent=me.growth;$("evolution").textContent=me.evolution;
$("readyText").textContent=me.ready?"PLAN POTVRĐEN":"IZABERI 3 AKCIJE";$("readyStatus").textContent=me.ready?"Čeka se ostali vrtlari...":"Postavi sve tri akcije.";
$("actionSlots").innerHTML=[1,2,3].map((n,i)=>`<div class="slot ${me.plan[i]?"selected":""}"><span class="slot-num">POLJE 0${n}</span><select data-slot="${n}" ${me.ready||r.phase!=="planning"?"disabled":""}><option value="">Odaberi akciju</option>${Object.keys(actions).map(k=>`<option value="${k}" ${me.plan[i]===k?"selected":""}>${actions[k].name}</option>`).join("")}</select><div class="slot-desc">${me.plan[i]?actions[me.plan[i]].desc[i]:"Odaberi jednu od tri kartice"}</div></div>`).join("");
document.querySelectorAll("[data-slot]").forEach(s=>s.onchange=async()=>{const slot=Number(s.dataset.slot);localPlan[slot-1]=s.value||null;const r2=await call("planAction",{slot,action:s.value});if(!r2.ok)alert(r2.error)});
$("readyBtn").disabled=me.ready||!me.plan.every(Boolean);$("readyBtn").onclick=async()=>{if(me.plan.every(Boolean))alert("Tvoj plan je već poslan.");};
if(r.winner){const w=players.find(p=>p.id===r.winner);$("winnerBanner").classList.remove("hidden");$("winnerBanner").textContent=`✳ ${w?.name||"Vrtlar"} je pronašao posljednju baštu. Pobjeda!`;}else $("winnerBanner").classList.add("hidden");
}
function cardHTML(c,owned=false){let cl=c.color==="crvena"?"red":c.color==="plava"?"blue":c.color==="žuta"?"yellow":c.color==="crna"?"black":"white";return `<div class="plant-card ${cl}" data-card="${c.id}"><span class="card-class">KLASA ${c.cls===1?"I":"II"}</span><strong>${esc(c.name)}</strong><div class="card-flower">${c.black?"✹":c.white?"✧":"✿"}</div><small>${c.black?"Cilj −5":c.white?"Kisik +5":`Kisik ${c.low} / ${c.high} · ${esc(c.color)}`}</small><small>${c.cls===1?"Trošak 2":"Trošak 4"} botaničara</small></div>`;}
function renderCards(){$("hand").innerHTML=hand.map(c=>cardHTML(c)).join("")||'<span class="micro">Ruka je prazna.</span>';$("garden").innerHTML=garden.map(c=>cardHTML(c,true)).join("")||'<span class="micro">Bašta još čeka svoje prve stanovnike.</span>';$("handCount").textContent=`${hand.length} KARATA`;$("gardenCount").textContent=`${garden.length} BILJAKA`;}
$("growthBtn").onclick=async()=>{const r=await call("upgrade",{type:"growth",amount:1});if(!r.ok)alert(r.error)};
$("evolutionBtn").onclick=async()=>{const r=await call("upgrade",{type:"evolution",amount:1});if(!r.ok)alert(r.error)};
$("spendBtn").onclick=async()=>{const r=await call("spendBotanists",{amount:Number($("spendInput").value)});if(!r.ok)alert(r.error);else refreshHand()};
$("modalClose").onclick=()=>$("modal").classList.add("hidden");
$("modalConfirm").onclick=async()=>{$("modal").classList.add("hidden");if(modalMode==="plant")await call("plantCards",{ids:selected});if(modalMode==="discard")await call("discardCards",{ids:selected});refreshHand();};
document.addEventListener("click",e=>{const c=e.target.closest(".plant-card");if(!c||!hand.length)return;});
setInterval(()=>{if(room?.started)refreshHand()},2500);
