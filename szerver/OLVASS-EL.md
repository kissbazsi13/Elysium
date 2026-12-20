# Elysium szerver-váz – hogy semmi titok ne legyen a frontendben

## Mi hol él?

| | Böngésző (frontend) | Szerver (ez a váz) |
|---|---|---|
| SimplePay titkos kulcs | ❌ soha | ✅ `.env` |
| Számlázz.hu Agent-kulcs | ❌ soha (az admin csak az utolsó 4 karaktert mutatja) | ✅ `.env` |
| Admin jelszó | ❌ csak beküldi HTTPS-en | ✅ bcrypt-lenyomatként, összevetés itt |
| API-kulcs | ❌ csak létrehozáskor látszik egyszer | ✅ lenyomata adatbázisban |
| Vevőadatok, rendelések | ❌ csak a sajátja | ✅ adatbázis |

A mostani két HTML-fájl demó: ott minden a böngészőben fut, ezért abban
eleve nem szabad éles kulcsot megadni – az admin ezért nem is tárolja el.

## Futtatás

```bash
npm i express dotenv bcrypt
cp .env.example .env     # töltsd ki a titkokkal
node server.js
```

Élesben:
1. **VPS** (Hetzner/DigitalOcean, havi pár ezer Ft) vagy magyar felhő.
2. **Caddy** vagy nginx a szerver elé – ez adja a HTTPS-t (Let's Encrypt, ingyen).
3. `systemd` vagy `pm2`, hogy a folyamat újrainduljon.
4. A `.env` fájl jogosultsága `600`, gitbe soha (`.gitignore`).
5. Mentés: az adatbázisról naponta, a `.env`-ről egyszer, jelszókezelőbe.

## Mit tud a váz?

- **SimplePay IPN** (`/api/simplepay/ipn`): HMAC-SHA384 aláírás-ellenőrzés a
  titkos kulccsal, időzítés-biztos összehasonlítással; aláírt nyugtát küld vissza.
- **Számlázás**: sorba állítva hívja a Számlázz.hu Számla Agentet (XML POST),
  hibánál egyre ritkuló újrapróbálkozás, 8 kudarc után riasztás.
- **Admin belépés** (`/api/admin/login`): bcrypt-összevetés, 5 hibás próba után
  15 perc zárolás, httpOnly+Secure süti (JavaScriptből ellophatatlan).
- Biztonsági fejlécek (HSTS, nosniff, frame-védelem).

## Ami még a te döntésed / teendőd

- Adatbázis (SQLite-tal indulva bőven elég, Postgres később).
- A TODO-val jelölt helyek: rendelés mentése, jegy-QR generálás, e-mail küldés.
- SimplePay és Számlázz.hu **tesztfiókkal** végigpróbálni, csak utána éles kulcs.
- A kétlépcsős belépés (TOTP) a tulajdonosi fiókra erősen ajánlott.

## Jegy-e-mail az info@elysiumpecs.com címről

- A jegy PDF-sablonja a nyilvános oldal `#/jegy/<kód>` nézete: a szerver ugyanezt
  a lapot rendereli PDF-be (pl. Puppeteer/Playwright `page.pdf()`), és csatolja
  a visszaigazoló e-mailhez.
- Küldés: nodemailer + a saját levelezőtök SMTP-je, vagy tranzakciós szolgáltató
  (Resend, Postmark, Brevo) az elysiumpecs.com domainnel. Feladó: info@elysiumpecs.com.
- Hogy ne spamben landoljon, a domainhez EGYSZER be kell állítani a DNS-ben:
  **SPF**, **DKIM**, **DMARC** rekordot (a választott szolgáltató pontosan megadja őket).
  Enélkül a Gmail/Yahoo 2024 óta a tömeges küldőket eldobja.
- A QR-kód tartalma a jegykód; a PDF-be a szerver generálja (pl. `qrcode` npm csomag),
  így a kód soha nem csak a kliensen létezik.
## Apple Wallet és Google Wallet

A jegykártyákon lévő „Add to Apple Wallet / Google Wallet" gombokat a szerver
két végpontja szolgálja ki (`/wallet/apple/<kód>`, `/wallet/google/<kód>` –
a kód mindkettőben a jegy QR-kódja, így a beléptetés ugyanúgy működik).

**Apple Wallet (.pkpass)**
1. Apple Developer tagság kell (évi 99 USD, az Elysium Productions Kft. nevére).
2. developer.apple.com → Certificates, Identifiers & Profiles → Identifiers →
   új **Pass Type ID** (pl. `pass.com.elysiumpecs.jegy`), majd hozzá tanúsítvány.
   A tanúsítványt + kulcsot PEM-ben, az Apple **WWDR** köztes tanúsítvánnyal együtt
   a `certs/` mappába (útvonalak a `.env`-ben).
3. `npm i passkit-generator`, és egy `pass-minta/` mappa: `pass.json` váz +
   `icon.png`, `logo.png` (Elysium-logó). A színek már be vannak állítva a kódban
   (fekete alap, piros címkék).
4. A pass frissíthető is (pl. továbbadott jegy érvénytelenítése a telefonon) –
   ehhez később web service URL + push kell, első körben nem szükséges.

**Google Wallet**
1. Ingyenes: pay.google.com/business/console → Google Wallet API bekapcsolása →
   kapsz egy **Issuer ID**-t.
2. Google Cloudban egy szolgáltatásfiók JSON-kulccsal (ez is a `certs/` mappába).
3. Egyszer létre kell hozni egy **EventTicketClass**-t (`elysium_jegy` –
   kiállító neve, logó); utána jegyenként csak egy aláírt JWT-s
   „Save to Google Wallet" link kell – ezt adja a `/wallet/google/<kód>` végpont.
   `npm i jsonwebtoken`.

**Gombképek a frontendhez:** az Apple és a Google is előírja a saját hivatalos
gombját – az Apple „Add to Apple Wallet" badge az Apple Developer oldalról, a
„Save to Google Wallet" gomb a Google Wallet API oldalról tölthető le. A két fájlt
`apple-wallet-badge.svg` és `google-wallet-badge.svg` néven a HTML mellé kell tenni;
amíg nincsenek ott, a gombok szöveges változatban jelennek meg.

## Vásárlói fiókok (profilok)

A publikus oldalon regisztráció + e-mail/jelszó belépés van (nem belépőlinkes).
Élesben ezt a szerver kezeli: `profiles` tábla (e-mail, név, telefon, számlázási
cím, hírlevél), a jelszó **bcrypt**-tel hash-elve (ugyanúgy, mint az admin
belépésnél), munkamenet httpOnly+Secure sütivel. Kell még: regisztrációt
megerősítő e-mail, jelszó-visszaállító link (15 perces, egyszer használható
token), és érdemes a belépési kísérleteket is korlátozni (5 hiba → 15 perc).
A demóban a profil a böngésző demó-adatbázisában él, SHA-256 lenyomattal.

## NAV-adatszolgáltatás és titkosítás (a NAV GitHubja alapján)

A NAV a github.com/nav-gov-hu/Online-Invoice tárhelyen publikálja az Online
Számla rendszer gép-gép (M2M) interfészét: XSD sémák, példa XML-ek és az
interfész-specifikáció (jelenleg v3.0). Két út van:

**A) Számlázz.hu Agent – ez a miénk, ebből NEKÜNK SEMMIT nem kell megépíteni.**
A számlát a Számlázz.hu állítja ki, és a NAV Online Számla felé az
adatszolgáltatást is ő intézi, a saját számlázóprogramjaként. Teendő csak:
Agent-kulcs a .env-ben, és a NAV-nál egyszer a cég adószámához technikai
felhasználó/regisztráció a Számlázz.hu útmutatója szerint.

**B) Ha valaha közvetlenül a NAV API-ra kötnénk (saját számlázómodul):**
- Technikai felhasználó az Online Számla felületen → login + jelszó,
  XML aláírókulcs (signKey) és cserekulcs (exchangeKey).
- Kötelező kriptográfia a v3.0 specifikáció szerint:
  - minden kérésben requestSignature: SHA3-512 hash (kérésazonosító + UTC
    időbélyeg + aláírókulcs, számlabeküldésnél + a base64 számlaadatok
    SHA3-512 hash-ei, indexsorrendben);
  - a jelszó SHA-512 hash-elve megy a kérésben;
  - a tokenExchange-ben kapott token AES-128 ECB módban van titkosítva,
    a cserekulccsal kell visszafejteni, és ~5 percig érvényes;
  - szállítás TLS-en, a számlaadat base64-elt UTF-8 XML (invoiceData).
- Folyamat: tokenExchange → manageInvoice (CREATE/MODIFY/STORNO) →
  queryTransactionStatus az eredményért. Előbb a tesztkörnyezeten:
  api-test.onlineszamla.nav.gov.hu/invoiceService/v3.
- A szoftvert azonosítani kell (softwareId, név, verzió, fejlesztő adatai).
- Kész nyílt könyvtárak is vannak (pl. PHP: pzs/nav-online-invoice), nem
  kell nulláról írni.

A webanalitikai mérőkódok (Meta-pixel, GTM) az admin Mérések oldalán
állíthatók be; a publikus oldal csak teljes sütihozzájárulás után tölti be
őket, és a Purchase eseményt automatikusan küldi.

## Feltöltés GitHubra

A mappa kész git-repó (a `.env`, a kulcsok és az adatbázis ki vannak zárva belőle).
Privát repóba így töltöd fel:

```bash
gh repo create elysium-jegyrendszer --private --source . --push
# vagy kézzel:
git remote add origin git@github.com:SAJAT-FIOK/elysium-jegyrendszer.git
git push -u origin master
```

## TicketSwap-kompatibilitás

A kiküldött jegy-PDF szabványos, feltölthető a TicketSwapra: álló A4, nagy
felbontású (H hibajavítású) QR fehér mezőben, mellette a jegykód szövegesen,
az esemény neve, dátuma, helyszíne és az ár is rajta van – a TicketSwap
ellenőrzésének ennyi kell. Két tudnivaló:
- A TicketSwapon eladott jegyet MI nem tudjuk érvényteleníteni (nincs
  integráció), a kód marad az eredeti. A saját jegypiacunk ezért jobb vétel
  a vevőnek: ott az eladott jegy kódja érvénytelenítődik és a vevő új kódot
  kap. Ezt érdemes kommunikálni.
- Ha később hivatalos partnerség kell: a TicketSwap SecureSwap programja
  API-integrációt kíván (kód-érvénytelenítés + újrakiadás) – a rendszerünk
  jegypiac-logikája pont ezt csinálja, tehát technikailag készen állunk rá.
