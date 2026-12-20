/* =============================================================================
   NAV ONLINE SZÁMLA – ELŐÍRT KRIPTOGRÁFIA (Online-Invoice v3.0 specifikáció)
   Forrás: github.com/nav-gov-hu/Online-Invoice  (docs/API docs/hu,
   "Online Szamla_interfesz specifikáció_HU_v3.0")

   Ez a modul a NAV felé menő adatszolgáltatás VÉDELMÉT adja: minden kérés
   sértetlenségét aláírás (requestSignature) igazolja, a jelszó csak hash-ként
   utazik, a számlabeküldéshez kapott token pedig titkosítva érkezik.
   (A vásárlóink adatait a saját adatbázisunkban a db.js védi – a kettő együtt
   fedi le az adatvédelmet: NAV-kommunikáció + saját tárolás.)

   Amíg a Számlázz.hu Agent számláz, ezt ő csinálja helyettünk; a modul arra
   van itt, hogy ha valaha közvetlenül a NAV API-ra kötünk, kész legyen.

   A spec szerinti három előírás:
   1. passwordHash: a technikai felhasználó jelszavának SHA-512 hash-e,
      NAGYBETŰS hexben.
   2. requestSignature: SHA3-512 hash NAGYBETŰS hexben, ebből:
        requestId + timestamp(yyyyMMddHHmmss, UTC, elválasztók nélkül) + signKey
      számlabeküldésnél (manageInvoice) utána fűzve indexsorrendben minden
      művelet SHA3-512 hash-e: SHA3-512(invoiceOperation + base64 invoiceData).
   3. exchangeToken: a tokenExchange válaszában AES-128 ECB móddal titkosítva
      jön, a technikai felhasználó cserekulcsával (exchangeKey) kell
      visszafejteni; ~5 percig érvényes.
   ============================================================================= */
"use strict";
const crypto = require("crypto");

/* 1. Jelszó-hash: SHA-512, nagybetűs hex. */
function passwordHash(jelszo) {
  return crypto.createHash("sha512").update(jelszo, "utf8").digest("hex").toUpperCase();
}

/* Időbélyeg a kéréshez (UTC) és az aláíráshoz (maszk: yyyyMMddHHmmss). */
function timestamp() {
  return new Date().toISOString().replace(/\.\d+Z$/, "Z"); // pl. 2026-12-18T10:00:00Z
}
function tsMask(isoTs) {
  return String(isoTs).replace(/[-:TZ.]/g, "").slice(0, 14); // 20261218100000
}

/* Kérésazonosító: 1–30 karakter, [A-Za-z0-9+/=_-], kérésenként egyedi. */
function requestId() {
  return "ELY" + crypto.randomBytes(12).toString("hex").toUpperCase().slice(0, 24);
}

const sha3 = s => crypto.createHash("sha3-512").update(s, "utf8").digest("hex").toUpperCase();

/* 2. requestSignature.
   muveletek: [{ operation: "CREATE"|"MODIFY"|"STORNO", invoiceDataB64: "..." }]
   Lekérdező műveleteknél (token, státusz) üresen marad. */
function requestSignature(reqId, isoTs, signKey, muveletek = []) {
  const reszHashek = muveletek.map(m => sha3(m.operation + m.invoiceDataB64)).join("");
  return sha3(reqId + tsMask(isoTs) + signKey + reszHashek);
}

/* 3. exchangeToken visszafejtése: AES-128 ECB, a 16 karakteres exchangeKey-jel. */
function decodeExchangeToken(encodedTokenB64, exchangeKey) {
  const d = crypto.createDecipheriv("aes-128-ecb", Buffer.from(exchangeKey, "utf8"), null);
  d.setAutoPadding(true);
  return Buffer.concat([d.update(Buffer.from(encodedTokenB64, "base64")), d.final()]).toString("utf8");
}

/* A számlaadat (invoiceData XML) base64-elése beküldéshez. */
const invoiceDataB64 = xml => Buffer.from(xml, "utf8").toString("base64");

/* Egy manageInvoice kérés aláírásra kész fejléce – a hívó dolga az XML-be
   illesztés és a HTTPS POST a NAV felé (teszt: api-test.onlineszamla.nav.gov.hu). */
function keresFejlec({ login, jelszo, taxNumber, signKey }, muveletek = []) {
  const reqId = requestId(), ts = timestamp();
  return {
    requestId: reqId,
    timestamp: ts,
    login,
    passwordHash: passwordHash(jelszo),
    taxNumber,
    requestSignature: requestSignature(reqId, ts, signKey, muveletek),
  };
}

module.exports = { passwordHash, requestId, timestamp, tsMask, requestSignature, decodeExchangeToken, invoiceDataB64, keresFejlec, sha3 };

/* Önteszt: node nav-crypto.js */
if (require.main === module) {
  // SHA-512 / SHA3-512 ismert tesztvektorok ellen
  const ok1 = passwordHash("abc").startsWith("DDAF35A193617ABA");
  const ok2 = sha3("") === "A69F73CCA23A9AC5C8B567DC185A756E97C982164FE25859E0D1DCC1475C80A615B2123AF1F5F94C11E3E9402C3AC558F500199D95B6D3E301758586281DCD26";
  // AES-128-ECB oda-vissza
  const kulcs = "1234567890ABCDEF";
  const c = crypto.createCipheriv("aes-128-ecb", Buffer.from(kulcs), null);
  const titkos = Buffer.concat([c.update("tokenPROBA42", "utf8"), c.final()]).toString("base64");
  const ok3 = decodeExchangeToken(titkos, kulcs) === "tokenPROBA42";
  // aláírás determinisztikus és formátumhelyes
  const s = requestSignature("RID123", "2026-12-18T10:00:00Z", "sign-key", [{ operation: "CREATE", invoiceDataB64: "QWJjZDEyMzQ=" }]);
  const ok4 = /^[0-9A-F]{128}$/.test(s) && s === requestSignature("RID123", "2026-12-18T10:00:00Z", "sign-key", [{ operation: "CREATE", invoiceDataB64: "QWJjZDEyMzQ=" }]);
  console.log("SHA-512 vektor:", ok1, "| SHA3-512 vektor:", ok2, "| AES-128-ECB oda-vissza:", ok3, "| requestSignature:", ok4);
  if (!(ok1 && ok2 && ok3 && ok4)) process.exit(1);
}
