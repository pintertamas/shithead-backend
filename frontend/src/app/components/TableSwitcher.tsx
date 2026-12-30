import { useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { commitLook, loadTable, useTableLook, useTableSettings, type ModernDesign, type TableColor, type TableDesign, type TableLook } from "../lib/tableLook";
import { prefersReducedMotion } from "../lib/tableAnimations";
import Icon from "./Icon";
import "../styles/table-switcher.css";

const COLORS: { id: TableColor; name: string; page: string; felt: string; accent: string }[] = [
  { id: "oxblood", name: "Oxblood", page: "#5B1620", felt: "#1D6547", accent: "#F2C14E" },
  { id: "night", name: "Night green", page: "#0D2219", felt: "#1F6B4B", accent: "#EDBB4C" }
];

function MiniCard({ x, y, w, fill = "#fff" }: { x: number; y: number; w: number; fill?: string }) {
  return <rect x={x} y={y} width={w} height={w * 1.4} rx={w * 0.12} fill={fill} stroke="rgba(10,25,18,.35)" strokeWidth=".6" />;
}

/** Small drawing of the round table in one of its colours. */
function RoundPreview({ color }: { color: TableColor }) {
  const { page, felt, accent } = COLORS.find((item) => item.id === color)!;
  return (
    <svg viewBox="0 0 92 146" aria-hidden="true" focusable="false">
      <rect width="92" height="146" fill={page} />
      <rect x="6" y="14" width="80" height="88" rx="28" fill={felt} stroke="rgba(0,0,0,.45)" strokeWidth="3" />
      {[24, 53].map((x) => [0, 5, 10].map((dx) => <MiniCard key={x + dx} x={x + dx} y={19} w={5} />))}
      {[10, 67].map((x) => [0, 5, 10].map((dx) => <MiniCard key={x + dx} x={x + dx} y={46} w={5} />))}
      <g transform="rotate(-6 46 50)"><MiniCard x={35} y={34} w={21} /></g>
      <MiniCard x={36} y={34} w={21} />
      <rect x="30" y="68" width="32" height="10" rx="5" fill={accent} />
      {[31, 41, 51].map((x) => <MiniCard key={x} x={x} y={83} w={9} />)}
      {[-2, -1, 0, 1, 2].map((i) => (
        <g key={i} transform={`rotate(${i * 6} 46 190)`}><MiniCard x={36 + i * 6} y={112} w={20} /></g>
      ))}
    </svg>
  );
}

function ClassicPreview() {
  return (
    <svg viewBox="0 0 92 146" aria-hidden="true" focusable="false">
      <rect width="92" height="146" fill="#1D4334" />
      <rect x="4" y="14" width="84" height="122" rx="7" fill="#24523F" stroke="rgba(225,213,174,.3)" />
      {[10, 68].map((x) => <g key={x}><rect x={x - 3} y="40" width="20" height="32" rx="3" fill="#1B3A2D" />{[0, 5, 10].map((dx) => <MiniCard key={dx} x={x + dx - 1} y={52} w={6} />)}</g>)}
      <MiniCard x={38} y={26} w={16} fill="#A33A3A" />
      <MiniCard x={38} y={58} w={16} />
      <rect x="8" y="92" width="76" height="28" rx="4" fill="#1B3A2D" stroke="#E5BD70" />
      {[0, 1, 2, 3, 4].map((i) => <MiniCard key={i} x={16 + i * 12} y={98} w={13} />)}
      <rect x="10" y="125" width="72" height="7" rx="3.500" fill="#E5BD70" />
    </svg>
  );
}

const THREE = [-1, 0, 1];

function OldSchoolPreview() {
  return (
    <svg viewBox="0 0 92 146" aria-hidden="true" focusable="false">
      <rect width="92" height="146" fill="#2C130B" />
      {[22, 58, 94, 128].map((y) => <path key={y} d={`M0 ${y}q46-5 92 0`} fill="none" stroke="#4A2415" strokeWidth="2" />)}
      <rect x="7" y="12" width="78" height="88" rx="14" fill="#1E5A36" stroke="#A8602B" strokeWidth="6" />
      <rect x="10.500" y="15.500" width="71" height="81" rx="10" fill="none" stroke="#F3C765" />
      <circle cx="46" cy="55" r="22" fill="none" stroke="#C99A45" />
      {[28, 64].map((x) => <g key={x}><circle cx={x} cy="25" r="5" fill="#7A1E2B" stroke="#F3C765" />{THREE.map((i) => <MiniCard key={i} x={x - 3 + i * 6} y={32} w={5.500} fill="#E4DCCB" />)}</g>)}
      <MiniCard x={36.500} y={42} w={19} fill="#E4DCCB" />
      {THREE.map((i) => <MiniCard key={i} x={41 + i * 11} y={77} w={10} fill="#E4DCCB" />)}
      <rect x="26" y="105" width="40" height="9" rx="2" fill="#1F7A4A" stroke="#F3C765" />
      {THREE.map((i) => <MiniCard key={i} x={35 + i * 21} y={119} w={21} fill="#E4DCCB" />)}
    </svg>
  );
}

function ModernPreview() {
  return (
    <svg viewBox="0 0 92 146" aria-hidden="true" focusable="false">
      <rect width="92" height="146" fill="#07100D" />
      <path d="M20 0h9l14 60H33zM63 0h9L59 60H49z" fill="#1D5C46" opacity=".7" />
      <ellipse cx="46" cy="66" rx="44" ry="31" fill="#0F2A20" stroke="#E9B85A" strokeWidth="2" />
      <path d="M46 14l-3 5-4-3 1 7h12l1-7-4 3z" fill="#F2C14E" />
      <path d="M40 24q6-4 12 0 3 4 2 6 6 2 4 9 5 6-3 6H37q-8 0-3-6-2-7 4-9-1-2 2-6z" fill="#8A4A24" />
      {[12, 80].map((x) => [36, 62].map((y) => <g key={`${x}-${y}`}><circle cx={x} cy={y - 6} r="4.500" fill="#12291F" stroke="#A8BAB0" />{THREE.map((i) => <MiniCard key={i} x={x - 3 + i * 6} y={y} w={5.500} />)}</g>))}
      <MiniCard x={36.500} y={48} w={19} />
      {THREE.map((i) => <MiniCard key={i} x={41 + i * 11} y={81} w={10} />)}
      <path d="M28 102h40l-3 10H25z" fill="#FFB224" />
      {THREE.map((i) => <MiniCard key={i} x={35 + i * 21} y={117} w={21} />)}
    </svg>
  );
}

function ChunkyPreview() {
  return (
    <svg viewBox="0 0 92 146" aria-hidden="true" focusable="false">
      <rect width="92" height="146" fill="#FFF" />
      {["#CE82FF", "#FFC800", "#FF9600"].map((fill, i) => <g key={fill}><rect x={11 + i * 26} y="9" width="18" height="16" rx="5" fill={fill} />{THREE.map((n) => <MiniCard key={n} x={17 + i * 26 + n * 6} y={27} w={5.500} />)}</g>)}
      <circle cx="14" cy="49" r="6" fill="#8A4A24" />
      <rect x="25" y="42" width="58" height="14" rx="5" fill="none" stroke="#D3D3D3" strokeWidth="2" />
      <path d="M32 49h30" stroke="#3C3C3C" strokeWidth="3" strokeLinecap="round" />
      <MiniCard x={12} y={66} w={14} fill="#1CB0F6" />
      <MiniCard x={36.500} y={62} w={19} />
      <path d="M68 82q9-3 9-14m-5 4 5-5 4 6" fill="none" stroke="#0F6D9C" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="25" y="97" width="42" height="13" rx="5" fill="#46A302" />
      <rect x="25" y="97" width="42" height="10" rx="5" fill="#58CC02" />
      {THREE.map((i) => <MiniCard key={i} x={35 + i * 22} y={115} w={21} />)}
    </svg>
  );
}

function ArenaPreview() {
  return (
    <svg viewBox="0 0 92 146" aria-hidden="true" focusable="false">
      <rect width="92" height="146" fill="#0B0B12" />
      <path d="M22 20h48q8 0 10 8l12 68q1 8-7 8H7q-8 0-7-8l12-68q2-8 10-8z" fill="#6B3418" stroke="#E8AE45" />
      <path d="M25 26h42q6 0 7 6l10 58q1 6-5 6H13q-6 0-5-6l10-58q1-6 7-6z" fill="#1C5068" />
      <ellipse cx="46" cy="64" rx="24" ry="17" fill="none" stroke="#E8AE45" />
      {[24, 68].map((x) => <g key={x}><path d={`M${x} 7q4 5 0 9-4-4 0-9z`} fill="#FFB24A" /><path d={`M${x} 16v6`} stroke="#EFE2C4" strokeWidth="3" /></g>)}
      <path d="M46 14l-3 5-4-3 1 7h12l1-7-4 3z" fill="#F2C14E" />
      <path d="M40 24q6-4 12 0 3 4 2 6 6 2 4 9 5 6-3 6H37q-8 0-3-6-2-7 4-9-1-2 2-6z" fill="#8A4A24" />
      {[[20, 36], [72, 36], [15, 62], [77, 62]].map(([x, y]) => THREE.map((i) => <MiniCard key={`${x}-${y}-${i}`} x={x - 3 + i * 6} y={y} w={5.500} />))}
      <path d="M37 52l17-1 2 22-20 1z" fill="#fff" stroke="rgba(0,0,0,.4)" strokeWidth=".6" />
      {THREE.map((i) => <MiniCard key={i} x={41 + i * 11} y={81} w={10} />)}
      <rect x="28" y="107" width="36" height="9" rx="3" fill="#F4B43C" />
      {THREE.map((i) => <MiniCard key={i} x={35 + i * 21} y={119} w={21} />)}
    </svg>
  );
}

const MODERNS: { design: ModernDesign; name: string; page: string; accent: string }[] = [
  { design: "modern", name: "Flat", page: "#12382B", accent: "#FFB224" },
  { design: "arena", name: "3D", page: "#1C5068", accent: "#E8AE45" }
];

const TABLES: { design: TableDesign; name: string }[] = [
  { design: "round", name: "Round" },
  { design: "oldschool", name: "Old-school" },
  { design: "modern", name: "Modern" },
  { design: "chunky", name: "Chunky" },
  { design: "classic", name: "Classic" }
];

function Preview({ design, color }: Pick<TableLook, "design" | "color">) {
  switch (design) {
    case "round": return <RoundPreview color={color} />;
    case "oldschool": return <OldSchoolPreview />;
    case "modern": return <ModernPreview />;
    case "chunky": return <ChunkyPreview />;
    case "arena": return <ArenaPreview />;
    default: return <ClassicPreview />;
  }
}

/** The choice itself: a table, a colour for the round one, and flat or 3D for the modern one. Used by the in-game panel, the profile and the admin page. */
export function TablePicker({ look, onPick }: { look: TableLook; onPick: (look: TableLook) => void }) {
  const isModern = look.design === "modern" || look.design === "arena";
  return (
    <div className="table-picker">
      <fieldset className="table-picker-tables">
        <legend className="table-picker-legend">Table</legend>
        {TABLES.map(({ design: table, name }) => {
          const design = table === "modern" ? look.modern : table;
          return (
            <label key={table} className="table-tile">
              <input type="radio" name="table-design" checked={look.design === design} onChange={() => onPick({ ...look, design })} />
              <span className="table-tile-picture"><Preview design={design} color={look.color} /></span>
              <span className="table-tile-name">{name}</span>
            </label>
          );
        })}
      </fieldset>
      {look.design === "round" && (
        <fieldset className="table-picker-colors">
          <legend className="table-picker-legend">Colour</legend>
          {COLORS.map((color) => (
            <label key={color.id} className="table-color">
              <input type="radio" name="table-color" checked={look.color === color.id} onChange={() => onPick({ ...look, color: color.id })} />
              <span className="table-color-dot" style={{ background: `linear-gradient(135deg, ${color.page} 50%, ${color.accent} 50%)` }} aria-hidden="true" />
              <span>{color.name}</span>
            </label>
          ))}
        </fieldset>
      )}
      {isModern && (
        <fieldset className="table-picker-colors">
          <legend className="table-picker-legend">Flat or 3D</legend>
          {MODERNS.map(({ design, name, page, accent }) => (
            <label key={design} className="table-color">
              <input type="radio" name="table-modern" checked={look.design === design} onChange={() => onPick({ ...look, design, modern: design })} />
              <span className="table-color-dot" style={{ background: `linear-gradient(135deg, ${page} 50%, ${accent} 50%)` }} aria-hidden="true" />
              <span>{name}</span>
            </label>
          ))}
        </fieldset>
      )}
    </div>
  );
}

export const TABLE_CHOICE_NOTE = "Changes the table and the menus on this device. Only you see it.";

type TransitionDocument = Document & { startViewTransition?: (update: () => void) => { finished: Promise<unknown> } };

/** Loads what the look needs, then switches. The new design opens as a circle from `origin` where the browser can do it. */
export async function changeLook(next: TableLook, origin?: Element | null): Promise<void> {
  await loadTable(next.design);
  const root = document.documentElement;
  const start = (document as TransitionDocument).startViewTransition;
  if (!origin || !start || prefersReducedMotion()) {
    commitLook(next);
    return;
  }
  const box = origin.getBoundingClientRect();
  root.style.setProperty("--switch-x", `${box.left + box.width / 2}px`);
  root.style.setProperty("--switch-y", `${box.top + box.height / 2}px`);
  root.classList.add("table-switching");
  try {
    await start.call(document, () => flushSync(() => commitLook(next))).finished;
  } finally {
    root.classList.remove("table-switching");
  }
}

let switching = false;

/** Header button on the game table, unless an admin turned the extra tables off. Opens the "Your table" panel; the game stays visible behind it. */
export default function TableSwitcher() {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState(false);
  const look = useTableLook();
  const { extraTables } = useTableSettings();

  const pick = (next: TableLook) => {
    setError(false);
    switching = true;
    changeLook(next, buttonRef.current).catch(() => setError(true)).finally(() => { switching = false; });
  };

  // Each design has its own header, so switching mounts a new button and panel. Keep the panel open across that.
  useLayoutEffect(() => {
    if (switching && !panelRef.current?.open) panelRef.current?.showModal();
  }, []);

  if (!extraTables) return null;

  return (
    <>
      <button ref={buttonRef} type="button" className="table-switch-button" aria-label="Table design" aria-haspopup="dialog"
        onClick={() => { setError(false); panelRef.current?.showModal(); }}>
        <Icon name="settings" size={22} />
      </button>
      <dialog ref={panelRef} className="table-switch-panel" aria-label="Your table"
        onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
        <div className="table-switch-body">
          <div className="table-switch-head">
            <h2>Your table</h2>
            <button type="button" className="table-switch-done" onClick={() => panelRef.current?.close()}>Done</button>
          </div>
          <TablePicker look={look} onPick={pick} />
          <p className="table-switch-note" role={error ? "alert" : undefined}>
            {error ? "That table couldn't load. Check your connection and try again." : TABLE_CHOICE_NOTE}
          </p>
        </div>
      </dialog>
    </>
  );
}
