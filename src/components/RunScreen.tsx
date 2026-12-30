import { Check, Copy } from 'lucide-react';
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react';
import { sfx } from '../audio';
import { copyText } from '../clipboard';
import { CHALLENGE_BY_ID } from '../game/challenges';
import { CHARTERS } from '../game/charters';
import { ELEMENTS } from '../game/data';
import { DECK_BY_ID } from '../game/decks';
import { EVENTS } from '../game/events';
import { curioName, curioRule, curioTitle } from '../game/finishes';
import { raisedNames } from '../game/pokerEngine';
import { actName, OMENS, TIER_NAMES } from '../game/rules';
import { actBossOf, bitterAhead, type Bounty, type RunState } from '../game/run';
import { affinityRates, TRAITS } from '../game/traits';
import { treatmentEffects } from '../game/treatments';
import type { HandKind } from '../game/types';
import { CurioArt } from './CurioArt';
import { DeckRows } from './DeckDialog';
import { EventArt } from './EventArt';
import { ElementSvg } from './FantasyArt';
import { OmenArt } from './OmenArt';
import { RichEffectText } from './RichEffectText';
import { CharterArt } from './ShopArt';
import { Tooltip } from './Tooltip';
import { TooltipText } from './TooltipText';
import './run-screen.css';

/** What the dragon sees: who has been beaten and who waits, every card still to draw, and what is carried. */

/** A thing carried. Its rule is read on it, or beside it where there is room. */
function Kept({ art, name, title = name, rule, className }: { art: ReactNode; name: string; title?: string; rule: string; className: string }) {
  return (
    <Tooltip triggerMode="inspect" preferred="top" content={<TooltipText title={title} rule={rule} />}>
      <button type="button" className={`run-kept ${className}`} aria-label={name}>
        <span className="run-kept-art">{art}</span>
        <span className="run-kept-copy"><strong>{name}</strong><small><RichEffectText text={rule} /></small></span>
      </button>
    </Tooltip>
  );
}

export function RunScreen({ run, payout }: { run: RunState; payout: Bounty | null }) {
  const [copied, setCopied] = useState(false);
  const copyTimer = useRef(0);
  useEffect(() => () => window.clearTimeout(copyTimer.current), []);

  const between = run.phase === 'shop';
  const boss = actBossOf(run);
  const rates = boss && affinityRates(boss, bitterAhead(run));
  /** The fight being fought, or the next one. */
  const at = run.encounterIndex + (between ? 1 : 0);
  const acts = [...new Set(run.encounters.map((e) => e.act))];
  // Endless runs on, so the road shows the acts around this one.
  const here = Math.max(0, acts.indexOf(run.encounters[at]?.act ?? acts.at(-1)!));
  const from = Math.max(0, Math.min(here - 1, acts.length - 3));

  const challenge = run.challenge && CHALLENGE_BY_ID[run.challenge];
  const deck = challenge || DECK_BY_ID[run.deck];
  const slots = run.extraCurioSlots ?? 0;
  const sewn = run.handSizeMod ?? 0;
  const tailored = [
    slots > 0 && `Carry ${slots} more Curio${slots === 1 ? '' : 's'}.`,
    sewn !== 0 && `Hand size ${sewn > 0 ? '+' : '−'}${Math.abs(sewn)}.`,
  ].filter(Boolean).join(' ');
  const penalty = run.discardPenalty ?? 0;
  const carried = [
    { id: 'deck', art: <span className={`deck-back is-${run.deck}`} />, name: deck.name, rule: deck.rule },
    ...OMENS.filter((o) => o.level <= run.omen).map((o) => ({ id: `omen-${o.level}`, art: <OmenArt omen={o} />, name: o.name, rule: o.rule })),
    ...(run.charters ?? []).map((id) => ({ id, art: <CharterArt id={id} />, name: CHARTERS[id].name, rule: CHARTERS[id].rule })),
    ...(tailored ? [{ id: 'pocket', art: <EventArt id="aether-vellum" />, name: EVENTS['aether-vellum'].name, rule: tailored }] : []),
    ...(penalty > 0 ? [{ id: 'salt', art: <EventArt id="philosophers-salt" />, name: EVENTS['philosophers-salt'].name, rule: `${penalty} fewer Discard${penalty === 1 ? '' : 's'} in every fight.` }] : []),
  ];
  const raised = (Object.entries(run.pokerLevels) as [HandKind, number][]).filter(([, level]) => level > 1).sort((a, b) => b[1] - a[1]);

  const copySeed = async () => {
    if (!run.seed) return;
    sfx.uiClick();
    if (!await copyText(run.seed)) return;
    setCopied(true);
    window.clearTimeout(copyTimer.current);
    copyTimer.current = window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="run-screen">
      <h1>This Run</h1>

      <ol className="run-road" aria-label="Opponents">
        {acts.slice(from, from + 3).map((act) => (
          <li key={act}>
            <span className="run-road-act">
              {run.encounters.map((enemy, i) => {
                if (enemy.act !== act) return null;
                const beaten = i < at;
                const known = beaten || enemy === boss || (i === at && !between);
                const said = `${known ? enemy.name : TIER_NAMES[enemy.tier]}${beaten ? ', beaten' : i === at ? (between ? ', next' : ', now') : known ? ', ahead' : ', unknown'}`;
                return (
                  <span key={i} role="img" aria-label={said} className={`run-foe ${beaten ? 'is-beaten' : known ? '' : 'is-hidden'} ${i === at ? 'is-here' : ''}`}>
                    {known ? <img src={enemy.art} alt="" draggable={false} /> : <span className={`deck-back is-${run.deck}`} />}
                  </span>
                );
              })}
            </span>
            <span className="run-act">{actName(act)}</span>
          </li>
        ))}
      </ol>

      <section className="run-deck" aria-label={between ? `${run.template.length} cards in the deck` : `${run.drawPile.length} of ${run.template.length} cards left to draw`}>
        <DeckRows deck={run.template} drawPile={between ? undefined : run.drawPile} drawn={[...run.hand, ...(run.discardPile ?? [])]}
          deckId={run.deck} effects={treatmentEffects(run.relics, run.hushed)} />
      </section>

      <section className="run-carried" aria-label="Boss and what you carry">
        {boss && rates && (
          <div className="run-ahead">
            <strong>{boss.name}</strong>
            <span className="run-ahead-meets">
              <span style={{ color: ELEMENTS[boss.weakness].color }}><ElementSvg element={boss.weakness} size={16} /> Weak to {ELEMENTS[boss.weakness].name}, {rates.weak}</span>
              <span style={{ color: ELEMENTS[boss.resistance].color }}><ElementSvg element={boss.resistance} size={16} /> Resists {ELEMENTS[boss.resistance].name}, {rates.resist}</span>
            </span>
            {boss.traits.map((t) => <p key={t}><b>{TRAITS[t].name}</b> <RichEffectText text={TRAITS[t].rule(boss)} /></p>)}
          </div>
        )}
        {run.relics.length > 0 && (
          <div className="run-curios" style={{ '--n': Math.max(5, run.relics.length) } as CSSProperties}>
            {run.relics.map((relic) => <Kept key={relic.id} className="is-curio" art={<CurioArt relic={relic} />} name={curioName(relic)} title={curioTitle(relic)} rule={curioRule(relic)} />)}
          </div>
        )}
        <div className="run-rules" data-many={carried.length > 4 || undefined}>
          {carried.map(({ id, ...kept }) => <Kept key={id} className="is-rule" {...kept} />)}
        </div>
        {raised.length > 0 && (
          <ul className="run-levels" aria-label="Hand levels">
            {raised.map(([kind, level]) => <li key={kind}><RichEffectText text={raisedNames(kind, run.runStats.hands ?? {}).join(' and ')} /> <b>level {level}</b></li>)}
          </ul>
        )}
        {(run.seed || payout) && (
          <div className="run-foot">
            {payout && <p>Last payout: ${payout.reward} bounty, ${payout.unusedPlays} for spare plays, ${payout.interest} interest{payout.mintingBonus + payout.wagerBonus > 0 && `, $${payout.mintingBonus + payout.wagerBonus} bonus`}</p>}
            {run.seed && (
              <button type="button" onClick={copySeed} aria-label={copied ? 'Seed copied' : `Copy seed ${run.seed}`}>
                {run.dailyDate ? `Daily run, ${run.dailyDate}` : 'Seed'} <span>{run.seed}</span> {copied ? <Check size={15} /> : <Copy size={15} />}
              </button>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
