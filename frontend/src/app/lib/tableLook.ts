import { useEffect, useReducer, useSyncExternalStore } from "react";
import type { RoundModule } from "../components/round/roundDesign";
import { loadRoute } from "./chunkReload";

/** Which design this device shows, on the table and on the menus. A player's pick is never sent to the server. */
export type TableDesign = "round" | "oldschool" | "modern" | "chunky" | "arena" | "classic";
export type TableColor = "oxblood" | "night";
/** Modern comes flat or in 3D. The 3D one is a design of its own in the code. */
export type ModernDesign = "modern" | "arena";
/** `color` and `modern` keep the last choice for Round and Modern while another table is in use. */
export type TableLook = { design: TableDesign; color: TableColor; modern: ModernDesign };
/** What the server gives this player, by the admin's settings. Without the extra tables they see Classic; `defaultLook` is for players who never picked. */
export type TableSettings = { extraTables: boolean; defaultLook: TableLook };

const DESIGNS: TableDesign[] = ["round", "oldschool", "modern", "chunky", "arena", "classic"];
const STORAGE_KEY = "shithead_table_look";
const SETTINGS_KEY = "shithead_table_settings";
const DEFAULT_LOOK: TableLook = { design: "classic", color: "oxblood", modern: "modern" };

function toLook(saved?: Partial<TableLook> | null): TableLook {
  return {
    design: DESIGNS.find((design) => design === saved?.design) ?? DEFAULT_LOOK.design,
    color: saved?.color === "night" ? "night" : DEFAULT_LOOK.color,
    modern: saved?.design === "arena" || saved?.modern === "arena" ? "arena" : DEFAULT_LOOK.modern
  };
}

function toSettings(saved?: Partial<TableSettings> | null): TableSettings {
  return { extraTables: saved?.extraTables === true, defaultLook: toLook(saved?.defaultLook) };
}

function readSaved<T>(key: string): T | null {
  try { return JSON.parse(localStorage.getItem(key) ?? "null") as T | null; } catch { return null; }
}

function save(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable: kept until reload */ }
}

// The player's own pick, or null while they follow the default. Turning the extra tables off never touches it.
const savedPick = readSaved<Partial<TableLook>>(STORAGE_KEY);
let picked = savedPick && toLook(savedPick);
// As last seen, so the next visit starts with the right table before the server has answered.
let settings = toSettings(readSaved<Partial<TableSettings>>(SETTINGS_KEY));

function lookToUse(): TableLook {
  const look = picked ?? settings.defaultLook;
  return settings.extraTables ? look : { ...look, design: "classic" };
}

// `chosen` is the table to use. `shown` is what is drawn: Classic while the files of the chosen design can't be loaded.
let chosen = lookToUse();
let shown = chosen;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

export function commitLook(next: TableLook) {
  picked = next;
  save(STORAGE_KEY, next);
  chosen = shown = lookToUse();
  notify();
}

/** What this player gets, as it comes with the profile. */
export function applyTableSettings(next: TableSettings) {
  const latest = toSettings(next);
  if (JSON.stringify(latest) === JSON.stringify(settings)) return;
  settings = latest;
  save(SETTINGS_KEY, latest);
  chosen = lookToUse();
  notify();
  const look = chosen;
  if (look.design === shown.design) {
    shown = look;
    notify();
    return;
  }
  loadTheme(look.design).then(() => {
    if (chosen !== look) return;
    shown = look;
    notify();
  }, () => fallBack(look.design));
}

function fallBack(design: TableDesign) {
  if (chosen.design !== design) return;
  shown = { ...chosen, design: "classic" };
  notify();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useTableLook(): TableLook {
  return useSyncExternalStore(subscribe, () => chosen, () => chosen);
}

export function useTableSettings(): TableSettings {
  return useSyncExternalStore(subscribe, () => settings, () => settings);
}

export function useShownLook(): TableLook {
  return useSyncExternalStore(subscribe, () => shown, () => shown);
}

const FONTS: Partial<Record<TableDesign, string>> = {
  round: "Sansita:wght@400;700;900",
  oldschool: "Grenze:wght@500;600;700;800",
  modern: "Sofia+Sans+Extra+Condensed:ital,wght@0,600;0,800;1,800;1,900&family=Sofia+Sans+Condensed:wght@500;700",
  chunky: "Nunito:wght@600;700;800;900",
  arena: "Alegreya+Sans:wght@500;700;800;900"
};

// The sign-in screens mix all the designs, and Google's button asks for Roboto.
const SIGN_IN_FONTS = "Sansita:wght@700;900&family=Grenze:wght@800&family=Sofia+Sans+Extra+Condensed:ital,wght@1,900&family=Nunito:wght@900&family=Roboto:wght@500";

export const loadSignInFonts = () => addFont(SIGN_IN_FONTS);

function addFont(font: string) {
  const href = `https://fonts.googleapis.com/css2?family=${font}&display=swap`;
  if (document.querySelector(`link[href="${href}"]`)) return;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = href;
  document.head.append(link);
}

// Every design is split off, so people who play on Classic never download one. The tables share one set of components
// (components/round); each design adds its own stylesheet.
const SKINS: Partial<Record<TableDesign, () => Promise<unknown>>> = {
  oldschool: () => import("../styles/table-oldschool.css"),
  modern: () => import("../styles/table-modern.css"),
  chunky: () => import("../styles/table-chunky.css"),
  // Modern's places for the seats, and the 3D scene.
  arena: () => Promise.all([import("../styles/table-modern.css"), import("../styles/table-arena.css"), import("../components/arena/scene")])
};
let tableModule: RoundModule | null = null;
const loadedTables = new Set<TableDesign>();

/** The colours, the font and the menu styles of a design. */
async function loadTheme(design: TableDesign): Promise<void> {
  if (design === "classic") return;
  if (FONTS[design]) addFont(FONTS[design]);
  await loadRoute(() => import("../styles/looks.css"));
}

export async function loadTable(design: TableDesign): Promise<void> {
  if (design === "classic" || loadedTables.has(design)) return;
  const [module] = await Promise.all([
    loadRoute(() => import("../components/round/roundDesign")), loadTheme(design), loadRoute(SKINS[design] ?? (async () => null))
  ]);
  tableModule = module;
  loadedTables.add(design);
}

/** Before the first render: waits a moment for the menu styles, so the menus don't flash in the Classic look. */
export async function prepareLook(): Promise<void> {
  const { design } = shown;
  const theme = loadTheme(design).catch(() => fallBack(design));
  if (/\/(login|auth\/callback)$/.test(window.location.pathname)) return;
  await Promise.race([theme, new Promise((resolve) => window.setTimeout(resolve, 2000))]);
}

/** The table's components, once everything the design needs is loaded. Classic has none. */
export function useTableModule(design: TableDesign): RoundModule | null {
  const [, refresh] = useReducer((count: number) => count + 1, 0);
  // Read while rendering: a switch loads the design first, so the new table is drawn in the same render.
  const ready = design === "classic" || loadedTables.has(design);
  useEffect(() => {
    if (ready) return undefined;
    let live = true;
    loadTable(design).then(() => { if (live) refresh(); }, () => fallBack(design));
    return () => { live = false; };
  }, [design, ready]);
  return design !== "classic" && ready ? tableModule : null;
}
