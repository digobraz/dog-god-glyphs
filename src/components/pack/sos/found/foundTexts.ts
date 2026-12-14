// Texty „Našiel som psa“ (SOS, 14. 12. 2026, nákres plany/nakresy/nasiel-som-psa-2026-12-13) — en · sk · cs.
// Lokálne `T`, bez importu zo sosTexts (žiadny kruh). sosTexts.ts ich rozprestrie do SOS_TEXTS → `node scripts/gen-sos-i18n.mjs` → locales.
// Dlhá pomlčka v copy NIE. SK tykanie. Meno cudzieho psa nepoznáme, pes je vždy „pes“.
// Prefixy: .btn (riadok v SOS popupe) · .loc/.photo/.seen/.dont/.hurt/.match/.owner/.safe/.home/.ok/.thanks (tok nálezcu)
//          · .near (opačná zhoda pri strate) · .feed (karta vo FEEDe) · .vet (Dovolal si sa?) · .abuse (Deje sa to práve teraz?)
type Tx = { en: string; sk: string; cs: string };
const T = (en: string, sk: string, cs: string): Tx => ({ en, sk, cs });

export const FOUND_TEXTS = {
  // ── riadok v SOS popupe ──────────────────────────────────────────────────
  'pack.sos.found.btn': T('I found a dog', 'Našiel som psa', 'Našel jsem psa'),
  // Jedno políčko pre stratu aj nález (Matej 14. 12. 2026: *„urobili len jedno políčko: Strata/nález psa“*), ťuk rozbalí dve voľby.
  'pack.sos.lostFound.btn': T('Lost or found dog', 'Stratený / nájdený pes', 'Ztracený / nalezený pes'),

  // ── spoločné ─────────────────────────────────────────────────────────────
  'pack.sos.found.title': T('Found dog', 'Nájdený pes', 'Nalezený pes'),
  'pack.sos.found.seo': T('Found a dog? Tell us where, take a photo and we will help you find the owner.', 'Našiel si psa? Napíš, kde je, odfoť ho a pomôžeme ti nájsť majiteľa.', 'Našel jsi psa? Napiš, kde je, vyfoť ho a pomůžeme ti najít majitele.'),
  'pack.sos.found.step': T('Step {n} of {t}', 'Krok {n} zo {t}', 'Krok {n} ze {t}'),
  'pack.sos.found.continue': T('CONTINUE', 'POKRAČOVAŤ', 'POKRAČOVAT'),
  'pack.sos.found.call112': T('On the road or hurt? Call 112', 'Je na ceste alebo zranený? Volaj 112', 'Je na silnici nebo zraněný? Volej 112'),
  'pack.sos.found.callBtn': T('CALL', 'ZAVOLAŤ', 'ZAVOLAT'),
  'pack.sos.found.error': T('Something went wrong. Try again.', 'Niečo sa pokazilo. Skús to znova.', 'Něco se pokazilo. Zkus to znovu.'),

  // ── 1 · kde je ───────────────────────────────────────────────────────────
  'pack.sos.found.loc.title': T('Where is the dog?', 'Kde je pes?', 'Kde je pes?'),
  'pack.sos.found.loc.hint': T('Tap the map to move the pin, or use your location.', 'Ťukni na mapu a posuň značku, alebo použi svoju polohu.', 'Klepni na mapu a posuň značku, nebo použij svou polohu.'),
  'pack.sos.found.loc.place': T('Place', 'Miesto', 'Místo'),
  'pack.sos.found.loc.placeHint': T('Street, village, landmark', 'Ulica, obec, orientačný bod', 'Ulice, obec, orientační bod'),
  'pack.sos.found.loc.confirm': T('CONFIRM THE PLACE', 'POTVRDIŤ MIESTO', 'POTVRDIT MÍSTO'),
  'pack.sos.found.loc.need': T('Tap the map first, or use your location.', 'Najprv ťukni na mapu, alebo použi svoju polohu.', 'Nejdřív klepni na mapu, nebo použij svou polohu.'),
  'pack.sos.found.loc.placeMap': T('Place on the map', 'Miesto z mapy', 'Místo z mapy'),

  // ── 2 · fotka ────────────────────────────────────────────────────────────
  'pack.sos.found.photo.title': T('Take a photo', 'Odfoť ho', 'Vyfoť ho'),
  'pack.sos.found.photo.hint': T('The owner will recognise the dog at a glance.', 'Podľa fotky ho majiteľ spozná na prvý pohľad.', 'Podle fotky ho majitel pozná na první pohled.'),
  'pack.sos.found.photo.take': T('TAKE A PHOTO', 'ODFOTIŤ', 'VYFOTIT'),
  'pack.sos.found.photo.gallery': T('FROM GALLERY', 'Z GALÉRIE', 'Z GALERIE'),
  'pack.sos.found.photo.none': T('NO PHOTO', 'NEMÁM FOTKU', 'NEMÁM FOTKU'),
  'pack.sos.found.photo.busy': T('Uploading…', 'Nahrávam…', 'Nahrávám…'),
  'pack.sos.found.photo.fail': T('The photo did not upload. Try again or go on without it.', 'Fotka sa nenahrala. Skús znova alebo pokračuj bez nej.', 'Fotka se nenahrála. Zkus znovu nebo pokračuj bez ní.'),
  'pack.sos.found.photo.change': T('CHANGE THE PHOTO', 'ZMENIŤ FOTKU', 'ZMĚNIT FOTKU'),

  // ── 3 · čo vidíš ─────────────────────────────────────────────────────────
  'pack.sos.found.seen.title': T('What do you see?', 'Čo vidíš?', 'Co vidíš?'),
  'pack.sos.found.seen.hurt': T('Hurt', 'Je zranený', 'Je zraněný'),
  'pack.sos.found.seen.road': T('On the road', 'Je na ceste', 'Je na silnici'),
  'pack.sos.found.seen.tag': T('Has a collar or tag', 'Má obojok alebo známku', 'Má obojek nebo známku'),
  'pack.sos.found.seen.scared': T('Scared, growling', 'Bojí sa, vrčí', 'Bojí se, vrčí'),
  'pack.sos.found.seen.ok': T('Fine, just alone', 'Je v poriadku, len sám', 'Je v pořádku, jen sám'),
  'pack.sos.found.tag.title': T('Is there a phone number on the tag?', 'Je na známke telefón?', 'Je na známce telefon?'),
  'pack.sos.found.tag.text': T('Call it right away. It is the fastest way home.', 'Zavolaj na to číslo hneď. Je to najrýchlejšia cesta domov.', 'Zavolej na to číslo hned. Je to nejrychlejší cesta domů.'),
  'pack.sos.found.tag.field': T('Number from the tag', 'Číslo zo známky', 'Číslo ze známky'),
  'pack.sos.found.puppy.title': T('Is it a puppy?', 'Je to šteňa?', 'Je to štěně?'),
  'pack.sos.found.puppy.yes': T('Yes', 'Áno', 'Ano'),
  'pack.sos.found.puppy.no': T('No', 'Nie', 'Ne'),
  'pack.sos.found.puppy.unknown': T('Not sure', 'Neviem', 'Nevím'),

  // ── 4 · toto nerob ───────────────────────────────────────────────────────
  'pack.sos.found.dont.title': T('Before you go on', 'Skôr než pôjdeš ďalej', 'Než půjdeš dál'),
  'pack.sos.found.dont.h': T('Do not', 'Toto nerob', 'Tohle nedělej'),
  'pack.sos.found.dont.1': T('Do not chase the dog', 'Nenaháňaj ho', 'Nehoň ho'),
  'pack.sos.found.dont.1t': T('The dog will run further, often straight into the road. Crouch down, avoid eye contact and let the dog come to you.', 'Utečie ďalej, často rovno na cestu. Čupni si, nehľaď mu do očí, nech príde sám.', 'Uteče dál, často rovnou na silnici. Skrč se, nedívej se mu do očí, ať přijde sám.'),
  'pack.sos.found.dont.2': T('Do not reach over the dog\'s head or into its mouth', 'Nesiahaj mu nad hlavu ani do papule', 'Nesahej mu nad hlavu ani do tlamy'),
  'pack.sos.found.dont.2t': T('A frightened dog bites even when it normally would not.', 'Vystrašený pes hryzie aj vtedy, keď inak nehryzie.', 'Vyděšený pes kouše i tehdy, když jinak nekouše.'),
  'pack.sos.found.dont.3': T('Do not give the dog human medicine', 'Nedávaj mu ľudské lieky', 'Nedávej mu lidské léky'),
  'pack.sos.found.dont.3t': T('Paracetamol or ibuprofen poison dogs.', 'Paralen či ibuprofén psa otrávia.', 'Paralen nebo ibuprofen psa otráví.'),
  'pack.sos.found.do.h': T('Do', 'Toto urob', 'Tohle udělej'),
  'pack.sos.found.do.1': T('Safety first', 'Najprv bezpečnosť', 'Nejdřív bezpečnost'),
  'pack.sos.found.do.1t': T('Do not run into traffic. Keep children and your own dog aside.', 'Nevbiehaj do premávky. Deti a svojho psa drž bokom.', 'Nevbíhej do provozu. Děti a svého psa drž stranou.'),
  'pack.sos.found.do.2': T('Secure the dog if you can', 'Ak sa dá, zaisti ho', 'Pokud to jde, zajisti ho'),
  'pack.sos.found.do.2t': T('A leash, a belt, a closed yard. A bowl of water is fine unless the dog is hurt. No food.', 'Vodítko, opasok, uzavretý dvor. Misku vody môžeš dať, len ak nie je zranený. Jedlo nedávaj.', 'Vodítko, opasek, uzavřený dvůr. Misku vody můžeš dát, jen pokud není zraněný. Žádné jídlo.'),
  'pack.sos.found.dont.ok': T('I UNDERSTAND', 'ROZUMIEM', 'ROZUMÍM'),

  // ── 5 · zranený ──────────────────────────────────────────────────────────
  'pack.sos.found.hurt.title': T('The dog is hurt', 'Pes je zranený', 'Pes je zraněný'),
  'pack.sos.found.hurt.car': T('Was the dog hit by a car?', 'Zrazilo ho auto?', 'Srazilo ho auto?'),
  'pack.sos.found.hurt.carText': T('Call 112. The operator connects the police and can arrange help for the dog too.', 'Volaj 112. Operátor prepojí políciu a môže zariadiť aj pomoc pre psa.', 'Volej 112. Operátor propojí policii a může zařídit i pomoc pro psa.'),
  'pack.sos.found.hurt.say': T('Say: where exactly the dog is, that it is a dog and what state it is in, and ask for help for an animal.', 'Povedz: kde presne je, že ide o psa a v akom je stave, a požiadaj o pomoc pre zviera.', 'Řekni: kde přesně je, že jde o psa a v jakém je stavu, a požádej o pomoc pro zvíře.'),
  'pack.sos.found.hurt.vet': T('Nearest open emergency vet', 'Najbližšia otvorená pohotovosť', 'Nejbližší otevřená pohotovost'),
  'pack.sos.found.hurt.noVet': T('We have no open clinic near this place. Call 112.', 'V okolí tohto miesta nemáme otvorenú kliniku. Volaj 112.', 'V okolí tohoto místa nemáme otevřenou kliniku. Volej 112.'),
  'pack.sos.found.hurt.open': T('open now', 'otvorené', 'otevřeno'),
  'pack.sos.found.hurt.nav': T('NAVIGATE', 'NAVIGOVAŤ', 'NAVIGOVAT'),
  'pack.sos.found.hurt.helped': T('Did the dog get help?', 'Podarilo sa mu pomôcť?', 'Podařilo se mu pomoci?'),
  'pack.sos.found.hurt.yes': T('YES, THE DOG IS SAFE', 'ÁNO, JE V BEZPEČÍ', 'ANO, JE V BEZPEČÍ'),
  'pack.sos.found.hurt.still': T('THE DOG STILL NEEDS HELP', 'STÁLE POTREBUJE POMOC', 'STÁLE POTŘEBUJE POMOC'),
  'pack.sos.found.hurt.both': T('Either way, we keep looking for the owner.', 'V oboch prípadoch hľadáme ďalej majiteľa.', 'V obou případech hledáme dál majitele.'),

  // ── 6 · nie je to niektorý z nich ────────────────────────────────────────
  'pack.sos.found.match.title': T('Is it one of them?', 'Nie je to niektorý z nich?', 'Není to některý z nich?'),
  'pack.sos.found.match.sub': T('These dogs went missing near you.', 'Títo psi sa stratili v tvojom okolí.', 'Tito psi se ztratili ve tvém okolí.'),
  'pack.sos.found.match.loading': T('Looking for searches near you…', 'Hľadám pátrania v okolí…', 'Hledám pátrání v okolí…'),
  'pack.sos.found.match.km': T('{km} km away', '{km} km odtiaľto', '{km} km odsud'),
  'pack.sos.found.match.badge': T('SEARCHING', 'HĽADÁ SA', 'HLEDÁ SE'),
  'pack.sos.found.match.none': T('NONE OF THEM', 'ŽIADNY Z NICH', 'ŽÁDNÝ Z NICH'),

  // ── 7 · to je on ─────────────────────────────────────────────────────────
  'pack.sos.found.owner.title': T('Let the owner know', 'Daj vedieť majiteľovi', 'Dej vědět majiteli'),
  'pack.sos.found.owner.call': T('CALL THE OWNER', 'ZAVOLAŤ MAJITEĽOVI', 'ZAVOLAT MAJITELI'),
  'pack.sos.found.owner.send': T('SEND WHERE THE DOG IS (WITH PHOTO)', 'POSLAŤ, KDE JE (S FOTKOU)', 'POSLAT, KDE JE (S FOTKOU)'),
  'pack.sos.found.owner.sendPlain': T('SEND WHERE THE DOG IS', 'POSLAŤ, KDE JE', 'POSLAT, KDE JE'),
  'pack.sos.found.owner.sent': T('Sent. The owner has your message.', 'Poslané. Majiteľ má tvoju správu.', 'Odesláno. Majitel má tvoji zprávu.'),
  'pack.sos.found.owner.note': T('A found dog is here.', 'Tu je nájdený pes.', 'Tady je nalezený pes.'),
  'pack.sos.found.owner.stay': T('If you can, stay with the dog until the owner arrives.', 'Ak môžeš, ostaň pri ňom, kým majiteľ príde.', 'Pokud můžeš, zůstaň u něj, dokud majitel nepřijde.'),
  'pack.sos.found.owner.worked': T('Did it work?', 'Podarilo sa?', 'Podařilo se?'),
  'pack.sos.found.owner.yes': T('YES, THE DOG IS GOING HOME', 'ÁNO, IDE DOMOV', 'ANO, JDE DOMŮ'),
  'pack.sos.found.owner.no': T('I COULD NOT REACH THEM', 'NEPODARILO SA DOVOLAŤ', 'NEPODAŘILO SE DOVOLAT'),

  // ── bezpečné odovzdanie ──────────────────────────────────────────────────
  'pack.sos.found.safe.title': T('Safe handover', 'Bezpečné odovzdanie', 'Bezpečné předání'),
  'pack.sos.found.safe.finder': T('Hand the dog over in person in a public place. Nobody pays anything in advance for a dog being returned.', 'Psa odovzdaj osobne na verejnom mieste. Za vrátenie psa nikto nikomu neplatí vopred.', 'Psa předej osobně na veřejném místě. Za vrácení psa nikdo nikomu neplatí předem.'),
  'pack.sos.found.safe.owner': T('Take the dog over in person. Never pay anything in advance for the dog\'s return.', 'Psa si prevezmi osobne. Za vrátenie psa nikomu neplať vopred.', 'Psa si převezmi osobně. Za vrácení psa nikomu neplať předem.'),

  // ── 8 · ako ho dostať domov ──────────────────────────────────────────────
  'pack.sos.found.home.title': T('How to get the dog home', 'Ako ho dostať domov', 'Jak ho dostat domů'),
  'pack.sos.found.home.1': T('Let people nearby know', 'Daj vedieť ľuďom v okolí', 'Dej vědět lidem v okolí'),
  'pack.sos.found.home.1t': T('People within 15 km see it in the FEED and people within 10 km get a notification. If someone nearby declares a lost dog, they will see your find right away.', 'Ľudia do 15 km to uvidia vo FEEDe a ľudia do 10 km dostanú upozornenie. Keď niekto v okolí vyhlásí stratu, tvoj nález uvidí hneď.', 'Lidé do 15 km to uvidí ve FEEDu a lidé do 10 km dostanou upozornění. Když někdo v okolí vyhlásí ztrátu, tvůj nález uvidí hned.'),
  'pack.sos.found.home.2': T('Have the chip read', 'Nechaj prečítať čip', 'Nech si přečíst čip'),
  'pack.sos.found.home.2t': T('There is a number on the chip. A vet finds the owner in the register by it.', 'Na čipe je číslo. Veterinár podľa neho nájde majiteľa v registri.', 'Na čipu je číslo. Veterinář podle něj najde majitele v registru.'),
  'pack.sos.found.home.3': T('Call the municipality', 'Zavolaj obec', 'Zavolej obec'),
  // ⚠️ PRED OSTRÝM ZAPNUTÍM `FOUND_ON`: overiť zákonný základ tvrdenia „obec sa má postarať o túlavého psa“
  //    (SK zákon 282/2002 Z. z., CZ zákon 246/1992 Sb. + občiansky zákonník §1051). Text zatiaľ ostáva.
  'pack.sos.found.home.3t': T('Stray dogs are the municipality\'s job. Say where the dog is and what state it is in. Also ask them to announce it on the local radio.', 'Túlavým psom sa má postarať obec. Povedz, kde je a v akom je stave. Požiadaj ju aj o vyhlásenie v obecnom rozhlase.', 'O toulavé psy se má postarat obec. Řekni, kde je a v jakém je stavu. Požádej ji i o vyhlášení v obecním rozhlase.'),
  'pack.sos.found.home.3sk': T('Local authority · City police 159', 'Obecný úrad · Mestská polícia 159', 'Obecní úřad · Městská policie 159'),
  'pack.sos.found.home.3cz': T('Local authority · City police 156', 'Obecný úrad · Mestská polícia 156', 'Obecní úřad · Městská policie 156'),
  'pack.sos.found.home.3en': T('Local authority · Emergency 112', 'Obecný úrad · Tiesňová linka 112', 'Obecní úřad · Tísňová linka 112'),
  'pack.sos.found.home.4': T('Shelter', 'Útulok', 'Útulek'),
  'pack.sos.found.home.4t': T('If the municipality does not help, get in touch with a shelter nearby.', 'Keď obec nepomôže, ozvi sa útulku v okolí.', 'Když obec nepomůže, ozvi se útulku v okolí.'),
  'pack.sos.found.home.contact': T('Your contact (optional)', 'Tvoj kontakt (voliteľné)', 'Tvůj kontakt (volitelné)'),
  'pack.sos.found.home.contactHint': T('Only the owner of a missing dog nearby sees it, and only after they get in touch.', 'Uvidí ho len majiteľ strateného psa v okolí, a až keď sa ozve.', 'Uvidí ho jen majitel ztraceného psa v okolí, a až když se ozve.'),
  'pack.sos.found.home.publishHint': T('Once you publish, people nearby will see it.', 'Zverejnením to uvidia ľudia v okolí.', 'Zveřejněním to uvidí lidé v okolí.'),
  'pack.sos.found.home.phone': T('Phone', 'Telefón', 'Telefon'),
  'pack.sos.found.home.email': T('E-mail', 'E-mail', 'E-mail'),
  'pack.sos.found.home.publish': T('PUBLISH THE FIND NEARBY', 'ZVEREJNIŤ NÁLEZ V OKOLÍ', 'ZVEŘEJNIT NÁLEZ V OKOLÍ'),
  'pack.sos.found.home.publishing': T('Publishing…', 'Zverejňujem…', 'Zveřejňuji…'),
  'pack.sos.found.home.skip': T('DONE, I CALLED', 'HOTOVO, ZAVOLANÉ', 'HOTOVO, ZAVOLÁNO'),
  'pack.sos.found.home.locked': T('The find is published, so the contact, place and photo cannot be changed here any more.', 'Nález je zverejnený, preto kontakt, miesto a fotku tu už nezmeníš.', 'Nález je zveřejněný, proto kontakt, místo a fotku tu už nezměníš.'),
  'pack.sos.found.home.lockedEmail': T('You can still add an e-mail.', 'E-mail ešte doplniť môžeš.', 'E-mail ještě doplnit můžeš.'),
  'pack.sos.found.home.badEmail': T('The e-mail address is not valid.', 'E-mail nie je platný.', 'E-mail není platný.'),
  'pack.sos.found.home.sent': T('Published. People nearby will see it for 14 days.', 'Zverejnené. Ľudia v okolí to uvidia 14 dní.', 'Zveřejněno. Lidé v okolí to uvidí 14 dní.'),

  // ── 9 · podarilo sa ──────────────────────────────────────────────────────
  'pack.sos.found.ok.title': T('Did it work?', 'Podarilo sa?', 'Podařilo se?'),
  'pack.sos.found.ok.yes': T('YES, THE DOG IS SAFE', 'ÁNO, PES JE V BEZPEČÍ', 'ANO, PES JE V BEZPEČÍ'),
  'pack.sos.found.ok.no': T('NOT YET', 'NIE, ZATIAĽ NIE', 'NE, ZATÍM NE'),
  'pack.sos.found.ok.next': T('Another option', 'Ďalšia možnosť', 'Další možnost'),
  'pack.sos.found.ok.generic': T('Animal rescue and shelters near you', 'Pomoc pre zvieratá a útulky v okolí', 'Pomoc pro zvířata a útulky v okolí'),
  'pack.sos.found.ok.muniSk': T('Call the municipality or the city police: 159', 'Zavolaj obec alebo mestskú políciu 159', 'Zavolej obec nebo městskou policii 159'),
  'pack.sos.found.ok.muniCz': T('Call the municipality or the city police: 156', 'Zavolaj obec alebo mestskú políciu 156', 'Zavolej obec nebo městskou policii 156'),
  'pack.sos.found.ok.muniEn': T('Call the municipality or the emergency line: 112', 'Zavolaj obec alebo tiesňovú linku 112', 'Zavolej obec nebo tísňovou linku 112'),
  'pack.sos.found.ok.ainubis': T('Tell me what is going on. We will work out what to do next.', 'Napíš mi, čo sa deje. Poradíme sa, čo ďalej.', 'Napiš mi, co se děje. Poradíme se, co dál.'),
  'pack.sos.found.ok.ainubisBtn': T('ASK', 'OPÝTAŤ SA', 'ZEPTAT SE'),

  // ── 10 · ďakujeme ────────────────────────────────────────────────────────
  'pack.sos.found.thanks.title': T('The dog is going home because of you', 'Vďaka tebe ide domov', 'Díky tobě jde domů'),
  'pack.sos.found.thanks.titleSafe': T('The dog is safe because of you', 'Vďaka tebe je v bezpečí', 'Díky tobě je v bezpečí'),
  'pack.sos.found.thanks.text': T('Thank you for caring.', 'Ďakujeme, že ti pes nie je ľahostajný.', 'Děkujeme, že ti pes není lhostejný.'),
  'pack.sos.found.thanks.sent': T('The owner got your message about where the dog is.', 'Majiteľ dostal správu, kde je.', 'Majitel dostal zprávu, kde je.'),
  'pack.sos.found.thanks.done': T('DONE', 'HOTOVO', 'HOTOVO'),
  'pack.sos.found.thanks.emailTitle': T('Want to know how it ended?', 'Chceš vedieť, ako to dopadlo?', 'Chceš vědět, jak to dopadlo?'),
  'pack.sos.found.thanks.emailText': T('We will write to you when the owner gets in touch.', 'Napíšeme ti, keď sa majiteľ ozve.', 'Napíšeme ti, až se majitel ozve.'),
  'pack.sos.found.thanks.emailBtn': T('LET ME KNOW', 'DAJ MI VEDIEŤ', 'DEJ MI VĚDĚT'),
  'pack.sos.found.thanks.emailOk': T('Thanks, we will write to you.', 'Vďaka, napíšeme ti.', 'Díky, napíšeme ti.'),
  'pack.sos.found.thanks.inviteTitle': T('Have a dog too?', 'Máš aj ty psa?', 'Máš taky psa?'),
  'pack.sos.found.thanks.inviteText': T('Add him to the pack. If he ever got lost, the whole neighbourhood could look for him with you.', 'Pridaj ho do svorky. Keby sa raz stratil, celé okolie ho môže hľadať s tebou.', 'Přidej ho do smečky. Kdyby se jednou ztratil, celé okolí ho může hledat s tebou.'),
  'pack.sos.found.thanks.inviteBtn': T('ADD A DOG', 'PRIDAŤ PSA', 'PŘIDAT PSA'),

  // ── opačná zhoda: majiteľ vyhlásil stratu, v okolí je nález ──────────────
  'pack.sos.found.near.title': T('Someone nearby found a dog', 'Niekto v okolí našiel psa', 'Někdo v okolí našel psa'),
  'pack.sos.found.near.sub': T('Check if it is {name}.', 'Pozri, či to nie je {name}.', 'Podívej se, jestli to není {name}.'),
  'pack.sos.found.near.badge': T('FOUND', 'NÁJDENÝ', 'NALEZENÝ'),
  'pack.sos.found.near.label': T('Found dog', 'Nájdený pes', 'Nalezený pes'),
  'pack.sos.found.near.yes': T('YES, THAT IS HIM! CALL THE FINDER', 'ÁNO, TO JE ON! ZAVOLAŤ NÁLEZCOVI', 'ANO, TO JE ON! ZAVOLAT NÁLEZCI'),
  'pack.sos.found.near.no': T('NOT HIM', 'NIE JE TO ON', 'NENÍ TO ON'),
  'pack.sos.found.near.noContact': T('The finder left no contact. Look at the photo and the place.', 'Nálezca nenechal kontakt. Pozri si fotku a miesto.', 'Nálezce nenechal kontakt. Podívej se na fotku a místo.'),
  'pack.sos.found.near.called': T('The finder will get a message with a link to your page.', 'Nálezca dostane správu s odkazom na tvoju stránku.', 'Nálezce dostane zprávu s odkazem na tvou stránku.'),
  'pack.sos.found.near.callNow': T('CALL {phone}', 'ZAVOLAŤ {phone}', 'ZAVOLAT {phone}'),

  // ── FEED: nález v okolí ──────────────────────────────────────────────────
  'pack.sos.found.feed.bar': T('Found dog nearby', 'Nájdený pes v okolí', 'Nalezený pes v okolí'),
  'pack.sos.found.feed.text': T('Someone found a stray dog. Is it yours?', 'Niekto našiel túlavého psa. Je to tvoj?', 'Někdo našel toulavého psa. Je to tvůj?'),
  'pack.sos.found.feed.mine': T('OPEN MY SEARCH', 'OTVORIŤ MOJE PÁTRANIE', 'OTEVŘÍT MOJE PÁTRÁNÍ'),
  'pack.sos.found.feed.lost': T('MY DOG IS LOST', 'STRATIL SA MI PES', 'ZTRATIL SE MI PES'),

  // ── Pohotovosť: dovolal si sa? ───────────────────────────────────────────
  'pack.sos.found.vet.ask': T('Did you get through?', 'Dovolal si sa?', 'Dovolal ses?'),
  'pack.sos.found.vet.yes': T('YES', 'ÁNO', 'ANO'),
  'pack.sos.found.vet.no': T('NO', 'NIE', 'NE'),
  'pack.sos.found.vet.next': T('Next open: {name} · {km} km', 'Ďalšia otvorená: {name} · {km} km', 'Další otevřená: {name} · {km} km'),
  'pack.sos.found.vet.tryNext': T('Try the next one', 'Skús ďalšiu', 'Zkus další'),
  'pack.sos.found.vet.none': T('No other open clinic near you. Call 112.', 'Inú otvorenú kliniku v okolí nemáme. Volaj 112.', 'Žádnou další otevřenou kliniku v okolí nemáme. Volej 112.'),

  // ── Týranie: deje sa to práve teraz? ─────────────────────────────────────
  'pack.sos.found.abuse.title': T('Is it happening right now?', 'Deje sa to práve teraz?', 'Děje se to právě teď?'),
  'pack.sos.found.abuse.text': T('Someone is hurting a dog right now, or his life is at risk (bleeding, cannot stand, a chain cut into the neck).', 'Niekto psovi práve ubližuje, alebo je v ohrození života (krváca, nevie vstať, reťaz zarezaná do krku).', 'Někdo psovi právě ubližuje, nebo je v ohrožení života (krvácí, neumí vstát, řetěz zaříznutý do krku).'),
  'pack.sos.found.abuse.yes': T('YES, RIGHT NOW', 'ÁNO, TERAZ', 'ANO, TEĎ'),
  'pack.sos.found.abuse.no': T('NO, OVER A LONGER TIME', 'NIE, DLHODOBO', 'NE, DLOUHODOBĚ'),
  'pack.sos.found.abuse.tell': T('Tell the police', 'Polícii povedz', 'Policii řekni'),
  'pack.sos.found.abuse.say': T('The exact place · what is happening and what state the dog is in · why it must be stopped right away · what the person hurting him looks like.', 'Presné miesto · čo sa deje a v akom je stave pes · prečo treba zasiahnuť hneď · ako vyzerá človek, ktorý mu ubližuje.', 'Přesné místo · co se děje a v jakém je stavu pes · proč je třeba zasáhnout hned · jak vypadá člověk, který mu ubližuje.'),
  'pack.sos.found.abuse.safe': T('Do not step in yourself. If it is safe, film it.', 'Nezasahuj sám. Ak je to bezpečné, natáčaj.', 'Nezasahuj sám. Pokud je to bezpečné, natáčej.'),
  'pack.sos.found.abuse.done': T('Did you manage to report it?', 'Podarilo sa nahlásiť?', 'Podařilo se nahlásit?'),
  'pack.sos.found.abuse.doneYes': T('YES, CONTINUE', 'ÁNO, ĎALEJ', 'ANO, DÁL'),
  'pack.sos.found.abuse.doneNo': T('NO, CALL 112', 'NIE, ZAVOLAŤ 112', 'NE, ZAVOLAT 112'),
};
