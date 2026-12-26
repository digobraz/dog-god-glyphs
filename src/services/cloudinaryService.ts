import { SUPABASE_URL, SUPABASE_ANON_KEY, CLOUDINARY_CLOUD, CLOUDINARY_PRESET } from '@/lib/env';

const CLOUD = CLOUDINARY_CLOUD;
const PRESET = CLOUDINARY_PRESET;
const BASE_URL = `https://res.cloudinary.com/${CLOUD}/image/upload`;
const UPLOAD_URL = `https://api.cloudinary.com/v1_1/${CLOUD}/image/upload`;
const RAW_UPLOAD_URL = `https://api.cloudinary.com/v1_1/${CLOUD}/raw/upload`;

export type CloudinaryResult = { publicId: string; secureUrl: string };

const UPLOAD_TIMEOUT_MS = 60_000;

async function uploadBlob(blob: Blob, folder: string, publicId: string): Promise<CloudinaryResult> {
  const fd = new FormData();
  fd.append('file', blob, `${publicId}.webp`);
  fd.append('upload_preset', PRESET);
  fd.append('folder', folder);
  fd.append('public_id', publicId);

  // Strop na nahrávanie: `fetch` sám nevyprší, takže zamrznuté spojenie (tunel, uspatá appka)
  // držalo „nahrávam…“ donekonečna a tlačidlo Uložiť ostalo vypnuté. Po stope hodí chybu ako každé iné zlyhanie.
  const ctl = new AbortController();
  // Audit 22. 12. 2026 (2. kolo): pevných 60 s utínalo väčšiu fotku na slabom signáli pri každom pokuse →
  // strop rastie s veľkosťou (~20 kB/s), najviac 3 min.
  const timer = setTimeout(() => ctl.abort(), Math.min(180_000, UPLOAD_TIMEOUT_MS + blob.size / 20));
  try {
    const res = await fetch(UPLOAD_URL, { method: 'POST', body: fd, signal: ctl.signal });
    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Cloudinary ${res.status}: ${err}`);
    }
    const json = await res.json();
    return { publicId: json.public_id, secureUrl: json.secure_url };
  } finally { clearTimeout(timer); }
}

// 🔴 `tmp/` KLAME — pre platiacich členov je to TRVALÉ ÚLOŽISKO. Fotka sa nahráva pred
//    platbou (vtedy ešte niet `dogId`, len session id) a po platbe ju NIKTO nepresúva:
//    premerané 23. 9. 2026 má **71 zo 72 platiacich psov** `cloudinary_main_url` v `tmp/`
//    (zvyšných 78 riadkov z celkových 149 sú nedokončené koncepty). Všetky dnes vracajú 200.
// 🔴 **NIKDY nenapíš „upratovanie" priečinka `tmp/`** — zmazalo by hlavné fotky platiacich
//    členov na WALL, v DOG ID aj v share kartách. Kým sa platené fotky neodsťahujú
//    (Cloudinary `rename` pri platbe + PATCH `cloudinary_main_url`), sú koncept a člen
//    v jednom vreci a od seba sa podľa cesty rozoznať NEDAJÚ.
// 🔴 `public_id` nesie ČAS (26. 12. 2026), ako výrez nižšie a fotky výletu: unsigned preset neprepisuje, takže na pevnej
//    adrese `main` vrátil Cloudinary pri výbere INEJ fotky URL tej prvej a pes ostal so starou.
export const uploadMainPhoto = (blob: Blob, sessionId: string) =>
  uploadBlob(blob, `tmp/${sessionId}`, `main-${Date.now().toString(36)}`);

export const uploadCroppedPhoto = (blob: Blob, sessionId: string) =>
  uploadBlob(blob, `tmp/${sessionId}`, 'main_crop');

// VÝREZ Z POPUPU FOTKY (heroflow, 19. 11. 2026). 🔴 `public_id` nesie ČAS, nie `main` ani id psa:
//    unsigned preset neprepisuje, výrez na tej istej adrese ako originál vrátil URL ORIGINÁLU
//    (rovnaká `v…` verzia) a v store skončila neorezaná fotka — Matej: „výrez sa mi neuložil".
//    Priečinok `tmp/<session>/crop` ostáva pod session, takže ho zametač riadi tým istým odkazom.
export const uploadCropVariant = (blob: Blob, sessionId: string) =>
  uploadBlob(blob, `tmp/${sessionId}/crop`, `c-${Date.now().toString(36)}`);

export const uploadExtraPhoto = (blob: Blob, sessionId: string, index: number) =>
  uploadBlob(blob, `tmp/${sessionId}/extras`, String(index).padStart(2, '0'));

// 🔴 FOTKY ČLENA ≠ KONCEPT Z HEROFLOW (audit 5. 10. 2026). Profilovka a fotky SNIFFERA sa do
//    vtedy nahrávali cez `uploadExtraPhoto`, teda do `tmp/avatars/<uid>/extras` a
//    `tmp/buddy/<uid>/extras`. `tmp/` je sklad KONCEPTOV, ktorý zametač
//    (`scripts/cloudinary-koncepty.mjs`) čistí podľa odkazu zo zaplateného psa — a na
//    `avatars`/`buddy` žiaden pes neukazuje. Na LIVE 5. 10. vracalo 10 z 11 starých
//    profiloviek 404. Fotky člena preto majú vlastné trvalé priečinky mimo `tmp/`.
export const uploadAvatarPhoto = (blob: Blob, userId: string) =>
  uploadBlob(blob, `avatars/${userId}`, `avatar-${Date.now()}`);

// TITULKA profilu (23. 10. 2026) — ten istý trvalý priečinok ako profilovka, iný názov.
export const uploadCoverPhoto = (blob: Blob, userId: string) =>
  uploadBlob(blob, `avatars/${userId}`, `cover-${Date.now()}`);

// PRÍSPEVKY ČLENA z profilu (príspevok · story · album, 23. 10. 2026) — trvalý priečinok mimo `tmp/`.
export const uploadMemberPostPhoto = (blob: Blob, userId: string, stamp: string) =>
  uploadBlob(blob, `posts/${userId}`, stamp);

// HLAVNÁ FOTKA PSA vymenená z profilu (23. 10. 2026). 🔴 Mimo `tmp/` a s časom v názve —
//    unsigned preset neprepisuje, rovnaká adresa by vrátila STARÚ fotku (Danka #42).
export const uploadMemberDogPhoto = (blob: Blob, dogId: string) =>
  uploadBlob(blob, `pack-dogs/${dogId}`, `main-${Date.now()}`);

// FOTKY NAHLÁSENIA NEBEZPEČENSTVA (20. 11. 2026) — priečinok `danger/`. 🔴 Fotky týrania (tváre, ŠPZ, adresa) sú na neuhádnuteľnej, ale verejnej URL; riziko zapísané, rozhodne Matej.
export const uploadDangerPhoto = (blob: Blob, id: string) => uploadBlob(blob, 'danger', id);

// FOTKA NÁLEZU PSA „Našiel som psa“ (14. 12. 2026) — priečinok `found/`. Nahráva ju aj anonym (verejná `/nasiel-som-psa`), preto unsigned preset.
export const uploadFoundPhoto = (blob: Blob, id: string) => uploadBlob(blob, 'found', id);

export const uploadBuddyPhoto =(blob: Blob, userId: string, stamp: number) =>
  uploadBlob(blob, `buddy/${userId}`, String(stamp));

// Fotka ĎALŠIEHO PSA zo svorky (krok 3 vstupu, 23. 9. 2026).
// 🔴 VLASTNÝ PRIEČINOK A ID PSA V NÁZVE, nie poradové číslo. `extras/` už nesie
//    galériu hlavného psa (`uploadExtraPhoto`, indexuje od 1) — to isté číslo by
//    jednu z fotiek ticho prepísalo, lebo `public_id` je ADRESA, nie meno súboru.
//    A poradie sa v zozname ťahá myšou: dvaja psi, ktorí si vymenia miesto, by si
//    pri ďalšom nahratí vymenili aj fotky. Čas v názve z toho istého dôvodu ako `uploadMainPhoto`.
export const uploadPackDogPhoto = (blob: Blob, sessionId: string, dogId: string) =>
  uploadBlob(blob, `tmp/${sessionId}/pack`, `${dogId}-${Date.now().toString(36)}`);

// Member-submitted trip photos (issue #32 fáza F5, packStore.ts `pack_trips` write-through).
// `payload.photos` v DB nesmie niesť base64 — sem idú predtým, než sa riadok upsertne.
// Cesta zámerne `pack-trips/<slug>/...`, NIE `trails/<slug>/...` — ten priečinok už nesie fotky
// 77 kurátorovaných tripov (slug tam nemožno premenovať, viď CLAUDE.md), kolízia by ich prepísala.
// 🔴 `public_id` = index + ČAS, nie holý index (12. 10. 2026, Danka #42 Dreilindenpark).
//    Nová fotka posunutá na titulku dostala index 0 = adresu `00`, ktorú už mala pôvodná
//    titulka. Unsigned preset neprepisuje: Cloudinary vrátil URL STAREJ fotky (rovnaká
//    `v…` verzia), nová sa nikam neuložila a v `photos` stála stará titulka dvakrát.
export const uploadPackTripPhoto = (blob: Blob, slug: string, index: number) =>
  uploadBlob(blob, `pack-trips/${slug}`, `${String(index).padStart(2, '0')}-${Date.now().toString(36)}`);

// Fotka k POSTREHU O MIESTE NA MAPE (útulňa, prameň…, 31. 10. 2026, `place_posts.photos`).
// ⚠️ Priečinok je `places/<userId>` mimo `tmp/` (trvalé, dôvod pri `uploadAvatarPhoto`) a
//    `public_id` nesie ČAS — unsigned preset neprepisuje (Danka #42 pri `uploadPackTripPhoto`).
export const uploadPlacePhoto = (blob: Blob, userId: string, stamp: string) =>
  uploadBlob(blob, `places/${userId}`, stamp);

// Fotka PONUKY v Markete (23. 12. 2026) — `market/<userId>/<stamp>`. Server (`bazaar_save`) inú adresu než vlastný priečinok neprijme,
// zmazanie ponuky aj účtu ju z Cloudinary zmaže (`cloudinary-destroy`, `purge-accounts`).
export const uploadMarketPhoto = (blob: Blob, userId: string, stamp: string) =>
  uploadBlob(blob, `market/${userId}`, stamp);

// Fotka priložená k zápisu do denníka psa (KROK 5, `components/pack/diary/`).
// ⚠️ Priečinok je `dog-diary/<dogId>`, NIE `dogs/<...>` — `dogs/` nesie profilové fotky
//    z heroflow (`cloudinary_main_url`) a zhoda `public_id` by ich prepísala. Fotka denníka
//    je príloha udalosti, nie nová profilovka; jej adresa žije v `dog_events.value.photo`.
// ⚠️ `public_id` nesie ČAS zápisu, nie index: denník nemá „fotku č. 3", má fotku z konkrétnej
//    sekundy, a dva zápisy v tom istom dni sa tak nemôžu prepísať.
export const uploadDogDiaryPhoto = (blob: Blob, dogId: string, stamp: string) =>
  uploadBlob(blob, `dog-diary/${dogId}`, stamp);

// Fotka priložená k PRÍBEHU Z CESTY (kronika trasy, 22. 9. 2026).
// ⚠️ Priečinok je `trip-stories/<slug>`, NIE `pack-trips/<slug>` — ten nesie fotky
//    SAMOTNÉHO výletu (`payload.photos`) a zhoda `public_id` by ich prepísala.
//    Príbeh je cudzí obsah k tej istej trase, nie jej ďalšia fotka.
// ⚠️ `public_id` nesie ČAS, nie index — rovnaký dôvod ako v denníku psa: dvaja ľudia
//    píšu k tej istej trase a „fotka č. 0" by bola pre oboch tá istá adresa.
export const uploadTripStoryPhoto = (blob: Blob, slug: string, stamp: string) =>
  uploadBlob(blob, `trip-stories/${slug}`, stamp);

// Fotka priložená k RECENZII výletu (11. 10. 2026) — `trip-reviews/<slug>/<stamp>`.
// Vlastný priečinok: `trip-stories/` nesie príbehy, `pack-trips/` fotky samotného výletu.
export const uploadTripReviewPhoto = (blob: Blob, slug: string, stamp: string) =>
  uploadBlob(blob, `trip-reviews/${slug}`, stamp);

// Fotka v DISKUSII ZVITKU VAULTU (6. 10. 2026) — `vault-talk/<id zvitku>/<stamp>`.
// Čas v `public_id` z toho istého dôvodu ako príbehy: k jednému zvitku píše veľa ľudí.
export const uploadVaultTalkPhoto = (blob: Blob, scrollId: string, stamp: string) =>
  uploadBlob(blob, `vault-talk/${scrollId}`, stamp);

// Fotka PODUJATIA (vlna 2, 25. 9. 2026) — `pack-events/<edition_id>/<stamp>`.
// ⚠️ id ročníka vzniká v prehliadači PRED zápisom (`crypto.randomUUID()`), lebo fotka sa
//    nahráva skôr než riadok — inak by bol priečinok neznámy. Recap „uskutočnilo sa" ide
//    do toho istého priečinka s predponou `recap-`, aby sa neprepísala úvodná fotka.
// ⚠️ Unsigned cez preset ako výlety, NIE signovane — `check:tok` má na to lekciu.
export const uploadEventPhoto = (blob: Blob, editionId: string, stamp: string) =>
  uploadBlob(blob, `pack-events/${editionId}`, stamp);

// 🪜 REBRÍK VEĽKOSTÍ (bezpečnostná previerka 21. 11. 2026, kolo 3). Šírka sa rátala z rozmeru prvku
// (`w_347`, `w_351`…), takže Cloudinary nevedel, ktoré transformácie sú naše, a *Strict transformations*
// sa zapnúť nedalo — bez neho si ktokoľvek vyrobí `w_1, w_2, w_3…` a každá je nový výpočet za kredit.
// Každá veľkosť sa preto zaokrúhli NAHOR na najbližší stupeň (ostrosť sa nestratí, prenos stúpne max o tretinu)
// a pomer strán výrezu na najbližší z pár pomerov. Zoznam stupňov = zoznam pre Strict v konzole Cloudinary.
export const SIZE_LADDER = [80, 120, 160, 240, 320, 480, 640, 800, 1080, 1200, 1600] as const;
export const ladderPx = (px: number): number => SIZE_LADDER.find((s) => s >= px) ?? SIZE_LADDER[SIZE_LADDER.length - 1];
const RATIOS = [1, 4 / 3, 3 / 4, 3 / 2, 2 / 3, 16 / 9, 9 / 16, 2, 1 / 2, 3, 1 / 3] as const;
/** Šírka zo stupňa, výška z najbližšieho pomeru (výrez `c_fill` zvyšok dorovná — prvok má `object-fit: cover`). */
export const ladderBox = (w: number, h: number): [number, number] => {
  const r = RATIOS.reduce((a, b) => (Math.abs(Math.log(b / (w / h))) < Math.abs(Math.log(a / (w / h))) ? b : a));
  const lw = ladderPx(Math.max(w, h * r));
  return [lw, Math.round(lw / r)];
};

// Delivery URLs (on-the-fly transformations)
export const certPreviewUrl = (publicId: string) =>
  `${BASE_URL}/c_fill,w_480,h_480,r_max,f_auto,q_auto/${publicId}`; // 400 → 480: šírka z rebríka SIZE_LADDER (lock spotreba.md)

export const certPdfUrl = (publicId: string) =>
  `${BASE_URL}/c_fill,w_1200,h_1200,r_max,f_auto,q_auto/${publicId}`;

export const gridTileUrl = (publicId: string, size = 800) =>
  `${BASE_URL}/c_fill,w_${ladderPx(size)},h_${ladderPx(size)},f_auto,q_auto/${publicId}`;

// Heroglyf na WALL karte — surové PNG z heroflow má 2400 px na šírku a ~90 kB, pritom sa
// kreslí do rámca ~330 CSS px (hover) resp. 48 % karty (otvorený prekryv). Merané na LIVE
// 18. 9. 2026: 63 netransformovaných heroglyfov = 5,62 MB zo 7,14 MB celej homepage, teda
// 79 % prenosu — to zložilo free kvótu Cloudinary. `c_fit` drží pomer strán (3,74:1),
// `f_auto` dá webp/avif aj s alfou, `q_auto` je bezpečné, lebo CSS filter z obrázka aj tak
// robí jednofarebnú zlatú siluetu.
export const heroglyphTileUrl = (publicId: string, size = 720) =>
  `${BASE_URL}/c_fit,w_${ladderPx(size)},f_auto,q_auto/${publicId}`;

// Transformácia pre URL, ktorú už máme hotovú v DB (`share_card_url`, `cloudinary_main_url`),
// teda bez publicId po ruke. Vloží segment hneď za `/image/upload/`.
//
// ⚠️ Cudziu URL vracia NEZMENENÚ. Share karta padá na `DEFAULT_OG` hostovaný mimo
// Cloudinary a slepý prepis by z neho vyrobil 404 — teda z plytvania poruchu.
// ⚠️ Už transformovanú URL nechá tiež na pokoji: dva segmenty za sebou Cloudinary
// prijme, ale výsledok je reťazená transformácia, nie tá žiadaná.
export const withTransform = (url: string | null | undefined, transform: string): string => {
  if (!url || !url.includes('/image/upload/')) return url ?? '';
  const [pred, za] = url.split('/image/upload/');
  const prvy = za.split('/')[0];
  if (/(^|,)(c_|w_|h_|f_auto|q_auto|dpr_)/.test(prvy)) return url;
  return `${pred}/image/upload/${transform}/${za}`;
};

/**
 * ZOBRAZOVACIA VEĽKOSŤ (audit /pack 26. 9. 2026). Fotky psov sa ukladajú ako výrez
 * 1200×1200 (`photoIntake.ts`, CROP_SIDE), no medailón ich ukazuje v 72–96 px — prehliadač
 * tak ťahal ~10× viac dát, než vykreslí. Zmenšenie sa pridá ako POSLEDNÁ fáza reťazca,
 * nie prvá: uložený výrez (`c_crop,x_…`) počíta v pixeloch originálu a zmenšenie pred ním
 * by ho posunulo. `c_limit` nezväčšuje ani nereže — len strop. Iné URL (Google avatar,
 * lokálny súbor) vráti bez zmeny. `px` = najväčšia zobrazená strana × 3 (DPR mobilu).
 */
export const sizedUrl = (url: string | null | undefined, px: number): string => {
  if (!url || !url.includes('/image/upload/')) return url ?? '';
  const [pred, za] = url.split('/image/upload/');
  const casti = za.split('/');
  let i = 0;
  // Fázy transformácie idú pred verziou (`v123`) a pred public_id; spoznáme ich podľa `x_`.
  while (i < casti.length - 1 && !/^v\d+$/.test(casti[i]) && /(^|,)[a-z]{1,3}_/.test(casti[i])) i++;
  const lp = ladderPx(px);
  casti.splice(i, 0, `c_limit,w_${lp},h_${lp},f_auto,q_auto`);
  return `${pred}/image/upload/${casti.join('/')}`;
};

/** Fotka na celú šírku okna (hlavička článku, príbehu): šírka okna × DPR, strop 1600.
 *  Telefón 390 px dostane 780 namiesto 1600 — na 4G je to rozdiel ~1 s (audit 27. 9. 2026). */
export const heroPx = (): number =>
  typeof window === 'undefined' ? 1600 : Math.min(1600, Math.round(window.innerWidth * Math.min(window.devicePixelRatio || 1, 2) / 100) * 100);

export const lightboxUrl = (publicId: string) =>
  `${BASE_URL}/c_fill,w_1200,h_1200,f_auto,q_auto/${publicId}`;

/**
 * DPR STROP (audit SNIFFER C1, 26. 9. 2026) — koľkokrát znásobiť ZOBRAZENÚ veľkosť, aby fotka
 * bola ostrá na retina displeji. Strop 3× — viac by len naťahovalo prenos bez viditeľného rozdielu.
 */
export const dprClamp = (cap = 3): number =>
  (typeof window !== 'undefined' && window.devicePixelRatio ? Math.min(window.devicePixelRatio, cap) : 1);

/**
 * FOTKA NA PRESNÚ PLOCHU — `c_fill,g_auto` VLOŽENÉ DO REŤAZE (audit SNIFFER C1/C2, 26. 9. 2026),
 * rovnaká vsuvka ako `sizedUrl` vyššie, len s NEZÁVISLOU šírkou a výškou: fotka psa s uloženým
 * výrezom (`c_crop,…`) sa tak zmenší AŽ ZA orezom, nie namiesto neho (`withTransform` by
 * takú URL preskočila celú — už má `c_`). `w`/`h` sú CIEĽOVÉ PIXELY, nie CSS veľkosť.
 */
export const fillUrl = (url: string | null | undefined, w: number, h: number): string => {
  if (!url || !url.includes('/image/upload/')) return url ?? '';
  const [pred, za] = url.split('/image/upload/');
  const casti = za.split('/');
  let i = 0;
  while (i < casti.length - 1 && !/^v\d+$/.test(casti[i]) && /(^|,)[a-z]{1,3}_/.test(casti[i])) i++;
  const [lw, lh] = ladderBox(Math.max(1, w), Math.max(1, h));
  casti.splice(i, 0, `c_fill,g_auto,w_${lw},h_${lh},f_auto,q_auto`);
  return `${pred}/image/upload/${casti.join('/')}`;
};

/**
 * JEDEN POMOCNÍK NA VEĽKOSŤ OBRÁZKA (audit SNIFFER C1, 26. 9. 2026: „ideálne jeden pomocník
 * namiesto piatich"). `w`/`h` sú CSS pixely (zobrazená plocha) — funkcia si dopočíta DPR
 * (strop 3×) a strop na dlhšej strane (`cap`, default 1080 px), aby ani na malom telefóne
 * ani na veľkom paneli nešiel prenos zbytočne vysoko.
 */
export const bgImg = (url: string | null | undefined, w: number, h: number, cap = 1080): string => {
  const dpr = dprClamp();
  let tw = w * dpr; let th = h * dpr;
  const over = Math.max(tw, th) / cap;
  if (over > 1) { tw /= over; th /= over; }
  return fillUrl(url, tw, th);
};

// PDF storage moved to Supabase Storage (Cloudinary free tier blocks PDF delivery, returns 401).
const PDF_BUCKET = 'pdfs';

async function uploadPdfBlob(blob: Blob, folder: string, publicId: string): Promise<CloudinaryResult> {
  const path = `${folder}/${publicId}.pdf`;
  const url = `${SUPABASE_URL}/storage/v1/object/${PDF_BUCKET}/${path}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      apikey: SUPABASE_ANON_KEY,
      'Content-Type': 'application/pdf',
    },
    body: blob,
  });
  if (!res.ok) {
    const err = await res.text();
    // 🔴 11. 11. 2026 (smoke test nového heroflowu): bucket `pdfs` má pre anon len INSERT + SELECT
    //    (DEV aj LIVE rovnako), žiadny UPDATE. `x-upsert: true` pri už existujúcom súbore
    //    (opätovné načítanie /welcome, druhý beh pipeline na tej istej platbe) skončilo
    //    `new row violates row-level security policy`. Bez upsertu server povie „Duplicate" —
    //    súbor tej istej platby (kľúč = session + pes) už v úložisku je, takže to berieme ako hotové.
    if (/Duplicate|already exists/i.test(err)) {
      return {
        publicId: path,
        secureUrl: `${SUPABASE_URL}/storage/v1/object/public/${PDF_BUCKET}/${path}`,
      };
    }
    throw new Error(`Supabase pdf ${res.status}: ${err}`);
  }
  return {
    publicId: path,
    secureUrl: `${SUPABASE_URL}/storage/v1/object/public/${PDF_BUCKET}/${path}`,
  };
}

export const uploadCertPdf = (blob: Blob, sessionId: string) =>
  uploadPdfBlob(blob, `tmp/${sessionId}/pdf`, 'certificate');

export const uploadVerticalPdf = (blob: Blob, sessionId: string) =>
  uploadPdfBlob(blob, `tmp/${sessionId}/pdf`, 'heroglyph-vertical');

export const uploadHorizontalPdf = (blob: Blob, sessionId: string) =>
  uploadPdfBlob(blob, `tmp/${sessionId}/pdf`, 'heroglyph-horizontal');

async function uploadPngBlob(blob: Blob, folder: string, publicId: string): Promise<CloudinaryResult> {
  const fd = new FormData();
  fd.append('file', blob, `${publicId}.png`);
  fd.append('upload_preset', PRESET);
  fd.append('folder', folder);
  fd.append('public_id', publicId);

  const res = await fetch(UPLOAD_URL, { method: 'POST', body: fd });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Cloudinary png ${res.status}: ${err}`);
  }
  const json = await res.json();
  return { publicId: json.public_id, secureUrl: json.secure_url };
}

export const uploadHeroglyphPng = (blob: Blob, sessionId: string) =>
  uploadPngBlob(blob, 'heroglyphs', sessionId);

export const uploadShareCardPng = (blob: Blob, sessionId: string) =>
  uploadPngBlob(blob, 'sharecards', sessionId);

// Fotky psa z boku a zhora pre AINUBISA (DOG ID, váha). Rovnaký nepodpísaný upload ako spätná väzba.
export async function uploadDogIdPhoto(file: File): Promise<CloudinaryResult> {
  const fd = new FormData();
  fd.append('file', file);
  fd.append('upload_preset', PRESET);
  fd.append('folder', 'dogid-weight');
  const res = await fetch(UPLOAD_URL, { method: 'POST', body: fd });
  if (!res.ok) throw new Error(`Cloudinary dogid ${res.status}: ${await res.text()}`);
  const json = await res.json();
  return { publicId: json.public_id, secureUrl: json.secure_url };
}

// Pack feedback "proof" photo — raw file, auto public_id, parked in feedback/.
export async function uploadFeedbackPhoto(file: File): Promise<CloudinaryResult> {
  const fd = new FormData();
  fd.append('file', file);
  fd.append('upload_preset', PRESET);
  fd.append('folder', 'feedback');
  const res = await fetch(UPLOAD_URL, { method: 'POST', body: fd });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Cloudinary feedback ${res.status}: ${err}`);
  }
  const json = await res.json();
  return { publicId: json.public_id, secureUrl: json.secure_url };
}

// LETÁK „STRATIL SA“ (SOS, 4. 11. 2026) — `sos-flyers/<slug>-<čas>`. Trvalý priečinok mimo `tmp/`.
// ⚠️ `public_id` nesie ČAS: každé uloženie je nový súbor, takže odkaz v `lost_dogs.flyer_url` nikdy neukáže
//    na starý obrázok z CDN cache a unsigned preset nemusí povoliť prepis.
export const uploadSosFlyer = (blob: Blob, slug: string) =>
  uploadBlob(blob, 'sos-flyers', `${slug}-${Date.now()}`);
