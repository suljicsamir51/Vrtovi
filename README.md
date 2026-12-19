# Posljednja bašta

Multiplayer HTML/JS board game sa Node.js + Express + ws (WebSocket) backendom. Namijenjeno za GitHub + Render.

## Pokretanje lokalno
1. Instaliraj Node.js 18 ili noviji.
2. U folderu projekta pokreni `npm install`.
3. Pokreni `npm start`.
4. Otvori `http://localhost:3000`.

## Objavljivanje na GitHub + Render
1. Raspakuj ZIP i objavi sadržaj foldera na GitHub repozitorij.
2. Na Renderu izaberi **New → Web Service** i poveži repozitorij.
3. Runtime: Node. Build Command: `npm install`. Start Command: `npm start`.
4. Render će dodijeliti URL. Otvori isti URL u više browsera/uređaja da testiraš sobe.

WebSocket radi preko istog Render web servisa.

## Pravila i implementacijske pretpostavke
- Klasa I košta 2 botaničara, klasa II 4. Ovo je početna vrijednost jer cijena nije bila brojčano zadana.
- Špil: 18 klasa I (3 vrste po boji, po dvije kopije), 12 klasa II u tri boje (2 vrste po boji, po dvije kopije), plus crna i bijela posebna biljka.
- Za obične biljke, prva kopija vrste daje `low`, a od druge kopije nadalje svaka kopija daje `high` kisika. Vrijednosti su prototipske i nalaze se u `server.js`.
- Igrači biraju tri akcije, jednu za svako polje; akcije se rješavaju polje 1, 2, 3, a zatim se obračuna kisik.
- Njegovanje daje 2/4/6 botaničara. Botaničari se mogu potrošiti za biljke ili direktno za pomjeranje cilja.
- Upgrade Growth dodaje +1 kisik svakoj biljci po nivou. Evolution daje 3 botaničara za svaku postavljenu biljku klase II po nivou.
- Tokeni unapređenja dodjeljuju se prvi put kada se pređu pragovi kisika 10/20/30/40/60/70/80/90 ili se cilj pomjeri preko 90/80/70/60.
- Kraj: kad kisik nekog igrača dostigne njegov cilj, ostali igraju još jednu rundu; pobjeđuje najveći razmak kisik−cilj.

## Važno
Ovo je igrivi početni prototip, ne finalno balansirana verzija. Prije javnog turnira treba dodatno testirati balans i proširiti UI za odabir biljaka/odbacivanje karata tokom automatskog razrješavanja poteza. Trenutna verzija sadrži kompletan lobby i sinhronizaciju soba, ali odabir konkretnih biljaka i odbacivanja je trenutno automatizovan: igra postavlja dostupne biljke koje može platiti, a pri odbacivanju uklanja kartu s početka ruke. To je prototipska odluka i treba je zamijeniti fazom potvrde odabira prije nego što se igra smatra finalnom.
