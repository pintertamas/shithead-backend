# Table designs

The game table comes in several designs. Each player picks their own under "Your table", in the game header or on the
profile. The choice is kept on the device (`lib/tableLook.ts`). The rest of the app keeps its current look.

| Design | Colours | Code |
| --- | --- | --- |
| Round table (default) | Oxblood, Night green | `components/round/`, `styles/round-table.css`, `styles/round-results.css` |
| Classic | One | The original table: `GameTable.tsx`, `ResultsPanel.tsx`, `styles/game.css` |

All game rules, requests and timers live in `GameTable.tsx` and `useResults`. A design only draws. Chat stays mounted when
the design changes, so a call or a half-written message survives.

## Round table

**Colours** are `--rt-*` variables on `<html data-table="round" data-table-color="…">`.

| Role | Oxblood | Night green |
| --- | --- | --- |
| Page | `#5B1620` | `#0D2219` |
| Felt | `#1D6547` | `#1F6B4B` |
| Rim | `#360B12` | `#07150F` |
| Panel (sheets, side column) | `#712733` | `#17362A` |
| Text | `#FFF3E6` | `#F4F2E6` |
| Quiet text | `#E6C4BA` | `#A9BFB2` |
| Action, and text on it | `#F2C14E`, `#241503` | `#EDBB4C`, `#1A1608` |
| Card back | `#7A1E2B` | `#B3202B` |

- The action colour means "you can press this", "selected" or "next". It is not decoration.
- Cards are white with `#1B1B1B` and `#CB2218` suits in both colours.

**Type** is Sansita: 900 for headings, 700 for names and buttons, 400 for the rest. No capitals-only labels.

**Shape**: buttons 24px radius (18px in rows of two), sheets and the side column 24px, cards 11% of their width.

**Controls** are at least 44px high.

- One filled button at a time: Play, or Pick up when nothing can be played.
- Play sits in the centre, directly above your cards. Pick up stays apart on the right, outlined unless it's the only move.
- Cards on the table, yours and everyone else's, share one face: a large number and one suit. Cards in your hand and on the pile keep the suit under the number, because they overlap.
- Selected cards turn gold. A fanned hand also raises them; in rows they stay in place.
- Tap the pile to see its cards. Tap a player to see theirs.

**Layout**

- Opponents sit around the table in turn order, starting on your right. An arrow shows who plays after you.
- The player whose turn it is gets a gold seat. On your own turn, a gold line runs around your cards.
- Card sizes come from the table's height, so the table keeps its size while hands grow.
- Up to 700px wide: log and chat open from the header. From 1000px: they are a column on the right.

**Shithead screen**: the king, the loser's name, what it cost them, everyone's points, then Play again with its countdown.
The king frowns when it's you.

## Adding a colour or a design

- A colour: add a `data-table-color` block in `round-table.css` and an entry in `COLORS` in `TableSwitcher.tsx`.
- A design: its own folder and lazy chunk, loaded before the switch. If it can't load, the player sees Classic.
