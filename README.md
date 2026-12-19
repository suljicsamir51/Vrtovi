# Posljednja bašta

Multiplayer igra (2–4 igrača) sa sobama. Node.js + Express + ws.

## Pokretanje
`npm install` pa `npm start`, zatim otvori `http://localhost:3000`. Na Renderu: Build `npm install`, Start `npm start`.

## Struktura
- `game.js` – sva pravila i balans (konstante na vrhu: cijene, tokeni, veličina ruke). Jedina izmjena u ovoj verziji: izvoz `OX_MIL` i `GOAL_MIL`.
- `server.js` – sobe i WebSocket veza. Igrač koji je offline duže od 20 s igra automatski. Jedina izmjena: `hi` poruka šalje i `draw`, `discard`, `oxMil`, `goalMil` da ih UI ne mora dupliciti.
- `public/` – `index.html`, `style.css`, `app.js` (sučelje), `art.js` (crtanje čudovišta-biljaka i ikone).

## Sučelje
Jedan ekran bez skrolanja na desktopu (traka, kontekstualna traka, akcije, ruka, bašta, botaničari i unapređenja). Na mobitelu su to četiri taba koji se sami otvaraju na sljedeći korak.

## Pretpostavke koje možeš promijeniti u `game.js`
- Sadnja košta botaničare: klasa I = 2, klasa II = 4 (`COST`).
- Početna ruka je 4 karte (`START_HAND`). Za 3–4 igrača špil se udvostručuje.
- Tokeni se dobijaju kad Kisik pređe 10/20/30/40/60/70/80/90 i kad Cilj padne na 90/80/70/60 (svako polje jednom po markeru).
- Growth/Evolution tokeni se ulažu trajno.
