import { useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import type { Card, CardSelection, GameStateView, PlayerState } from "../../api/game";
import { describeEvent } from "../../lib/gameFeed";
import type { TableDesign } from "../../lib/tableLook";
import { cardRank, suitSymbol } from "../CardFace";
import ArenaStage from "../arena/ArenaStage";
import ChatBubble from "../ChatBubble";
import Icon from "../Icon";
import NudgeButton from "../NudgeButton";
import { reconcileFaceDown, reconcileFaceUp } from "../PlayerPanel";
import { CardBack, DesignContext, RoundCard, SeatName } from "./cards";
import { LogList } from "./RoundLog";
import { faceOf, handLayout, initials, isCrowded, isOut, opponentsAround, seatPlaces, sideSeats, type SeatPlace } from "./seats";
import Sheet from "./Sheet";
import "../../styles/round-table.css";

export type RoundTableProps = {
  /** Round draws plain seats and cards; the other designs add pictures, and their stylesheet does the rest. */
  design: TableDesign;
  phone: boolean;
  state: GameStateView;
  you: PlayerState;
  /** Player ids in the order they were first seen; it does not change when the direction turns. */
  seatOrder: string[];
  setupStage: boolean;
  yourTurn: boolean;
  nextPlayerId: string | null;
  selected: CardSelection[];
  /** The pile is selected: the viewer has no legal card, so the main button picks up. */
  mustPickUp: boolean;
  /** An action is on its way to the server. */
  pending: boolean;
  /** Input is locked while a burned pile is still shown. */
  locked: boolean;
  /** Playing hand and face-up cards together needs the whole hand. */
  mixedIncomplete: boolean;
  canSelectFaceUp: boolean;
  canSelectFaceDown: boolean;
  swapCount: number;
  canSwap: boolean;
  waitingFor: PlayerState[];
  speakingIds: Set<string>;
  chatByPlayer: Record<string, { text: string; ts: number }>;
  flipNotice: { seq: number; card: Card } | null;
  boardRef: RefObject<HTMLElement>;
  fxRef: RefObject<HTMLDivElement>;
  switcher: ReactNode;
  onToggle: (source: CardSelection["source"], index: number) => void;
  onPlay: () => void;
  onPickUp: () => void;
  onSwap: () => void;
  onReady: () => void;
  onStarter: (playerId: string) => void;
  onNudge: () => boolean;
};

const POOP = (
  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M12.2 2.8c2.3 1 3.2 2.7 2.4 4.4 2.1.4 3 2.2 2.1 4 2.6.5 3.7 3 2.4 5 1.7 1.8.6 4.800-2.300 4.800H7.200c-2.900 0-4-3-2.300-4.800-1.300-2-.2-4.500 2.400-5-.9-2 .4-3.700 2.500-4 1.800-.4 2.900-2 2.400-4.400z" />
    <path d="M9.500 13.500v1M14.500 13.500v1M9.500 17.300c1.500 1.200 3.500 1.200 5 0" />
  </svg>
);

const plural = (count: number, one: string) => `${count} ${one}${count === 1 ? "" : "s"}`;

function nameList(players: PlayerState[]): string {
  const names = players.map((player) => (player.isYou ? "you" : player.username));
  if (names.length > 3) return plural(names.length, "player");
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0] ?? "";
}

/** Small face-up cards laid over their face-down cards. The edge below shows which piles still hide a card. */
function MiniStacks({ player }: { player: PlayerState }) {
  const count = Math.max(player.faceUp.length, player.faceDownCount);
  return (
    <span className="rt-stacks" aria-hidden="true" style={{ "--stacks": Math.max(3, count) } as CSSProperties}>
      {Array.from({ length: count }, (_, slot) => (
        <span className="rt-stack" key={slot}>
          {slot < player.faceDownCount && <CardBack />}
          {player.faceUp[slot] && <RoundCard card={player.faceUp[slot]} hidden />}
        </span>
      ))}
    </span>
  );
}

function Seat({ design, player, place, order, face, setup, turn, next, speaking, bubble, onOpen }: {
  design: TableDesign; player: PlayerState; place: SeatPlace; order: number; face: number; setup: boolean; turn: boolean; next: boolean; speaking: boolean;
  bubble?: { text: string; ts: number }; onOpen: () => void;
}) {
  const out = isOut(player);
  const status = out ? "Out" : setup ? (player.ready ? "Ready" : "Choosing") : `${player.handCount} in hand${next ? ", next" : ""}`;
  return (
    <div className={`rt-seat rt-seat-${place.zone}${place.zone === "side" && place.x > 50 ? " is-right" : ""}${turn ? " is-turn" : ""}${next ? " is-next" : ""}${out ? " is-out" : ""}${speaking ? " is-speaking" : ""}`}
      style={{ "--x": `${place.x}%`, "--y": `${place.y}%`, "--order": -order } as CSSProperties} data-seat-id={player.playerId}>
      <button type="button" onClick={onOpen}
        aria-label={`${player.username}, ${status}${turn ? ", playing now" : ""}${speaking ? ", speaking" : ""}. Show cards`}>
        {design === "round" ? <SeatName name={player.username} /> : (
          <span className="rt-seat-head">
            <span className="rt-avatar" data-face={face} aria-hidden="true">{design === "oldschool" && initials(player.username)}</span>
            <SeatName name={player.username} />
            <span className={`rt-seat-count${setup && player.ready ? " is-ready" : ""}`}>{out ? "Out" : !setup ? player.handCount : player.ready ? "✓" : "…"}</span>
          </span>
        )}
        {design === "round" && <span className="rt-seat-status">{status}</span>}
        <MiniStacks player={player} />
      </button>
      {bubble && <ChatBubble key={bubble.ts} text={bubble.text} />}
    </div>
  );
}

/** The discard pile. The whole pile is one button that shows every card in it. */
function DiscardPile({ cards, count, onOpen }: { cards: Card[]; count: number; onOpen: () => void }) {
  const top = cards[cards.length - 1];
  if (!top) return <div className="rt-pile rt-pile-empty" data-fx="discard" data-fx-size role="img" aria-label="The pile is empty" />;
  // An 8 is see-through: the card it copies stays readable beside it.
  let beneath: Card | undefined;
  if (top.rule === "TRANSPARENT") beneath = [...cards].reverse().find((card) => card.rule !== "TRANSPARENT");
  const under = beneath ?? cards[cards.length - 2];
  const topName = `${cardRank(top.value)}${suitSymbol(top.suit)}`;
  return (
    <button type="button" className={`rt-pile${beneath ? " is-split" : ""}`} data-fx="discard" data-fx-size onClick={onOpen}
      aria-label={`Look at the pile, ${plural(count, "card")}. On top: ${topName}${beneath ? ` over ${cardRank(beneath.value)}${suitSymbol(beneath.suit)}` : ""}`}>
      {under && <RoundCard card={under} className="rt-pile-under" hidden />}
      <RoundCard card={top} className="rt-pile-top" hidden />
      <span className="rt-pile-count" aria-hidden="true">{count}</span>
    </button>
  );
}

/** Your own face-up and face-down cards. A slot keeps its place after its card is played. */
function OwnTable({ player, large, selected, onFaceUp, onFaceDown }: {
  player: PlayerState; large: boolean; selected: CardSelection[];
  onFaceUp?: (index: number) => void; onFaceDown?: (index: number) => void;
}) {
  const memory = useRef<{ up: (Card | null)[]; down: boolean[]; picked: number[] }>({ up: [], down: [], picked: [] });
  const up = reconcileFaceUp(memory.current.up, player.faceUp);
  const down = reconcileFaceDown(memory.current.down, player.faceDownCount, memory.current.picked);
  memory.current = { up, down, picked: selected.filter((item) => item.source === "faceDown").map((item) => item.index) };
  const isSelected = (source: CardSelection["source"], index: number) => selected.some((item) => item.source === source && item.index === index);
  let upIndex = 0;
  let downIndex = 0;
  return (
    <div className={`rt-own${large ? " is-large" : ""}`} data-own-cards="faceUp" role="group" aria-label="Your table cards">
      {Array.from({ length: Math.max(up.length, down.length) }, (_, slot) => {
        const card = up[slot];
        const cardIndex = card ? upIndex++ : -1;
        const backIndex = down[slot] ? downIndex++ : -1;
        return (
          <span className="rt-stack" key={slot}>
            {backIndex >= 0 && (onFaceDown ? (
              <button type="button" className={`rt-back${isSelected("faceDown", backIndex) ? " is-selected" : ""}`}
                aria-label={`Face-down card ${backIndex + 1}`} aria-pressed={isSelected("faceDown", backIndex)} onClick={() => onFaceDown(backIndex)} />
            ) : <CardBack />)}
            {card && <RoundCard card={card} own selected={isSelected("faceUp", cardIndex)} onToggle={onFaceUp && (() => onFaceUp(cardIndex))} />}
          </span>
        );
      })}
    </div>
  );
}

function Hand({ cards, phone, selected, onToggle }: { cards: Card[]; phone: boolean; selected: CardSelection[]; onToggle?: (index: number) => void }) {
  const { mode, rows, perRow } = handLayout(cards.length, phone);
  const middle = (cards.length - 1) / 2;
  return (
    <div className={`rt-hand is-${mode}${rows > 2 ? " is-dense" : ""}`} data-own-cards="hand" role="group" aria-label={`Your hand, ${plural(cards.length, "card")}`}
      style={{ "--n": perRow, "--rows": rows, "--spread": cards.length <= 3 ? 0.95 : 0.63 } as CSSProperties}>
      {cards.map((card, index) => {
        const offset = index - middle;
        const spread = Math.min(5, 26 / Math.max(1, cards.length));
        const place = mode === "fan"
          ? { "--i": offset, "--r": `${offset * spread}deg`, "--dip": `${offset * offset * spread * 0.55}px` }
          : { "--i": index % perRow, "--row": Math.floor(index / perRow) };
        return (
          <RoundCard key={`${card.suit}-${card.value}-${index}`} card={card} own style={place as CSSProperties}
            selected={selected.some((item) => item.source === "hand" && item.index === index)} onToggle={onToggle && (() => onToggle(index))} />
        );
      })}
    </div>
  );
}

export default function RoundTable(props: RoundTableProps) {
  const { design, phone, state, you, seatOrder, setupStage, yourTurn, nextPlayerId, selected, mustPickUp, pending, locked, mixedIncomplete,
    canSelectFaceUp, canSelectFaceDown, swapCount, canSwap, waitingFor, speakingIds, chatByPlayer, flipNotice, boardRef, fxRef, switcher } = props;
  const [sheet, setSheet] = useState<"pile" | "log" | null>(null);
  const [seatId, setSeatId] = useState<string | null>(null);
  const closeSheet = () => { setSheet(null); setSeatId(null); };

  const opponents = opponentsAround(state.players, seatOrder);
  const places = seatPlaces(design, opponents.length);
  const sides = sideSeats(opponents.length);
  const topSeats = design === "round" || design === "oldschool" ? opponents.length - sides * 2 : 0;
  const crowded = isCrowded(design, opponents.length);
  const current = state.players.find((player) => player.playerId === state.currentPlayerId);
  const hand = you.hand ?? [];
  const youAreOut = !setupStage && isOut(you) && hand.length === 0;
  // With an empty hand you play from the table, so those cards move to where the hand was and grow.
  const playFromTable = !setupStage && hand.length === 0 && !youAreOut;
  const latest = state.events?.[state.events.length - 1];
  const openSeat = seatId ? state.players.find((player) => player.playerId === seatId) : undefined;

  // The draw pile takes the bottom corner away from the player who follows you, where the arrow points.
  const order = state.players;
  const ownIndex = order.findIndex((player) => player.isYou);
  const follower = Array.from({ length: order.length - 1 }, (_, step) => order[(ownIndex + step + 1) % order.length]).find((player) => !isOut(player));
  const followerSeat = follower ? opponents.findIndex((player) => player.playerId === follower.playerId) : -1;
  const nextIsLeft = followerSeat >= 0 && places[followerSeat].x < 50;
  const showArrow = design !== "chunky" && yourTurn && !setupStage && !state.finished && !crowded && opponents.length > 1 && nextPlayerId === follower?.playerId;

  const playCount = selected.length;
  const playable = yourTurn && !pending && !locked && playCount > 0 && !mixedIncomplete;
  const canPickUp = yourTurn && !pending && !locked && state.discardCount > 0;
  const heading = state.finished ? "Game over" : yourTurn ? "Your turn" : `${current?.username ?? "Someone"}'s turn`;

  const ownTable = (
    <OwnTable player={you} large={playFromTable} selected={selected}
      onFaceUp={canSelectFaceUp ? (index) => props.onToggle("faceUp", index) : undefined}
      onFaceDown={canSelectFaceDown ? (index) => props.onToggle("faceDown", index) : undefined} />
  );
  const drawPile = (
    <div className="rt-draw" role="img" aria-label={`Draw pile, ${plural(state.deckCount, "card")} left`}>
      {state.deckCount > 0 ? <CardBack data-fx="draw" /> : <span className="rt-draw-empty" data-fx="draw" />}
      <span>{state.deckCount} left</span>
    </div>
  );

  const nextPlayer = state.players.find((player) => player.playerId === nextPlayerId);
  const turn = (
    <div className={`rt-turn${speakingIds.has(you.playerId) ? " is-speaking" : ""}`}>
      {chatByPlayer[you.playerId] && <ChatBubble key={chatByPlayer[you.playerId].ts} text={chatByPlayer[you.playerId].text} />}
      {setupStage ? (
        <div>
          <h1>{you.ready ? "You're ready" : "Swap hand cards with cards on the table"}</h1>
          {(you.ready || !phone) && waitingFor.length > 0 && <p>Waiting for {nameList(waitingFor)}.</p>}
        </div>
      ) : (
        <h1 aria-live="polite">{heading}</h1>
      )}
      {design === "chunky" && !setupStage && <p className="rt-said">{latest ? describeEvent(latest) : "Moves and events will show up here."}</p>}
    </div>
  );

  return (
    <DesignContext.Provider value={design}>
    <main className={`rt-board${setupStage ? " is-setup" : ""}${crowded ? " is-crowded" : ""}${topSeats % 2 === 1 ? " has-top-middle" : ""}${topSeats > 2 ? " has-wide-top" : ""}${nextIsLeft ? " is-mirrored" : ""}`} ref={boardRef}>
      {design === "arena" && <ArenaStage state={state} boardRef={boardRef} />}
      <header className="rt-bar">
        <div className="rt-you">
          <strong>{you.username}</strong>
          <span>{Number.isFinite(you.eloScore) ? `Elo ${Math.round(you.eloScore)}, room ` : "Room "}{state.sessionId}</span>
        </div>
        <NudgeButton onNudge={props.onNudge} icon={POOP} />
        {phone && (
          <>
            <button type="button" className="rt-icon" aria-label="Game log" onClick={() => setSheet("log")}><Icon name="list" size={24} /></button>
            {/* ChatPanel's floating button is placed over this gap (round-table.css). */}
            <span className="rt-chat-gap" />
          </>
        )}
        {switcher}
      </header>
      {phone && design !== "chunky" && <p className="rt-latest" role="status">{latest ? describeEvent(latest) : "Moves and events will show up here."}</p>}

      <section className="rt-felt" aria-label="Game table">
        <div className="rt-seats" data-rows={Math.ceil(opponents.length / 2)} style={{ "--seats": opponents.length, "--rows": Math.ceil(opponents.length / 2) } as CSSProperties}>
          {opponents.map((player, index) => (
            <Seat key={player.playerId} design={design} player={player} place={places[index] ?? places[places.length - 1]} order={index}
              face={faceOf(seatOrder, player.playerId)} setup={setupStage}
              turn={!setupStage && !state.finished && player.playerId === state.currentPlayerId}
              next={!setupStage && player.playerId === nextPlayerId && player.playerId !== state.currentPlayerId}
              speaking={speakingIds.has(player.playerId)} bubble={chatByPlayer[player.playerId]} onOpen={() => setSeatId(player.playerId)} />
          ))}
        </div>
        {(design === "modern" || design === "chunky" || design === "arena") && <span className="rt-watcher" aria-hidden="true" />}
        {design === "chunky" && turn}
        {showArrow && (
          <svg className="rt-arrow" viewBox="0 0 80 104" role="img" aria-label={`${follower?.username} plays next`}>
            <path d="M4 96C40 84 58 56 60 10M48 22 60 8l14 12" />
          </svg>
        )}
        <div className="rt-centre">
          {setupStage ? (
            <>
              {drawPile}
              <Starter state={state} disabled={pending} onStarter={props.onStarter} />
            </>
          ) : (
            <div className="rt-middle">
              <DiscardPile cards={state.discardPile} count={state.discardCount} onOpen={() => setSheet("pile")} />
              {drawPile}
              {design === "chunky" && (
                <span className="rt-next">
                  {nextPlayer && !state.finished && (
                    <>
                      <svg viewBox="0 0 80 104" aria-hidden="true" focusable="false"><path d="M4 96C40 84 58 56 60 10M48 22 60 8l14 12" /></svg>
                      <span>{nextPlayer.isYou ? "You're next" : <><SeatName name={nextPlayer.username} /> next</>}</span>
                    </>
                  )}
                </span>
              )}
            </div>
          )}
          {!playFromTable && ownTable}
        </div>
      </section>

      <section className={`rt-seat-own${yourTurn && !setupStage && !state.finished ? " is-turn" : ""}`} data-seat-id={you.playerId} aria-label="Your cards">
        {design !== "chunky" && turn}
        {yourTurn && !setupStage && !state.finished && (
          <>
            <button type="button" className={`rt-pick ${mustPickUp ? "rt-main" : "rt-outline"}`} disabled={!canPickUp} onClick={props.onPickUp}>
              {pending && mustPickUp ? "Sending…" : "Pick up"}
            </button>
            {!mustPickUp && (
              <button type="button" className="rt-main rt-play-button" disabled={!playable} onClick={props.onPlay}>
                {pending ? "Sending…" : playCount > 0 ? `Play (${playCount})` : "Play"}
              </button>
            )}
          </>
        )}
        {hand.length > 0
          ? <Hand cards={hand} phone={phone} selected={selected} onToggle={setupStage && you.ready ? undefined : (index) => props.onToggle("hand", index)} />
          : <div className="rt-hand is-table">{playFromTable ? ownTable : <p>You're out of cards.</p>}</div>}
        {setupStage && !you.ready && (
          <div className="rt-setup-actions">
            <button type="button" className="rt-outline" disabled={pending || !canSwap} onClick={props.onSwap}>
              {canSwap ? `Swap ${plural(swapCount, "card")}` : "Swap cards"}
            </button>
            <button type="button" className="rt-main" disabled={pending} onClick={props.onReady}>{pending ? "Saving…" : "Ready"}</button>
          </div>
        )}
      </section>

      {flipNotice && (
        <div key={flipNotice.seq} className="rt-flip" role="status">
          <RoundCard card={flipNotice.card} hidden />
          <span>Revealed {cardRank(flipNotice.card.value)}{suitSymbol(flipNotice.card.suit)}</span>
        </div>
      )}
      <div className="table-fx" ref={fxRef} aria-hidden="true" />

      {sheet === "pile" && (
        <Sheet title={`${plural(state.discardCount, "card")} in the pile`} onClose={closeSheet}>
          <p className="rt-quiet">Newest first</p>
          <div className="rt-sheet-cards">{[...state.discardPile].reverse().map((card, index) => <RoundCard key={index} card={card} />)}</div>
        </Sheet>
      )}
      {sheet === "log" && <Sheet title="Game log" onClose={closeSheet}><LogList events={state.events} /></Sheet>}
      {openSeat && (
        <Sheet title={openSeat.username} onClose={closeSheet}>
          <p className="rt-quiet">
            {isOut(openSeat) ? "Out of cards" : `${openSeat.handCount} in hand, ${openSeat.faceUp.length} face up, ${openSeat.faceDownCount} face down`}. Elo {Math.round(openSeat.eloScore)}.
          </p>
          <div className="rt-sheet-cards">
            {openSeat.faceUp.map((card, index) => <RoundCard key={index} card={card} />)}
            {Array.from({ length: Math.max(0, openSeat.faceDownCount - openSeat.faceUp.length) }, (_, index) => <CardBack key={index} />)}
          </div>
        </Sheet>
      )}
    </main>
    </DesignContext.Provider>
  );
}

/** The owner chooses who starts; everyone else sees the name. */
function Starter({ state, disabled, onStarter }: { state: GameStateView; disabled: boolean; onStarter: (playerId: string) => void }) {
  const starter = state.players.find((player) => player.playerId === state.currentPlayerId);
  if (!starter) return null;
  if (!state.isOwner) return <p className="rt-starter">{starter.isYou ? "You start" : `${starter.username} starts`}</p>;
  return (
    <label className="rt-starter">
      <span>Starts</span>
      <span className="rt-starter-pick">
        <select value={starter.playerId} disabled={disabled} onChange={(event) => onStarter(event.target.value)}>
          {state.players.map((player) => <option key={player.playerId} value={player.playerId}>{player.username}</option>)}
        </select>
        <span aria-hidden="true">
          <SeatName name={starter.username} />
          <svg viewBox="0 0 14 14" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2"><path d="m3 5 4 4 4-4" /></svg>
        </span>
      </span>
    </label>
  );
}
