# Adattárolás és titkosítás – mi hogyan tárolódik

Amikor a vásárló megadja az adatait (pénztár, regisztráció), ez történik velük:

| Adat | Hogyan tárolódik | Miért így |
|---|---|---|
| Jelszó | **bcrypt hash** (12 kör) – a jelszó maga soha | hash-ből nem állítható vissza |
| E-mail | **AES-256-GCM** titkosítva **+ HMAC vakindex** | kereshető marad, de a DB-ben nincs nyers cím |
| Név, telefon, számlázási cím | **AES-256-GCM**, mezőnként saját IV | adatlopásnál a fájl önmagában olvashatatlan |
| Céges számlaadatok (cégnév, adószám) | AES-256-GCM | ugyanaz |
| Jegykód (QR), összegek, időpontok, státusz | nyíltan | nem személyes adatok; beléptetéshez, kimutatáshoz kellenek |
| Bankkártyaadat | **nálunk soha** – a SimplePay kezeli | PCI DSS a SimplePay oldalán |
| Számla PDF | a Számlázz.hu-nál | ő a számlázóprogram |
| Auditnapló | nyers személyes adat nélkül (pl. „…4512 kulcs beállítva") | a napló maga ne legyen szivárgási pont |

## Kulcskezelés

- `DATA_KEY` (titkosítás) és `INDEX_KEY` (vakindex) a `.env`-ben, generálás:
  `openssl rand -hex 32`. A `.env` jogosultsága `chmod 600`, és **soha nem kerül gitbe**
  (`.gitignore` kizárja).
- Az adatbázisfájl és a kulcs **soha nem kerül ugyanarra a mentésre** – a kettő együtt
  adja ki az adatot.
- Kulcscsere: a mezők `v1:` előtaggal vannak verziózva; rotációnál új `v2` kulccsal kell
  újratitkosítani egy végigolvasó szkripttel, a régi kulcs addig olvasásra marad.

## Szállítás közben

- A böngésző és a szerver között mindent TLS véd (Caddy automata HTTPS + HSTS,
  lásd OLVASS-EL.md).
- A kártyaadatot a vásárló a SimplePay oldalán adja meg, hozzánk el sem jut.
- A SimplePay IPN-t HMAC-SHA384 aláírás-ellenőrzés fogadja (server.js), időzítés-biztos
  összehasonlítással.

## GDPR-teendők, amiket a kód már tud

- **Elfeledtetés** (`profilTorles`): a profil személyes mezőit kiüríti. A rendelések
  számlázási adatai a számviteli törvény miatt **8 évig** megőrzendők – a kérelmezőnek
  ezt jelezni kell, és 8 év után törölhetők véglegesen.
- **Adattakarékosság**: a kapu (beléptető) csak a jegykódot és a jegytulajdonos nevét
  kapja meg, a vásárló elérhetőségeit nem.
- **Hozzáférés**: az admin szerepkörök (Tulajdonos / Szerkesztő / Statisztika / Promóter /
  Beléptető) eleve szűkítik, ki mit lát; minden admin-művelet naplózott.

## Mit NE csinálj

- Ne tedd a `.env`-et, a `certs/` mappát vagy az `elysium.db`-t gitbe (a `.gitignore`
  ezt megakadályozza, ne vedd ki belőle).
- Ne naplózz nyers e-mail-címet vagy nevet – a `log()` hívásokba maszkolt érték menjen.
- Ne küldj személyes adatot URL-paraméterben.

## NAV által előírt titkosítás (nav-crypto.js)

A NAV GitHubján (github.com/nav-gov-hu) nincs külön „titkosítás" repó – az
előírások az **Online-Invoice** repó v3.0 interfész-specifikációjában vannak,
és a NAV-kommunikációt védik. Ezeket a `nav-crypto.js` kész modulként
tartalmazza:

| Előírás | Mit véd | Implementáció |
|---|---|---|
| `passwordHash` – SHA-512, nagybetűs hex | a technikai felhasználó jelszava sosem utazik nyersen | `passwordHash()` |
| `requestSignature` – SHA3-512 (kérésazonosító + időbélyeg + aláírókulcs + műveletenként SHA3-512(művelet + base64 számlaadat)) | minden kérés sértetlensége és eredete igazolt | `requestSignature()`, `keresFejlec()` |
| `exchangeToken` – AES-128 ECB, a cserekulccsal visszafejtve, ~5 perc érvényesség | a számlabeküldési token lehallgatás ellen | `decodeExchangeToken()` |

Önteszt: `node nav-crypto.js` (ismert SHA-512/SHA3-512 tesztvektorok + AES
oda-vissza). Amíg a Számlázz.hu Agent számláz, ezt ő végzi helyettünk – a
modul akkor kell, ha közvetlenül a NAV API-ra kötünk (előbb a
tesztkörnyezeten: api-test.onlineszamla.nav.gov.hu/invoiceService/v3).
