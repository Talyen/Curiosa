import type { Piece } from './CabinetPiece';
import { RELIC_POOL } from '../game/data';
import { DECK_BY_ID } from '../game/decks';
import { CURIO_CONDITIONS, DECK_CONDITIONS, hasTable, howToFind, omenCondition, type Profile, REAGENT_CONDITIONS, TABLES, type Unlock } from '../game/progress';
import { REAGENTS, type ReagentId } from '../game/reagents';
import { OMENS, ROMAN } from '../game/rules';
import type { DeckId, Relic } from '../game/types';
import { curioLayers } from '../cabinetArt';
import { smallTableArt, tableArt, unlockArtOf } from '../preload';
import { CurioArt } from './CurioArt';
import { OmenArt } from './OmenArt';
import { ReagentArt } from './ReagentArt';

/** What every kind of find looks like and says, in the Collection and at the end of the run that found it. */
const conditionIn = (list: readonly { id: string; condition: string }[], id: string, profile: Profile) => {
  const deed = list.find((c) => c.id === id);
  return deed ? howToFind(deed, profile) : '';
};

export function curioPiece(r: Relic, profile: Profile): Piece {
  const found = profile.curios.includes(r.id);
  const won = found ? profile.stats.curioBestOmen?.[r.id] : undefined;
  return {
    id: r.id, src: unlockArtOf({ kind: 'curio', id: r.id }), layers: curioLayers(r.id), shape: 3 / 4, art: <CurioArt relic={r} />, name: r.name, found,
    rule: r.description, condition: conditionIn(CURIO_CONDITIONS, r.id, profile),
    about: won === undefined ? undefined : won > 0 ? `Won with Omen ${ROMAN[won]}` : 'Won with no Omen',
  };
}

export function deckPiece(id: DeckId, profile: Profile): Piece {
  const d = DECK_BY_ID[id];
  const found = profile.decks.includes(id);
  const wins = profile.stats.deckWins[id] ?? 0;
  const bestOmen = profile.stats.deckBestOmen?.[id] ?? 0;
  return {
    id, src: unlockArtOf({ kind: 'deck', id }), shape: 3 / 4, art: <span className={`deck-back is-${id}`} />, name: d.name, found, rule: d.rule, condition: conditionIn(DECK_CONDITIONS, id, profile),
    about: !found ? undefined : [
      wins ? `${wins} ${wins === 1 ? 'win' : 'wins'}` : 'Not yet won', bestOmen ? `best with Omen ${ROMAN[bestOmen]}` : '',
    ].filter(Boolean).join(', '),
  };
}

export function tablePiece(t: (typeof TABLES)[number], profile: Profile): Piece {
  const art = tableArt(t.id);
  return {
    id: t.id, src: art, small: smallTableArt(t.id), shape: 16 / 9, name: t.name, found: hasTable(t.id, profile), rule: '', condition: t.condition,
    art: <span className="table-sample">{art ? <img src={art} alt="" decoding="sync" draggable={false} /> : <span className="felt-layer" />}</span>,
  };
}

export function reagentPiece(id: ReagentId, profile: Profile): Piece {
  const r = REAGENTS[id];
  return { id, src: unlockArtOf({ kind: 'reagent', id }), shape: 1, art: <ReagentArt id={id} />, name: r.name, found: profile.reagents.includes(id), rule: r.rule, condition: conditionIn(REAGENT_CONDITIONS, id, profile) };
}

export function omenPiece(o: (typeof OMENS)[number], profile: Profile): Piece {
  return {
    id: String(o.level), src: unlockArtOf({ kind: 'omen', id: String(o.level) }), shape: 3 / 4, art: <OmenArt omen={o} />, name: o.name, found: o.level <= profile.omen,
    tag: `Omen ${ROMAN[o.level]}`, rule: o.rule, condition: omenCondition(o.level),
  };
}

/** What a run found, as the Collection will keep it. A new system has no picture, so it has no piece. */
export function unlockedPiece(u: Unlock, profile: Profile): Piece | undefined {
  const relic = u.kind === 'curio' && RELIC_POOL.find((r) => r.id === u.id);
  const table = u.kind === 'table' && TABLES.find((t) => t.id === u.id);
  const omen = u.kind === 'omen' && OMENS.find((o) => String(o.level) === u.id);
  const piece = relic ? curioPiece(relic, profile)
    : table ? tablePiece(table, profile)
    : omen ? omenPiece(omen, profile)
    : u.kind === 'deck' && u.id in DECK_BY_ID ? deckPiece(u.id as DeckId, profile)
    : u.kind === 'reagent' && u.id in REAGENTS ? reagentPiece(u.id as ReagentId, profile)
    : undefined;
  // It is new, so there is no record of it to tell.
  return piece && { ...piece, id: `${u.kind}-${u.id}`, found: true, about: undefined };
}
