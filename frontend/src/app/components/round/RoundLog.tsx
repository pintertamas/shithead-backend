import type { GameEvent } from "../../api/game";
import { describeEvent } from "../../lib/gameFeed";

/** Newest first. Shown beside the table on wide screens and in a sheet on phones. */
export function LogList({ events }: { events?: GameEvent[] }) {
  if (!events || events.length === 0) return <p className="rt-quiet">Moves and events will show up here.</p>;
  return (
    <ol className="rt-log-list" tabIndex={0} aria-label="Moves, newest first">
      {[...events].reverse().map((event) => <li key={event.seq}>{describeEvent(event)}</li>)}
    </ol>
  );
}

export default function RoundLog({ events }: { events?: GameEvent[] }) {
  return (
    <section className="rt-log" aria-label="Game log">
      <h2>Game log</h2>
      <LogList events={events} />
    </section>
  );
}
