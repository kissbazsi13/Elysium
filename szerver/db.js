/* =============================================================================
   ELYSIUM – ADATTÁROLÁS ÉS TITKOSÍTÁS
   Mit véd ez a modul: amikor a vásárló megadja az adatait (név, e-mail,
   telefon, számlázási cím, jelszó), azok itt kerülnek adatbázisba.
   - jelszó: SOHA nem tárolódik, csak bcrypt-hash (lásd profilCreate)
   - név / telefon / számlázási cím: AES-256-GCM mezőszintű titkosítással
   - e-mail: titkosítva + HMAC "vakindex", hogy kereshető maradjon úgy,
     hogy a nyers cím nincs az adatbázisban
   - jegykód, összegek, időpontok: nyíltan (nem személyes adatok, ezek
     kellenek a beléptetéshez és a kimutatásokhoz)
   Kulcsok: .env -> DATA_KEY (titkosítás), INDEX_KEY (vakindex), külön a
   mentésektől. Az adatbázisfájl + a kulcs együtt adja ki az adatot, ezért
   a kettőt soha nem mentjük egy helyre.
   npm i better-sqlite3 bcrypt
   ============================================================================= */
"use strict";
const crypto = require("crypto");
const bcrypt = require("bcrypt");
const Database = require("better-sqlite3");

/* ---------- kulcsok ---------- */
function kulcs(nev, meret = 32) {
  const hex = process.env[nev];
  if (!hex || Buffer.from(hex, "hex").length !== meret)
    throw new Error(nev + " hiányzik vagy nem " + meret * 2 + " hex karakter (.env) – generálás: openssl rand -hex " + meret);
  return Buffer.from(hex, "hex");
}
const DATA_KEY  = () => kulcs("DATA_KEY");   // AES-256-GCM mezőtitkosítás
const INDEX_KEY = () => kulcs("INDEX_KEY");  // HMAC vakindex (keresés)

/* ---------- mezőszintű titkosítás: AES-256-GCM ----------
   Formátum: v1:<iv b64>:<auth tag b64>:<titkosított b64>
   Minden mező saját véletlen IV-t kap; a GCM auth tag a módosítást is jelzi. */
function enc(szoveg) {
  if (szoveg === null || szoveg === undefined || szoveg === "") return "";
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", DATA_KEY(), iv);
  const titkos = Buffer.concat([c.update(String(szoveg), "utf8"), c.final()]);
  return "v1:" + iv.toString("base64") + ":" + c.getAuthTag().toString("base64") + ":" + titkos.toString("base64");
}
function dec(tarolt) {
  if (!tarolt) return "";
  const [v, iv, tag, adat] = String(tarolt).split(":");
  if (v !== "v1") throw new Error("Ismeretlen titkosítási verzió: " + v);
  const d = crypto.createDecipheriv("aes-256-gcm", DATA_KEY(), Buffer.from(iv, "base64"));
  d.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([d.update(Buffer.from(adat, "base64")), d.final()]).toString("utf8");
}
/* Vakindex: HMAC-SHA256 a normalizált e-mailből. Determinisztikus, tehát
   kereshető (WHERE email_idx = ?), de a kulcs nélkül nem fordítható vissza. */
const emailIdx = email => crypto.createHmac("sha256", INDEX_KEY()).update(String(email).trim().toLowerCase()).digest("hex");

/* ---------- séma ---------- */
const db = new Database(process.env.DB_FILE || "elysium.db");
db.pragma("journal_mode = WAL");
db.exec(`
CREATE TABLE IF NOT EXISTS profiles (
  id INTEGER PRIMARY KEY,
  email_idx TEXT UNIQUE NOT NULL,   -- HMAC vakindex (keresés)
  email_enc TEXT NOT NULL,          -- AES-256-GCM
  nev_enc TEXT, telefon_enc TEXT, szamlazasi_cim_enc TEXT,
  pw_hash TEXT,                     -- bcrypt
  hirlevel INTEGER DEFAULT 0,
  letrehozva INTEGER NOT NULL,
  torolve INTEGER                   -- GDPR-törlés időpontja (soft delete a számviteli őrzés alatt)
);
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,              -- EL-XXXXXX
  event_id TEXT NOT NULL,
  email_idx TEXT NOT NULL,
  email_enc TEXT NOT NULL, nev_enc TEXT, telefon_enc TEXT, szamlazasi_cim_enc TEXT,
  ceges_enc TEXT,                   -- cégnév+adószám JSON, titkosítva (ha kértek céges számlát)
  osszeg INTEGER NOT NULL, kezelesi_dij INTEGER NOT NULL, kedvezmeny INTEGER DEFAULT 0,
  statusz TEXT NOT NULL, fizetes TEXT, szamla_szam TEXT,
  letrehozva INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS orders_email ON orders(email_idx);
CREATE TABLE IF NOT EXISTS tickets (
  kod TEXT PRIMARY KEY,             -- QR-kód tartalma (nem személyes adat)
  order_id TEXT NOT NULL REFERENCES orders(id),
  tipus TEXT NOT NULL, ar INTEGER NOT NULL,
  nev_enc TEXT,                     -- jegytulajdonos neve titkosítva
  ervenyes INTEGER DEFAULT 1, belepett INTEGER
);
CREATE TABLE IF NOT EXISTS naplo (
  id INTEGER PRIMARY KEY, mikor INTEGER NOT NULL, ki TEXT NOT NULL,
  mit TEXT NOT NULL                 -- auditnapló: sosem tartalmaz nyers személyes adatot
);
`);

/* ---------- profilok ---------- */
const BCRYPT_KOR = 12;
async function profilCreate({ email, nev, jelszo, telefon, cim, hirlevel }) {
  const pw = jelszo ? await bcrypt.hash(jelszo, BCRYPT_KOR) : null;
  db.prepare(`INSERT INTO profiles (email_idx,email_enc,nev_enc,telefon_enc,szamlazasi_cim_enc,pw_hash,hirlevel,letrehozva)
              VALUES (?,?,?,?,?,?,?,?)`)
    .run(emailIdx(email), enc(email), enc(nev), enc(telefon), enc(cim), pw, hirlevel ? 1 : 0, Date.now());
}
function profilByEmail(email) {
  const r = db.prepare("SELECT * FROM profiles WHERE email_idx=? AND torolve IS NULL").get(emailIdx(email));
  if (!r) return null;
  return { id: r.id, email: dec(r.email_enc), nev: dec(r.nev_enc), telefon: dec(r.telefon_enc),
           szamlazasiCim: dec(r.szamlazasi_cim_enc), hirlevel: !!r.hirlevel, pwHash: r.pw_hash };
}
async function profilLogin(email, jelszo) {
  const p = profilByEmail(email);
  if (!p || !p.pwHash) return null;
  return (await bcrypt.compare(jelszo, p.pwHash)) ? p : null;   // időzítés-biztos összevetés
}
/* GDPR "elfeledtetés": a profil személyes mezőit felülírjuk, a rendelésekben a
   számlázási adatok a számviteli törvény szerint 8 évig megőrzendők – ezt a
   kérelmezőnek jelezni kell. */
function profilTorles(email) {
  db.prepare(`UPDATE profiles SET email_enc='', nev_enc='', telefon_enc='', szamlazasi_cim_enc='',
              pw_hash=NULL, torolve=? WHERE email_idx=?`).run(Date.now(), emailIdx(email));
}

/* ---------- rendelés mentése fizetés után (az IPN-kezelőből hívandó) ---------- */
function orderSave(o) {
  const be = db.transaction(() => {
    db.prepare(`INSERT INTO orders (id,event_id,email_idx,email_enc,nev_enc,telefon_enc,szamlazasi_cim_enc,ceges_enc,
                osszeg,kezelesi_dij,kedvezmeny,statusz,fizetes,letrehozva)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(o.id, o.eventId, emailIdx(o.email), enc(o.email), enc(o.nev), enc(o.telefon), enc(o.cim),
           o.ceges ? enc(JSON.stringify(o.ceges)) : "", o.osszeg, o.dij, o.kedvezmeny || 0, "sikeres", o.fizetes, Date.now());
    for (const t of o.jegyek)
      db.prepare("INSERT INTO tickets (kod,order_id,tipus,ar,nev_enc) VALUES (?,?,?,?,?)")
        .run(t.kod, o.id, t.tipus, t.ar, enc(t.nev));
  });
  be();
}
function orderGet(id) {
  const r = db.prepare("SELECT * FROM orders WHERE id=?").get(id);
  if (!r) return null;
  const jegyek = db.prepare("SELECT * FROM tickets WHERE order_id=?").all(id)
    .map(t => ({ kod: t.kod, tipus: t.tipus, ar: t.ar, nev: dec(t.nev_enc), ervenyes: !!t.ervenyes }));
  return { id: r.id, eventId: r.event_id, email: dec(r.email_enc), nev: dec(r.nev_enc),
           cim: dec(r.szamlazasi_cim_enc), osszeg: r.osszeg, statusz: r.statusz, jegyek };
}

/* ---------- beléptetés: a kapu csak a kódot látja ---------- */
function belepes(kod) {
  const t = db.prepare("SELECT * FROM tickets WHERE kod=?").get(kod);
  if (!t || !t.ervenyes) return { ok: false, miert: t ? "érvénytelen" : "nincs ilyen jegy" };
  if (t.belepett) return { ok: false, miert: "már belépett", mikor: t.belepett };
  db.prepare("UPDATE tickets SET belepett=? WHERE kod=?").run(Date.now(), kod);
  return { ok: true, nev: dec(t.nev_enc), tipus: t.tipus };
}

function log(ki, mit) { db.prepare("INSERT INTO naplo (mikor,ki,mit) VALUES (?,?,?)").run(Date.now(), ki, mit); }

module.exports = { profilCreate, profilByEmail, profilLogin, profilTorles, orderSave, orderGet, belepes, log, enc, dec, emailIdx };
