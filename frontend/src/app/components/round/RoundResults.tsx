import { useMemo, type CSSProperties } from "react";
import king from "../../assets/king.webp";
import kingSad from "../../assets/king-sad.webp";
import { useSessionLeaderboardQuery } from "../../data/queries";
import type { TableDesign } from "../../lib/tableLook";
import Icon from "../Icon";
import { formatClock, REMATCH_WINDOW_MS, useResults, type ResultsProps } from "../ResultsPanel";
import SessionStandings, { rankSessionRows, sessionPoints } from "../SessionStandings";
import { SeatName } from "./cards";
import { faceOf, initials } from "./seats";
import "../../styles/round-results.css";

type Props = ResultsProps & { design: TableDesign; seatOrder: string[]; shitheadId: string; cardsLeft: number };

const CONFETTI = Array.from({ length: 22 }, (_, index) => ({
  "--left": `${(index * 41 + 7) % 100}%`,
  "--top": `${(index * 23 + 5) % 52}%`,
  "--turn": `${(index * 67) % 180}deg`,
  "--size": `${6 + (index % 3) * 2}px`,
  "--delay": `${(index % 8) * 0.07}s`
}) as CSSProperties);

const signed = (points: number) => (points > 0 ? `+${points}` : `${points}`);

/** The shithead screen: the loser is crowned, everyone sees their points, and the rematch clock runs in the button. */
export default function RoundResults(props: Props) {
  const { design, seatOrder, sessionId, token, shitheadName, youAreShithead, shitheadId, cardsLeft, rematchSessionId, rematchStarted } = props;
  const { open, toggle, view, setView, busy, error, notice, remaining, windowOpen, joinable, playLabel, playAgain, goHome, panelRef, pillRef } = useResults(props);
  const standings = useSessionLeaderboardQuery(token ?? "", sessionId);
  const rows = useMemo(() => rankSessionRows(standings.data ?? []), [standings.data]);
  const loser = rows.find((row) => row.userId === shitheadId);
  const lost = loser ? sessionPoints(loser) : null;
  const winners = rows.filter((row) => row.userId !== shitheadId && sessionPoints(row) !== null);

  if (!open) {
    return (
      <button ref={pillRef} type="button" className="rt-results-pill" aria-label="Show results" aria-expanded="false" onClick={() => toggle(true)}>
        Results{joinable && <span aria-hidden="true">{formatClock(remaining)}</span>}
      </button>
    );
  }

  const facts = [
    cardsLeft > 0 ? `stuck with ${cardsLeft} ${cardsLeft === 1 ? "card" : "cards"}` : null,
    lost !== null && lost < 0 ? `lost ${-lost} ${lost === -1 ? "point" : "points"}` : null
  ].filter(Boolean).join(", ");

  return (
    <section ref={panelRef} className={`rt-results${view === "standings" ? " is-standings" : ""}`} tabIndex={-1} aria-labelledby="rt-results-title"
      onKeyDown={(event) => { if (event.key === "Escape") toggle(false); }}>
      <div className="rt-rays" aria-hidden="true" />
      {!youAreShithead && <div className="rt-confetti" aria-hidden="true">{CONFETTI.map((style, index) => <i key={index} style={style} />)}</div>}
      <button type="button" className="rt-icon rt-results-hide" aria-label="Hide results" onClick={() => toggle(false)}><Icon name="chevron-down" size={24} /></button>

      <div className="rt-results-body">
        <div className="rt-king-frame"><img className="rt-king" src={youAreShithead ? kingSad : king} width="320" height="320"
          alt={youAreShithead ? "The shithead king looking worried" : "The shithead king wearing a crown"} /></div>
        <h1 id="rt-results-title">
          <span className={`rt-loser${shitheadName.length > 9 && !youAreShithead ? " is-long" : ""}`}>{youAreShithead ? "You're" : shitheadName}</span>{" "}
          <span>{youAreShithead ? "the shithead" : "is the shithead"}</span>
        </h1>
        {view === "standings" ? (
          <div className="rt-standings"><SessionStandings token={token} sessionId={sessionId} /></div>
        ) : (
          <>
            {facts && <p className="rt-facts">{facts[0].toUpperCase() + facts.slice(1)}</p>}
            {winners.length > 0 && (
              <ul className="rt-points" aria-label="Points this game" style={{ "--columns": winners.length > 5 ? Math.ceil(winners.length / 2) : winners.length } as CSSProperties}>
                {winners.map((row) => <li key={row.userId}>{design !== "round" && <i className="rt-avatar" data-face={faceOf(seatOrder, row.userId)} aria-hidden="true">{design === "oldschool" && initials(row.username)}</i>}<span><SeatName name={row.username} /></span><strong>{signed(sessionPoints(row) ?? 0)}</strong></li>)}
              </ul>
            )}
          </>
        )}
        {error && <p className="rt-results-message" role="alert">{error}</p>}
        {notice && <p className="rt-results-message" role="alert">{notice}</p>}
        {!windowOpen && <p className="rt-results-message">The rematch window has closed.</p>}
        {joinable && rematchSessionId && !notice && <p className="rt-results-message" role="status">Rematch lobby is open</p>}

        <div className="rt-results-actions">
          {windowOpen && (
            <button type="button" className="rt-main rt-again" aria-disabled={rematchStarted ? "true" : undefined}
              disabled={!rematchStarted && (busy || !token)} onClick={() => void playAgain()}>
              <span className="rt-again-fill" aria-hidden="true" style={{ transform: `scaleX(${remaining / REMATCH_WINDOW_MS})` }} />
              <span>{playLabel}</span>
              {joinable && <span role="timer" aria-live="off" aria-label={`${formatClock(remaining)} left to start a rematch`}>{formatClock(remaining)}</span>}
            </button>
          )}
          <button type="button" className="rt-outline" onClick={() => setView(view === "standings" ? "timer" : "standings")}>
            {view === "standings" ? "Back" : "View leaderboard"}
          </button>
          <button type="button" className="rt-outline" onClick={goHome}>Home</button>
        </div>
      </div>
    </section>
  );
}
