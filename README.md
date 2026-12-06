# Mafija: žaidimas internetu

Realaus laiko daugelio žaidėjų „Mafijos“ žaidimas naršyklėje. Žaidėjai jungiasi į privatų kambarį kodu ar nuoroda iš skirtingų įrenginių, o serveris pats paskirsto vaidmenis, valdo naktį, dieną, balsavimą ir nustato nugalėtoją. Gyvo vedančiojo nereikia.

## Technologijos

- **Serveris:** Node.js, Express, **Socket.IO** (realus laikas)
- **Klientas:** React 18, React Router, Vite
- **Duomenų bazė:** MongoDB (Mongoose), **neprivaloma**, saugoma pasibaigusių žaidimų istorija
- Garsai ir muzika sintetinami naršyklėje (Web Audio), todėl garso failų nereikia

## Kaip veikia (architektūra)

- **Serveris yra vienintelis tiesos šaltinis.** Visa žaidimo būsena (vaidmenys, veiksmai, balsai, laikmačiai) gyvena serverio atmintyje (`server/src/game/Room.js`). Klientas tik siunčia ketinimus ir rodo gautą vaizdą.
- **Kiekvienam žaidėjui siunčiamas asmeninis vaizdas** (`server/src/game/view.js`). Kitų vaidmenys, naktiniai veiksmai ir nebaigto balsavimo balsai klientui tiesiog nesiunčiami.
- **Tapatybė:** prisijungus serveris išduoda atsitiktinį slaptą raktą, saugomą naršyklėje (`localStorage`). Su juo galima sugrįžti po perkrovimo ar ryšio praradimo. Veiksmų už kitą žaidėją pateikti neįmanoma, nes žaidėjas nustatomas pagal prijungtą socket, ne pagal kliento siunčiamą ID.
- **Lenktynių sąlygų nėra:** Node.js vykdo įvykius po vieną, o kiekvienas veiksmas patikrinamas ir pritaikomas sinchroniškai.
- **Vaidmenų sistema moduliarni:** `server/src/game/roles.js` (aprašymai) ir `Room.resolveNight()` (naktinių veiksmų apdorojimas).

### Fazių ciklas

`vestibiulis → vaidmenų parodymas (10 s) → naktis → diena (diskusija) → balsavimas → rezultatai → naktis …`, kol laimi mafija arba miestas. Lygiosios: pakartotinis balsavimas arba niekas nepašalinamas (nustatoma).

## Paleidimas kompiuteryje

Reikia [Node.js](https://nodejs.org) 18+. MongoDB **nebūtina**.

```bash
# 1 terminalas, serveris
cd server
npm install
cp .env.example .env        # Windows: copy .env.example .env
npm run dev

# 2 terminalas, klientas
cd client
npm install
npm run dev
```

Atsidarykite http://localhost:5173. Norėdami žaisti kartu su draugais tame pačiame Wi-Fi tinkle, jie atidaro `http://JŪSŲ_KOMPIUTERIO_IP:5173` (Vite startuoja su `host: true`).

Testai (be tinklo, be paketų diegimo, išskyrus `server` priklausomybes): `cd server && npm test`.

## Aplinkos kintamieji (`server/.env`)

| Kintamasis | Aprašymas |
|------------|-----------|
| `PORT` | Serverio prievadas (numatytasis 4000) |
| `CLIENT_URL` | Kliento adresas CORS (kūrime `http://localhost:5173`). Kai klientą aptarnauja pats serveris, galima palikti tuščią |
| `MONGODB_URI` | Neprivaloma. Jei nurodyta, pasibaigę žaidimai saugomi kolekcijoje `gamerecords` |

Kliente (tik jei serveris kitame adrese nei klientas): `client/.env` → `VITE_SERVER_URL=https://jusu-serveris.example`.

## Diegimas internete (kad žaistų skirtinguose tinkluose)

Projektas turi Vercel Services konfigūraciją: `client` aptarnauja frontendą, o `server` priima `/api/*` ir `/socket.io/*` užklausas. Vercel Socket.IO ryšiui naudojamas WebSocket transportas.

Paprasčiausias variantas, vienas servisas visam projektui:

1. Įkelkite projektą į GitHub.
2. Hostinge sukurkite „Web Service“ su:
   - **Build command:** `cd client && npm install && npm run build && cd ../server && npm install`
   - **Start command:** `cd server && npm start`
3. Nustatykite aplinkos kintamuosius (`MONGODB_URI` pasirinktinai). `PORT` hostingas nustato pats.

Serveris pats aptarnaus sukompiliuotą klientą iš `client/dist`, todėl papildomų CORS nustatymų nereikia.

**Svarbu:** aktyvūs žaidimai laikomi serverio atmintyje. Jei serveris persikrauna (pvz. naujas diegimas), vykstantys žaidimai nutrūksta. Nemokamuose planuose serveris gali „užmigti“, tad pirmas prisijungimas kartais užtrunka.

Vercel funkcijos gali priimti WebSocket ryšius, tačiau jų egzemplioriai neturi bendros proceso atminties: skirtingų žaidėjų ryšiai ar pakartotiniai prisijungimai gali patekti į skirtingus egzempliorius. Kad Vercel diegime kambariai būtų patikimi, jų būseną ir įvykių perdavimą tarp ryšių reikia perkelti į bendrą saugyklą / pub-sub paslaugą. Kol to nėra, vienas nuolat veikiantis serverio procesas (pvz. Render, Railway ar Fly.io) yra tinkamesnis aktyviems žaidimams.

## Funkcijos

- Privatūs kambariai su kodu ir kvietimo nuoroda, pasirenkamas vardas, ryšio ir pasiruošimo būsenos, šeimininko teisės (nustatymai, žaidėjų šalinimas, pradžia)
- Vaidmenys: mafija, pilietis, gydytojas, detektyvas, o šeimininkas gali įjungti **šaulį** (viena kulka) ir **gundytoją** (užima žaidėją, kad jo gebėjimas tą naktį neveiktų). Rodoma, kaip vaidmenys pasiskirstys
- Slaptas **mafijos pokalbis** naktį ir **„kapinių“ pokalbis** žuvusiesiems, kronika, balsavimas prasideda, kai pasiruošia dauguma
- Naktis, diena su laikmačiu, diskusijos pokalbis, įtariamųjų siūlymas, slaptas balsavimas, lygiųjų taisyklės
- Atsijungimai: sugrįžimas po perkrovimo, žaidimas nesustoja dėl atsijungusių, šeimininko perdavimas
- Pergalės ekranas, visų vaidmenų atskleidimas, statistika, „žaisti dar kartą“ tame pačiame kambaryje
- Garso efektai ir fono muzika (galima išjungti), pritaikyta kompiuteriui, planšetei ir telefonui

### Šeimininko nustatymai

Žaidėjų skaičius (min/maks), mafijos narių skaičius, gydytojas ir detektyvas, gydytojo savigyna, diskusijos / balsavimo / nakties trukmė, žuvusiųjų stebėjimas, vaidmens atskleidimas iš karto ar pabaigoje, balsavimo praleidimas, lygiųjų taisyklė, veiksmų keitimas naktį, mafijos sprendimo taisyklė (dauguma / vienbalsiai), mafijos pergalės sąlyga (paritetas / persvara).
