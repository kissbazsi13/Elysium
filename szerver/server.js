/* =============================================================================
   ELYSIUM JEGYRENDSZER – SZERVEROLDALI VÁZ (Node.js 20+, Express)

   Ez a réteg őrzi az ÖSSZES titkot. A böngészőbe (frontend) ebből semmi nem
   kerül ki: se kulcs, se jelszó-lenyomat, se SimplePay-titok.

   Titkok helye: .env fájl (lásd .env.example) vagy a szolgáltató titoktára.
   A .env SOHA nem kerül gitbe (.gitignore!).

   Futtatás:  npm i express dotenv bcrypt better-sqlite3
              node server.js
   Élesben:   systemd vagy pm2 alatt, HTTPS-t adó reverse proxy (Caddy/nginx)
              mögött. A Caddy automatikus Let's Encrypt tanúsítványt ad.
   ============================================================================= */
require("dotenv").config();
const express = require("express");
const crypto = require("crypto");
const bcrypt = require("bcrypt");

/* ---- Indulási ellenőrzés: titok nélkül el sem indul ---------------------- */
const KELL = ["SIMPLEPAY_MERCHANT", "SIMPLEPAY_SECRET_KEY", "SZAMLAZZ_AGENT_KEY", "SESSION_SECRET", "ADMIN_EMAIL", "ADMIN_PW_HASH"];
for (const k of KELL) if (!process.env[k]) { console.error(`HIÁNYZÓ TITOK: ${k} – töltsd ki a .env fájlt (.env.example a minta)`); process.exit(1); }

const app = express();
app.disable("x-powered-by");

/* ---- Biztonsági fejlécek minden válaszra ---------------------------------- */
app.use((req, res, next) => {
  res.set({
    "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "SAMEORIGIN",           // az embed=1 jegyboltnak külön, lazított route kell
    "Referrer-Policy": "strict-origin-when-cross-origin",
  });
  next();
});

/* =============================================================================
   1. SIMPLEPAY IPN – a fizetés visszaigazolása
   A SimplePay v2 minden üzenetet HMAC-SHA384 aláírással küld a Signature
   fejlécben. Az aláírást a NYERS törzsön ellenőrizzük, a titkos kulccsal.
   Részletek: SimplePay v2 fejlesztői dokumentáció (simplepay.hu).
   ============================================================================= */
app.post("/api/simplepay/ipn", express.raw({ type: "*/*" }), (req, res) => {
  const vart = crypto.createHmac("sha384", process.env.SIMPLEPAY_SECRET_KEY).update(req.body).digest("base64");
  const kapott = req.get("Signature") || "";
  if (!biztonsagosEgyezes(vart, kapott)) return res.status(401).end(); // hamis hívás: eldobjuk
  const ipn = JSON.parse(req.body.toString("utf8"));
  // TODO: rendelés állapotának átállítása az adatbázisban (orderRef alapján), jegyek élesítése, e-mail küldés
  szamlaSorbaAllit(ipn.orderRef);
  // A SimplePay aláírt nyugtát vár vissza (receiveDate-tel kiegészítve):
  const valasz = JSON.stringify({ ...ipn, receiveDate: new Date().toISOString() });
  res.set("Signature", crypto.createHmac("sha384", process.env.SIMPLEPAY_SECRET_KEY).update(valasz).digest("base64"));
  res.type("application/json").send(valasz);
});

/* =============================================================================
   1/b. SIMPLEPAY FIZETÉS INDÍTÁSA (v2 Start) – SANDBOXRA ÁLLÍTVA
   .env: SIMPLEPAY_SANDBOX=1 → sandbox.simplepay.hu (tesztkártyákkal), 0 → éles.
   A kérés törzsét HMAC-SHA384-gyel írjuk alá a Signature fejlécben, a válasz
   aláírását ugyanígy ellenőrizzük. A vásárló a kapott paymentUrl-re kerül át,
   a kártyaadatok végig a SimplePay oldalán maradnak.
   ============================================================================= */
const SP_BASE = () => (process.env.SIMPLEPAY_SANDBOX === "0"
  ? "https://secure.simplepay.hu/payment/v2"
  : "https://sandbox.simplepay.hu/payment/v2");
const spAlairas = (szoveg) => crypto.createHmac("sha384", process.env.SIMPLEPAY_SECRET_KEY).update(szoveg, "utf8").digest("base64");

app.post("/api/fizetes/start", express.json(), async (req, res) => {
  try {
    const { orderRef, total, email } = req.body || {};
    if (!orderRef || !total || !email) return res.status(400).json({ hiba: "orderRef, total és email kell" });
    // TODO: a total-t a SZERVER számolja újra az adatbázisból (sose bízz a böngészőből jött összegben)
    const kere = JSON.stringify({
      salt: crypto.randomBytes(16).toString("hex"),
      merchant: process.env.SIMPLEPAY_MERCHANT,
      orderRef,
      currency: "HUF",
      customerEmail: email,
      language: "HU",
      sdkVersion: "elysium-jegyrendszer-0.1",
      methods: ["CARD"],
      total: String(total),
      timeout: new Date(Date.now() + 30 * 60e3).toISOString().replace(/\.\d+Z$/, "+00:00"),
      urls: {
        success: process.env.BASE_URL + "/fizetes/vissza",
        fail:    process.env.BASE_URL + "/fizetes/vissza",
        cancel:  process.env.BASE_URL + "/fizetes/vissza",
        timeout: process.env.BASE_URL + "/fizetes/vissza",
      },
    });
    const valasz = await fetch(SP_BASE() + "/start", {
      method: "POST",
      headers: { "Content-Type": "application/json", Signature: spAlairas(kere) },
      body: kere,
    });
    const szoveg = await valasz.text();
    const kapottAlairas = valasz.headers.get("signature") || "";
    if (!biztonsagosEgyezes(spAlairas(szoveg), kapottAlairas))
      return res.status(502).json({ hiba: "A SimplePay válaszának aláírása nem stimmel" });
    const adat = JSON.parse(szoveg);
    if (adat.errorCodes) return res.status(400).json({ hiba: "SimplePay-hiba", kodok: adat.errorCodes });
    res.json({ paymentUrl: adat.paymentUrl, transactionId: adat.transactionId });
  } catch (e) { console.error("simplepay start hiba:", e.message); res.status(500).json({ hiba: "Nem sikerült elindítani a fizetést" }); }
});

/* Visszatérő URL: a SimplePay r= (base64 JSON) + s= (aláírás) paraméterrel hoz
   vissza. Itt csak tájékoztatunk – a rendelés VÉGSŐ állapotát mindig az IPN
   állítja be, mert a vásárló be sem biztos, hogy visszaér ide. */
app.get("/fizetes/vissza", (req, res) => {
  try {
    const r = String(req.query.r || ""), s = String(req.query.s || "");
    if (!biztonsagosEgyezes(spAlairas(r), s)) return res.status(400).send("Hibás aláírás");
    const adat = JSON.parse(Buffer.from(r, "base64").toString("utf8")); // {r:válaszkód, t:tranzakció, e:esemény, o:orderRef}
    const ok = adat.e === "SUCCESS";
    res.redirect("/#/" + (ok ? "koszonjuk/" + encodeURIComponent(adat.o) : "fizetes-sikertelen"));
  } catch (e) { res.status(400).send("Hibás visszatérési adat"); }
});

/* Időzítés-biztos összehasonlítás – a sima === ellen időzítéses találgatás megy */
function biztonsagosEgyezes(a, b) {
  const A = Buffer.from(String(a)), B = Buffer.from(String(b));
  return A.length === B.length && crypto.timingSafeEqual(A, B);
}

/* =============================================================================
   2. SZÁMLÁZZ.HU SZÁMLA AGENT – számlázás sorban, újrapróbálkozással
   A kulcs csak itt él (process.env), a böngésző soha nem látja.
   Éles rendszerben a sor adatbázisban legyen (pl. SQLite/Postgres tábla),
   hogy újraindítás után is megmaradjon – ez a váz a mintát mutatja.
   ============================================================================= */
const szamlaSor = [];
function szamlaSorbaAllit(orderRef, kiserlet = 0) { szamlaSor.push({ orderRef, kiserlet }); }
setInterval(async () => {
  const t = szamlaSor.shift(); if (!t) return;
  try {
    await szamlaKiallit(t.orderRef);
  } catch (e) {
    console.error("Számlázás hiba:", t.orderRef, e.message);
    if (t.kiserlet < 8) setTimeout(() => szamlaSorbaAllit(t.orderRef, t.kiserlet + 1), 60_000 * (t.kiserlet + 1));
    else console.error("FELADVA, kézi beavatkozás kell:", t.orderRef); // + riasztás e-mailben
  }
}, 2000);

async function szamlaKiallit(orderRef) {
  const r = {/* TODO: rendelés betöltése az adatbázisból orderRef alapján */};
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<xmlszamla xmlns="http://www.szamlazz.hu/xmlszamla">
  <beallitasok>
    <szamlaagentkulcs>${process.env.SZAMLAZZ_AGENT_KEY}</szamlaagentkulcs>
    <eszamla>true</eszamla><szamlaLetoltes>false</szamlaLetoltes>
  </beallitasok>
  <fejlec><fizmod>Bankkártya (SimplePay)</fizmod><penznem>HUF</penznem>
    <szamlaszamElotag>${process.env.SZAMLA_ELOTAG || "ELY"}</szamlaszamElotag><fizetve>true</fizetve></fejlec>
  <elado></elado>
  <vevo><nev><!-- vevő neve --></nev><email><!-- vevő e-mail --></email><sendEmail>true</sendEmail></vevo>
  <tetelek><!-- tétel: jegytípus, darab, bruttó ár, 27% áfa --></tetelek>
</xmlszamla>`;
  const form = new FormData();
  form.set("action-xmlagentxmlfile", new Blob([xml], { type: "application/xml" }), "szamla.xml");
  const valasz = await fetch("https://www.szamlazz.hu/szamla/", { method: "POST", body: form });
  const hiba = valasz.headers.get("szlahu_error");
  if (hiba) throw new Error(hiba);
  return valasz.headers.get("szlahu_szamlaszam"); // pl. ELY-2026-00123 → adatbázisba
}

/* =============================================================================
   3. ADMIN BELÉPÉS – bcrypt a szerveren, httpOnly süti, zárolás
   A böngésző csak a jelszót küldi be HTTPS-en; lenyomat, összevetés,
   munkamenet mind itt történik. A frontendben SEMMILYEN jelszó-lenyomat nincs.
   Jelszólenyomat készítése:  node -e "require('bcrypt').hash('AJelszó',12).then(console.log)"
   ============================================================================= */
const hibasProba = new Map(); // email -> {db, eddig}
app.post("/api/admin/login", express.json(), async (req, res) => {
  const { email, jelszo } = req.body || {};
  const z = hibasProba.get(email) || { db: 0, eddig: 0 };
  if (z.db >= 5 && Date.now() < z.eddig) return res.status(429).json({ hiba: "Túl sok próbálkozás, várj 15 percet." });
  const jo = email === process.env.ADMIN_EMAIL && await bcrypt.compare(String(jelszo || ""), process.env.ADMIN_PW_HASH);
  if (!jo) { hibasProba.set(email, { db: z.db + 1, eddig: Date.now() + 15 * 60_000 }); return res.status(401).json({ hiba: "Hibás e-mail-cím vagy jelszó" }); }
  hibasProba.delete(email);
  const sid = crypto.randomBytes(32).toString("hex"); // TODO: munkamenet-táblába, lejárattal
  res.cookie?.("sid", sid, { httpOnly: true, secure: true, sameSite: "lax", maxAge: 12 * 3600_000 })
    ?? res.set("Set-Cookie", `sid=${sid}; HttpOnly; Secure; SameSite=Lax; Max-Age=43200; Path=/`);
  res.json({ ok: true });
});

/* =============================================================================
   4. WALLET-JEGYEK – Apple Wallet (.pkpass) és Google Wallet
   Apple:  kell Apple Developer tagság (évi 99 USD), egy Pass Type ID
           (pl. pass.com.elysiumpecs.jegy) + a hozzá tartozó tanúsítvány és az
           Apple WWDR köztes tanúsítvány.   npm i passkit-generator
   Google: Google Wallet API + szolgáltatásfiók (ingyenes). Egyszer kell egy
           EventTicketClass (kiállító, logó), utána jegyenként egy aláírt JWT-s
           "Save to Google Wallet" link.    npm i jsonwebtoken
   Amíg a .env-ben nincsenek kitöltve, a végpontok 503-at adnak – a rendszer
   többi része enélkül is működik.
   ============================================================================= */
const fs = require("fs");

app.get("/wallet/apple/:kod", async (req, res) => {
  if (!process.env.APPLE_PASS_CERT) return res.status(503).send("Apple Wallet nincs beállítva (.env)");
  try {
    const jegy = { esemenyNev: "", datum: "", helyszin: "", jegytipus: "", nev: "" }; // TODO: adatbázisból a kód alapján
    const { PKPass } = require("passkit-generator");
    const pass = await PKPass.from({
      model: __dirname + "/pass-minta", // mappa: pass.json váz + icon.png, logo.png (Elysium-logó)
      certificates: {
        wwdr: fs.readFileSync(process.env.APPLE_WWDR_CERT),
        signerCert: fs.readFileSync(process.env.APPLE_PASS_CERT),
        signerKey: fs.readFileSync(process.env.APPLE_PASS_KEY),
        signerKeyPassphrase: process.env.APPLE_PASS_KEY_JELSZO || undefined,
      },
    }, {
      serialNumber: req.params.kod,
      description: jegy.esemenyNev || "Elysium jegy",
      organizationName: "Elysium Productions Kft.",
      passTypeIdentifier: process.env.APPLE_PASS_TYPE_ID,
      teamIdentifier: process.env.APPLE_TEAM_ID,
      backgroundColor: "rgb(16,16,20)", foregroundColor: "rgb(255,255,255)", labelColor: "rgb(197,0,0)",
    });
    pass.type = "eventTicket";
    pass.setBarcodes({ message: req.params.kod, format: "PKBarcodeFormatQR", messageEncoding: "iso-8859-1" });
    pass.primaryFields.push({ key: "esemeny", label: "ESEMÉNY", value: jegy.esemenyNev });
    pass.secondaryFields.push({ key: "datum", label: "DÁTUM", value: jegy.datum }, { key: "helyszin", label: "HELYSZÍN", value: jegy.helyszin });
    pass.auxiliaryFields.push({ key: "tipus", label: "JEGYTÍPUS", value: jegy.jegytipus }, { key: "nev", label: "NÉV", value: jegy.nev });
    res.type("application/vnd.apple.pkpass")
      .set("Content-Disposition", `attachment; filename="${req.params.kod}.pkpass"`)
      .send(pass.getAsBuffer());
  } catch (e) { console.error("pkpass hiba:", e.message); res.status(500).send("Nem sikerült a pass elkészítése"); }
});

app.get("/wallet/google/:kod", (req, res) => {
  if (!process.env.GOOGLE_WALLET_ISSUER_ID) return res.status(503).send("Google Wallet nincs beállítva (.env)");
  try {
    const jwt = require("jsonwebtoken");
    const sa = JSON.parse(fs.readFileSync(process.env.GOOGLE_SA_KULCS, "utf8")); // szolgáltatásfiók JSON-kulcsa
    const objektum = {
      id: `${process.env.GOOGLE_WALLET_ISSUER_ID}.${req.params.kod}`,
      classId: `${process.env.GOOGLE_WALLET_ISSUER_ID}.elysium_jegy`, // az egyszer létrehozott EventTicketClass
      state: "ACTIVE",
      barcode: { type: "QR_CODE", value: req.params.kod },
      // TODO: eventName, dateTime, venue, ticketHolderName az adatbázisból
    };
    const token = jwt.sign(
      { iss: sa.client_email, aud: "google", typ: "savetowallet", payload: { eventTicketObjects: [objektum] } },
      sa.private_key, { algorithm: "RS256" }
    );
    res.redirect("https://pay.google.com/gp/v/save/" + token);
  } catch (e) { console.error("google wallet hiba:", e.message); res.status(500).send("Nem sikerült a Wallet-link elkészítése"); }
});

/* A statikus fájlok (a két HTML) kiszolgálása; az admin HTML-t élesben
   érdemes csak bejelentkezett munkamenetnek adni. */
app.use(express.static(__dirname + "/public"));

app.listen(process.env.PORT || 3000, () => console.log("Elysium szerver fut:", process.env.PORT || 3000));
