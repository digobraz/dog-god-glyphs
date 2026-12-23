// MARKET — ROVINA vo VON (12. 12. 2026): hľadanie „Čo zháňaš?“, filter územia, chipy typov a kategórií,
// mriežka kariet, prázdny stav. Žije v paneli `PackMap` vedľa rovín VÝLETY a PODUJATIA (lock architektura-pack §2.1 + §8.1:
// obchod = vrstva, nie tab; iný obsah sa prepína HORE). Filtre a výsledky sú v zdieľanom stave (`bazaarData`), takže mapová
// vrstva (`BazaarMarkers`) kreslí presne tie isté inzeráty, ktoré vidno v zozname.
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { SearchMark, SysIcon } from '@/components/pack/SysIcon';
import { useFeedPos } from '@/components/pack/feed/feedData';
import { PF_FIELD_CSS, PACK_THEME as T } from '@/components/pack/packTheme';
import {
  INIT, RADII, categoriesFor, nameOf, widerScope, useBazaarBrowseLoader, useBazaarCatalog, useBrowseResults, useBrowseState,
} from '@/lib/bazaar/bazaarData';
import { BAZAAR_CSS, Chip, ListingCard, MarketGlyph, useBazaarTx } from './bazaarUi';

export function BazaarBrowse({ active = true, wide = false }: { active?: boolean; wide?: boolean }) {
  const { tx } = useBazaarTx();
  const navigate = useNavigate();
  const { pos } = useFeedPos();
  const [s, set] = useBrowseState();
  const { categories } = useBazaarCatalog();
  // Neprihlásený (DEV bez prihlásenia, verejná /map) Market nečíta — databáza ho nepustí. Namiesto „skús o chvíľu“, ktoré
  // nikdy nepríde, dostane cestu dnu (Matej 13. 12. 2026: *„ano doplň“*). Texty sú tie isté ako na zamknutej mape.
  const [guest, setGuest] = useState(false);
  useEffect(() => { let on = true; void supabase.auth.getSession().then(({ data }) => { if (on) setGuest(!data.session); }); return () => { on = false; }; }, []);
  useBazaarBrowseLoader(active, pos);
  const res = useBrowseResults();

  const wider = !res.loading && !res.error && res.items.length === 0 ? widerScope(s) : null;
  const widerLabel = wider?.scope === 'country' ? tx('pack.bazaar.allSk', 'All of Slovakia') : wider ? tx('pack.bazaar.radius', '{n} km', { n: wider.km }) : '';

  return (
    <div className="bz" data-bazaar-browse>
      <style>{PF_FIELD_CSS}{BAZAAR_CSS}</style>

      {/* Občania / Pobočky zanikli 13. 12. 2026. Hľadanie je PRVÉ pod hlavičkou a lupa v hlavičke pri Markete nie je
          (Matej: *„lupu by som dal ako bola v textarei ako prvá pod headrom, ale zhora by som ju dal preč… len pri markete“*). */}
      <label className="bz-search pf-field">
        <SearchMark size={20} />
        <input type="search" value={s.q} onChange={(e) => set({ q: e.target.value })} maxLength={80}
          placeholder={tx('pack.bazaar.search', 'What are you looking for?')} aria-label={tx('pack.bazaar.search', 'What are you looking for?')} />
      </label>

      <BazaarFilterRows />

      {res.loading && !res.items.length && (
        <div className="bz-grid" aria-hidden>
          {[0, 1, 2, 3].map((i) => <div key={i} className="pk-skel bz-skel" />)}
        </div>
      )}
      {guest && !res.loading && res.items.length === 0 && (
        <div className="bz-empty">
          <button type="button" className="pk-b3 pk-b3--lapis" style={{ height: 48, padding: '0 16px' }}
            onClick={() => navigate(`/login?return=${encodeURIComponent(window.location.pathname + window.location.search)}`)}>
            {tx('pack.mapLocked.alreadyMember', 'Already one of us? Sign in')}
          </button>
        </div>
      )}
      {res.error && !guest && <p className="bz-note bz-note--bad" role="alert">{tx('pack.bazaar.error', 'This did not load. Try again in a moment.')}</p>}
      {!guest && !res.loading && !res.error && res.items.length === 0 && (
        <div className="bz-empty">
          <b>{tx('pack.bazaar.empty.title', 'Nothing here yet')}</b>
          <p>{tx('pack.bazaar.empty.text', 'Try a wider area, or be the first to offer something to the pack.')}</p>
          {wider && <button type="button" className="pk-b3 pk-b3--paper" style={{ maxWidth: 280 }} onClick={() => set(wider)}>{tx('pack.bazaar.widen', 'Widen to {x}', { x: widerLabel })}</button>}
          {!wider && (s.scope !== 'all' || s.typeId || s.q.trim()) && <button type="button" className="pk-b3 pk-b3--paper" style={{ maxWidth: 280 }} onClick={() => set(INIT)}>{tx('pack.bazaar.reset', 'Reset')}</button>}
          <button type="button" className="pk-b3 pk-b3--lapis" style={{ maxWidth: 280 }} onClick={() => navigate(`/pack/bazaar/new?wanted=1${s.q.trim() ? `&q=${encodeURIComponent(s.q.trim())}` : ''}`)}>
            {tx('pack.bazaar.wantAdd', 'Add what you are looking for')}
          </button>
        </div>
      )}
      {res.items.length > 0 && (
        <div className={`bz-grid${wide ? ' bz-grid--wide' : ''}`}>
          {res.items.map((l) => (
            <ListingCard key={l.id} l={l} cat={categories.find((c) => c.id === l.category_id)} onOpen={() => navigate(`/pack/bazaar/${l.id}`)} />
          ))}
        </div>
      )}
      <p className="bz-note" style={{ color: T.inkWarm }}>{tx('pack.bazaar.noPay', 'Payments happen between you and the seller. DOGYPT only connects the pack.')}</p>
    </div>
  );
}

/** Filtre Marketu (územie, typ, kategória, radenie) — JEDEN zdroj pre zoznam aj šuplík filtra na mape (Matej 13. 12. 2026:
 *  *„filter v markete otvára filter výletov… každý filter by mal mať iné položky podľa výberu hlavného smeru“*). */
export function BazaarFilterRows() {
  const { tx, lang } = useBazaarTx();
  const { pos, canAsk, ask } = useFeedPos();
  const [s, set] = useBrowseState();
  const { types, categories } = useBazaarCatalog();
  const leaves = s.typeId ? (() => { const all = categoriesFor(categories, s.typeId); return all.filter((c) => !all.some((k) => k.parent_id === c.id)); })() : [];
  return (
    <>
      <div className="bz-row" role="group" aria-label={tx('pack.bazaar.area', 'Area')}>
        {!pos && canAsk && <Chip onClick={ask}><SysIcon name="poloha" size={16} />{tx('pack.bazaar.useLocation', 'Use my location')}</Chip>}
        {pos && RADII.map((km) => (
          <Chip key={km} on={s.scope === 'radius' && s.km === km} onClick={() => set(s.scope === 'radius' && s.km === km ? { scope: 'all' } : { scope: 'radius', km })}>
            {tx('pack.bazaar.radius', '{n} km', { n: km })}
          </Chip>
        ))}
        {(['SK', 'CZ'] as const).map((c) => (
          <Chip key={c} on={s.scope === 'country' && s.country === c} onClick={() => set(s.scope === 'country' && s.country === c ? { scope: 'all' } : { scope: 'country', country: c })}>
            {c === 'SK' ? tx('pack.bazaar.allSk', 'All of Slovakia') : tx('pack.bazaar.cz', 'Czechia')}
          </Chip>
        ))}
      </div>

      <div className="bz-row" role="group" aria-label={tx('pack.bazaar.types', 'Type')}>
        <Chip on={!s.typeId} onClick={() => set({ typeId: null, categoryId: null })}>{tx('pack.bazaar.all', 'All')}</Chip>
        {types.map((ty) => (
          <Chip key={ty.id} on={s.typeId === ty.id} onClick={() => set({ typeId: s.typeId === ty.id ? null : ty.id, categoryId: null })}>
            <MarketGlyph it={ty} size={22} />{nameOf(ty.name, lang)}
          </Chip>
        ))}
      </div>
      {leaves.length > 0 && (
        <div className="bz-row" role="group" aria-label={tx('pack.bazaar.categories', 'Category')}>
          {leaves.map((c) => (
            <Chip key={c.id} on={s.categoryId === c.id} onClick={() => set({ categoryId: s.categoryId === c.id ? null : c.id })}>
              <MarketGlyph it={c} size={22} />{nameOf(c.name, lang)}
            </Chip>
          ))}
        </div>
      )}
      <div className="bz-row" role="group" aria-label={tx('pack.bazaar.sort', 'Sort')}>
        <Chip on={s.sort === 'new'} onClick={() => set({ sort: 'new' })}>{tx('pack.bazaar.sort.new', 'Newest')}</Chip>
        <Chip on={s.sort === 'near'} disabled={!pos} onClick={() => set({ sort: 'near' })}>{tx('pack.bazaar.sort.near', 'Nearest')}</Chip>
        <Chip on={s.sort === 'cheap'} onClick={() => set({ sort: 'cheap' })}>{tx('pack.bazaar.sort.cheap', 'Cheapest')}</Chip>
      </div>
    </>
  );
}

/** Obsah šuplíka filtra na mape v rovine Market — tie isté triedy ako filtre výletov (`.trp-msheet-body/-foot`), iné položky. */
export function BazaarFilterSheet({ onDone }: { onDone: () => void }) {
  const { tx } = useBazaarTx();
  const [, set] = useBrowseState();
  const res = useBrowseResults();
  return (
    <>
      <div className="trp-msheet-body">
        <style>{BAZAAR_CSS}</style>
        <div className="bz"><BazaarFilterRows /></div>
      </div>
      <div className="trp-msheet-foot">
        <button type="button" className="trp-msheet-clear pk-b3 pk-b3--paper" onClick={() => set(INIT)}>{tx('pack.bazaar.reset', 'Reset')}</button>
        <button type="button" className="trp-msheet-show pk-b3 pk-b3--lapis" onClick={onDone}>{tx('pack.bazaar.showN', 'Show {n}', { n: res.items.length })}</button>
      </div>
    </>
  );
}
