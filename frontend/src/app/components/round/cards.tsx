import type { CSSProperties } from "react";
import type { Card } from "../../api/game";
import { CardFaceContent, cardRank, isRedSuit } from "../CardFace";

export function cardName(card: Card): string {
  return `${cardRank(card.value)} of ${card.suit.toLowerCase()}`;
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
  const classes = `rt-card${isRedSuit(card.suit) ? " is-red" : ""}${className ? ` ${className}` : ""}${selected ? " is-selected" : ""}`;
  const swapId = own ? `${card.suit}|${card.value}|${card.rule}` : undefined;
  if (onToggle) {
    return (
      <button type="button" className={classes} style={style} onClick={onToggle} aria-pressed={selected}
        aria-label={cardName(card)} data-swap-card={swapId}>
        <CardFaceContent card={card} />
      </button>
    );
  }
  return (
    <span className={classes} style={style} role={hidden ? undefined : "img"} aria-hidden={hidden || undefined}
      aria-label={hidden ? undefined : cardName(card)} data-swap-card={swapId}>
      <CardFaceContent card={card} />
    </span>
  );
}

export function CardBack({ className = "", ...rest }: { className?: string; "data-fx"?: string }) {
  return <span className={`rt-back${className ? ` ${className}` : ""}`} aria-hidden="true" {...rest} />;
}
