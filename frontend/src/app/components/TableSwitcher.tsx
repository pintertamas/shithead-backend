import { useLayoutEffect, useRef, useState } from "react";
import { changeLook, useTableLook, type TableColor, type TableLook } from "../lib/tableLook";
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

/** The choice itself: a table, and a colour for the round one. Used by the in-game panel and the profile. */
export function TablePicker({ onPick }: { onPick: (look: TableLook) => void }) {
  const look = useTableLook();
  return (
    <div className="table-picker">
      <fieldset className="table-picker-tables">
        <legend className="table-picker-legend">Table</legend>
        {(["round", "classic"] as const).map((design) => (
          <label key={design} className="table-tile">
            <input type="radio" name="table-design" checked={look.design === design} onChange={() => onPick({ ...look, design })} />
            <span className="table-tile-picture">{design === "round" ? <RoundPreview color={look.color} /> : <ClassicPreview />}</span>
            <span className="table-tile-name">{design === "round" ? "Round table" : "Classic"}</span>
          </label>
        ))}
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
    </div>
  );
}

export const TABLE_CHOICE_NOTE = "Only you see this, everyone keeps their own table.";

let switching = false;

/** Header button on the game table. Opens the "Your table" panel; the game stays visible behind it. */
export default function TableSwitcher() {
  const look = useTableLook();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState(false);

  const pick = (next: TableLook) => {
    setError(false);
    switching = true;
    changeLook(next, buttonRef.current).catch(() => setError(true)).finally(() => { switching = false; });
  };

  // Each design has its own header, so switching mounts a new button and panel. Keep the panel open across that.
  useLayoutEffect(() => {
    if (switching && !panelRef.current?.open) panelRef.current?.showModal();
  }, []);

  return (
    <>
      <button ref={buttonRef} type="button" className="table-switch-button" aria-label="Table design" aria-haspopup="dialog"
        onClick={() => { setError(false); panelRef.current?.showModal(); }}>
        <Icon name="settings" size={22} />
      </button>
      <dialog ref={panelRef} className="table-switch-panel" data-design={look.design} data-color={look.color} aria-label="Your table"
        onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
        <div className="table-switch-body">
          <div className="table-switch-head">
            <h2>Your table</h2>
            <button type="button" className="table-switch-done" onClick={() => panelRef.current?.close()}>Done</button>
          </div>
          <TablePicker onPick={pick} />
          <p className="table-switch-note" role={error ? "alert" : undefined}>
            {error ? "That table couldn't load. Check your connection and try again." : TABLE_CHOICE_NOTE}
          </p>
        </div>
      </dialog>
    </>
  );
}
