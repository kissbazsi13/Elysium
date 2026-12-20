# Vásárlói adatbázis – mit kell csinálni (GDPR-teendők)

Az Elysium Productions Kft. a vásárlói adatok ADATKEZELŐJE – a megfelelés a mi
felelősségünk, nem a fejlesztőé. Jó hír: NAIH-bejelentés, nyilvántartási szám
NEM kell (az a GDPR előtt volt); helyette az alábbi saját dokumentumok és
folyamatok kellenek.

## 1. Dokumentumok (egyszer el kell készíteni)

- **Adatkezelési tevékenységek nyilvántartása (GDPR 30. cikk)** – belső
  táblázat, nem nyilvános, a NAIH kérésére kell tudni megmutatni.
  Soronként: cél, adatkategóriák, jogalap, címzettek, megőrzési idő, védelem.
  A jegyrendszer sorai:
  | Cél | Adatok | Jogalap | Megőrzés |
  |---|---|---|---|
  | Jegyértékesítés, beléptetés | név, e-mail, jegykód | szerződés teljesítése (6. cikk (1) b) | esemény után 5 év (Ptk. elévülés) |
  | Számlázás | név, számlázási cím, (adószám) | jogi kötelezettség (6. cikk (1) c) | 8 év (Számv. tv. 169. §) |
  | Vásárlói fiók | név, e-mail, telefon, cím, jelszó-hash | szerződés / hozzájárulás | fiók törléséig |
  | Hírlevél | név, e-mail | hozzájárulás (6. cikk (1) a + Grt. 6. §) | leiratkozásig |
  | Jegypiac (továbbértékesítés) | eladó + vevő neve, e-mailje, kifizetési adat | szerződés | 8 év (kifizetés bizonylat) |
  | Mérőkódok (pixel, GTM) | sütiazonosítók | hozzájárulás (sütisáv) | hozzájárulás visszavonásáig |
  | Beléptetési napló | jegykód, belépés ideje | jogos érdek (visszaélés-megelőzés) | esemény után 1 év |

- **Adatkezelési tájékoztató frissítése** (elysiumpecs.com/adatkezeles.html):
  egészüljön ki a jegyrendszerrel – kezelt adatok a fenti táblázat szerint,
  adatfeldolgozók felsorolva (lent), érintetti jogok, panaszút (NAIH +
  bíróság). A tájékoztatónak a GDPR 13–14. cikk szerinti elemeket kell fednie.

- **Érintetti kérelmek nyilvántartása** – ki, mikor, mit kért (hozzáférés,
  törlés, helyesbítés), mit válaszoltunk; határidő: 1 hónap.

## 2. Adatfeldolgozói szerződések (GDPR 28. cikk)

Aki a nevünkben kezel adatot, azzal adatfeldolgozói szerződés (DPA) kell –
ezeknél jellemzően az ÁSZF/DPA elfogadása a szerződés, de ellenőrizni kell,
hogy megvan:
- **SimplePay Zrt.** – fizetés (a kereskedői szerződés melléklete fedi)
- **Számlázz.hu (KBOSS.hu Kft.)** – számlázás
- **Rackhost Zrt.** – tárhely/VPS
- **E-mail-küldő** (amelyiket választjuk: Resend/Postmark/Brevo) – jegyküldés
- **Mailchimp** (ha lesz) – hírlevél; EU-n kívüli, ezért SCC-vel
A tájékoztatóban mindet fel kell sorolni címzettként.

## 3. Folyamatok (ezeket kell tudni csinálni)

- **Hozzáférés/adathordozás**: 1 hónapon belül kiadni, mit tárolunk róla
  (az orderGet/profilByEmail erre jó alap).
- **Törlés ("elfeledtetés")**: profilTorles() – a fiókadatok törlődnek, de a
  számlázási adatok 8 évig megőrzendők (ezt a válaszban jelezni kell).
- **Hírlevél**: csak előzetes, önkéntes pipa (előre bepipálni tilos), minden
  levélben leiratkozás-link; a leiratkozás = hozzájárulás visszavonása, azonnal.
- **Adatvédelmi incidens**: ha valószínűleg kockázatos az érintettekre,
  72 órán belül bejelentés a NAIH-nak; incidens-nyilvántartás vezetése.
- **Adattakarékosság**: csak azt kérjük, ami kell (a pénztár most pontosan
  ennyit kér); a kapu csak jegykódot + nevet lát.

## 4. Ami NEM kell nekünk

- NAIH-bejelentés/nyilvántartási szám – megszűnt a GDPR-ral.
- Adatvédelmi tisztviselő (DPO) – nem fő tevékenységünk a tömeges
  megfigyelés/különleges adat kezelése; kijelölése önkéntes.
- Hatásvizsgálat (DPIA) – a sima jegyértékesítés nem magas kockázatú;
  ha később profilozó marketinget vezetnénk be, újra kell értékelni.

## 5. Mit tud már a rendszer ebből

- Titkosított tárolás (db.js: AES-256-GCM + bcrypt + vakindex) – GDPR 32. cikk
  "megfelelő technikai intézkedés".
- Sütisáv elutasítási lehetőséggel; mérőkódok csak "Mindet engedem" után.
- Hírlevél külön, előre be nem pipált checkbox; SimplePay adattovábbítási
  nyilatkozat a pénztárban; auditnapló; szerepkörönkénti hozzáférés.
- GDPR-törlés (profilTorles) a 8 éves számviteli őrzés tiszteletben tartásával.
