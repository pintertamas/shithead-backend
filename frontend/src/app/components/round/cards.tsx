import { createContext, useContext, type CSSProperties } from "react";
import type { Card } from "../../api/game";
import type { TableDesign } from "../../lib/tableLook";
import { CardFaceContent, cardRank, isRedSuit } from "../CardFace";

export function cardName(card: Card): string {
  return `${cardRank(card.value)} of ${card.suit.toLowerCase()}`;
}

export const DesignContext = createContext<TableDesign>("round");

export const RULES: Record<string, { name: string; icon: string }> = {
  JOKER: { name: "Joker", icon: "M3 18h18M4 15 3 6l5 4 4-6 4 6 5-4-1 9z" },
  SMALLER: { name: "Smaller", icon: "M12 3v15M5 12l7 7 7-7" },
  TRANSPARENT: { name: "Transparent", icon: "M2 12s4-6.500 10-6.500S22 12 22 12s-4 6.500-10 6.500S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z" },
  REVERSE: { name: "Reverse", icon: "M4 10a8 8 0 0 1 14-3l2 2M20 4v5h-5M20 14a8 8 0 0 1-14 3l-2-2M4 20v-5h5" },
  BURNER: { name: "Burner", icon: "M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-4 2.500-7 2 1 2.500 2.500 2.500 4 1.500-2 2-5 1-9z" }
};

/** What a special card does, drawn on the card. The round table keeps plain cards. */
function RuleMark({ rule }: { rule: string }) {
  return (
    <span className="rt-rule" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.600" strokeLinecap="round" strokeLinejoin="round"><path d={RULES[rule].icon} /></svg>
      <span>{RULES[rule].name}</span>
    </span>
  );
}

type CardProps = {
  card: Card;
  className?: string;
  style?: CSSProperties;
  selected?: boolean;
  /** Makes the card a button. */
  onToggle?: () => void;
  /** Identity for the swap flights (lib/swapFlight.ts); only the viewer's own cards. */
  own?: boolean;
  hidden?: boolean;
};

export function RoundCard({ card, className = "", style, selected = false, onToggle, own = false, hidden = false }: CardProps) {
  const design = useContext(DesignContext);
  const rule = design !== "round" && card.rule && RULES[card.rule] ? card.rule : null;
  const content = <><CardFaceContent card={card} />{rule && <RuleMark rule={rule} />}</>;
  const classes = `rt-card${rule ? ` has-rule is-${rule.toLowerCase()}` : ""}${isRedSuit(card.suit) ? " is-red" : ""}${className ? ` ${className}` : ""}${selected ? " is-selected" : ""}`;
  const id = `${card.suit}|${card.value}|${card.rule}`;
  const swapId = own ? id : undefined;
  if (onToggle) {
    return (
      <button type="button" className={classes} style={style} onClick={onToggle} aria-pressed={selected}
        aria-label={cardName(card)} data-swap-card={swapId} data-card={id}>
        {content}
      </button>
    );
  }
  return (
    <span className={classes} style={style} role={hidden ? undefined : "img"} aria-hidden={hidden || undefined}
      aria-label={hidden ? undefined : cardName(card)} data-swap-card={swapId} data-card={id}>
      {content}
    </span>
  );
}

export function CardBack({ className = "", ...rest }: { className?: string; "data-fx"?: string }) {
  return <span className={`rt-back${className ? ` ${className}` : ""}`} aria-hidden="true" {...rest} />;
}

/** A number at the end ("Beginner Bot 2") is kept apart, so it still shows when the name has to be shortened. */
export function SeatName({ name }: { name: string }) {
  const [, start, number] = /^(.*\S)(\s+\d+)$/.exec(name) ?? ["", name, ""];
  return <span className="rt-seat-name"><span>{start}</span>{number && <span>{number}</span>}</span>;
}
