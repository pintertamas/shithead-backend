import type { PlayerState } from "../../api/game";

/** Where a seat sits on the table, in percent: `x` is the seat's centre, `y` its top edge. */
export type SeatPlace = { x: number; y: number; zone: "top" | "side" };

const TOP_X: Record<number, number[]> = { 1: [50], 2: [68, 32], 3: [78, 50, 22] };

/** Seats per side for a number of opponents (1 to 9). The rest sit along the top. */
export function sideSeats(count: number): number {
  if (count <= 2) return 0;
  if (count <= 5) return 1;
  return count <= 7 ? 2 : 3;
}

/** Places in play order: the player after you sits lowest on the right, then round over the top to the left. */
export function seatPlaces(count: number): SeatPlace[] {
  const sides = sideSeats(count);
  const top = Math.max(0, count - sides * 2);
  const rows = sides === 0 ? [] : sides === 1 ? [32] : sides === 2 ? [25, 48] : [21.5, 43, 64.5];
  const right: SeatPlace[] = rows.map((y) => ({ x: 100, y, zone: "side" as const })).reverse();
  const left: SeatPlace[] = rows.map((y) => ({ x: 0, y, zone: "side" as const }));
  const middle: SeatPlace[] = (TOP_X[top] ?? []).map((x) => ({ x, y: 0, zone: "top" as const }));
  return [...right, ...middle, ...left];
}

/** Opponents in the fixed seat order, starting with the player after you, so nobody moves when the direction turns. */
export function opponentsAround(players: PlayerState[], seatOrder: string[]): PlayerState[] {
  const byId = new Map(players.map((player) => [player.playerId, player] as const));
  const seated = seatOrder.flatMap((id) => byId.get(id) ?? []);
  const own = seated.findIndex((player) => player.isYou);
  return [...seated.slice(own + 1), ...seated.slice(0, Math.max(0, own))];
}

export function isOut(player: PlayerState): boolean {
  return player.handCount === 0 && player.faceDownCount === 0 && player.faceUp.length === 0;
}

export type HandLayout = { mode: "fan" | "rows"; rows: number; perRow: number };

/** Few cards are held as a fan. More are laid in overlapping rows, so every rank stays readable and tappable. */
export function handLayout(count: number, phone: boolean): HandLayout {
  if (count <= (phone ? 7 : 9)) return { mode: "fan", rows: 1, perRow: Math.max(1, count) };
  const comfortable = phone ? 8 : 14;
  const tightest = phone ? 16 : 26;
  const rows = Math.max(Math.min(3, Math.ceil(count / comfortable)), Math.ceil(count / tightest));
  return { mode: "rows", rows, perRow: Math.ceil(count / rows) };
}
