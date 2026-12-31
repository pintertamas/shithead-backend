# Designs

The game comes in several designs. Each player picks their own under "Your table", in the game header or on the
profile. It changes the table and the menus. A pick is kept on the device (`lib/tableLook.ts`).

| Design | Colours | Code |
| --- | --- | --- |
| Round | Oxblood, Night green | `components/round/`, `styles/round-table.css`, `styles/round-results.css` |
| Old-school | Wood, felt, brass | Round's components, plus `styles/table-oldschool.css` |
| Modern | Dark stage, orange | Round's components, plus `styles/table-modern.css` |
| Chunky | White, loud colours | Round's components, plus `styles/table-chunky.css` |
| Modern, 3D | Midnight felt, walnut, gold | Modern's layout, plus `styles/table-arena.css` and the scene in `components/arena/` |
| Classic (starting default) | One | The original table and menus: `GameTable.tsx`, `ResultsPanel.tsx`, `styles/game.css` |

**Admin settings** (Admin page, "Tables"): who gets the extra tables, and the default for those who haven't picked one.
Off is nobody, Test (the starting mode) is the testers, Prod is everyone. An admin ticks "Tester" next to a player. Whoever
doesn't get them sees Classic and no choice. A player's own pick stays on their device and counts again once they get the
tables back. The sign-in page shows the mix of all designs only in Prod and the original page until then
(`lib/signInDesign.ts`, `styles/login-tables.css` and `styles/login.css`): the player isn't known there yet, so testers see
the original too. What a player gets comes with `GET /profile`: a player sees a change after reopening the app, or within about
five minutes of coming back to it.

All game rules, requests and timers live in `GameTable.tsx` and `useResults`. A design only draws. Chat stays mounted when
the design changes, so a call or a half-written message survives.

**Two marks on `<html>`** (`components/LookTheme.tsx`, `GameTable.tsx`): `data-look` is the design everywhere, `data-table`
is only there during a game. Classic and the sign-in screens have no `data-look`.

- `styles/looks.css` holds every design's colours (`--rt-*` for the table, `--lk-*` for the menus), its font, and the menu styles.
- `styles/table-*.css` holds what a table adds to Round. Every rule starts with its own `data-table`.

## Round

**Colours** are `--rt-*` variables on `<html data-look="round" data-look-color="…">`.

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

## What the other tables change

The controls, the turn marker and the rules above are the same in all of them. A player's picture hides when a table is
crowded, so the cards stay readable.

| | Old-school | Modern | Chunky |
| --- | --- | --- | --- |
| Font | Grenze | Sofia Sans Extra Condensed italic; Condensed for text | Nunito |
| Action, and text on it | Brass `#F3C765`; Play is a green brass-edged button | `#FFB224`, `#1A0E00` | `#58CC02`, `#102A00` |
| Turn marker | Brass | Orange | Yellow `#FFC800` |
| Seats | Around the felt, as in Round | In columns left and right; the king has the top | In a row along the top, next player on the right |
| Picture | Medal with initials | Round king portrait | King in a coloured tile |
| Special cards | Green paper, rule in words | Rainbow foil, rule in words | Coloured circle with the rule's mark |
| Whose turn | Beside your hand | Beside your hand | The king says it |

Artwork is in `assets/tables/`. The wooden frame and the brass buttons are stretched from their corners (`border-image`).

## The 3D table

Drawn with Three.js behind the page, and downloaded only by people who pick it (about 160 kB). It is the second
option of Modern, as Night green is of Round; the code calls it `arena`.

- The page still lays out every seat, card and button. `scene.ts` reads where they are and puts a model in the same place, so
  what you see is what you tap. The hand and the buttons stay flat.
- `table-arena.css` hides the flat cards only while the scene runs (`data-scene` on the board). Without WebGL the flat table shows.
- Everything is modelled in code (`models.ts`): the king, the players, the cards, the table. There are no model files.
- Card throws come from `lib/tableAnimations.ts`, as on the other tables. The scene draws them itself (`setCardStage`).
- It draws frames only while something moves and a few seconds after. A slow phone gets a lower resolution, then fixed shadows.
- With reduced motion nothing flies or breathes.
- Font: Alegreya Sans. Action: `#F4B43C` with `#1F1002` on it.

## Sign-in screens

A slice of every design side by side, each with a card from it, behind a plain Oxblood panel (`Login.tsx`, `login-tables.css`).
They look the same whatever design is chosen.

## Adding a colour or a design

- A colour for Round: a `data-look-color` block in `looks.css` and an entry in `COLORS` in `TableSwitcher.tsx`.
- A design: colours in `looks.css`, its own `table-*.css` in `SKINS` and font in `FONTS` (`tableLook.ts`), and a tile in `TableSwitcher.tsx`. It loads before the switch. If it can't load, the player sees Classic.
