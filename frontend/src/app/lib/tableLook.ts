import { useEffect, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import type { RoundModule } from "../components/round/roundDesign";
import { loadRoute } from "./chunkReload";
import { prefersReducedMotion } from "./tableAnimations";

/** Which table design this device shows. Only the viewer sees it; it is never sent to the server. */
export type TableDesign = "round" | "classic";
export type TableColor = "oxblood" | "night";
export type TableLook = { design: TableDesign; color: TableColor };

const STORAGE_KEY = "shithead_table_look";
const DEFAULT_LOOK: TableLook = { design: "round", color: "oxblood" };

function readLook(): TableLook {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as Partial<TableLook> | null;
    return {
      design: saved?.design === "classic" ? "classic" : DEFAULT_LOOK.design,
      color: saved?.color === "night" ? "night" : DEFAULT_LOOK.color
    };
  } catch {
    return DEFAULT_LOOK;
  }
}

let current = readLook();
const listeners = new Set<() => void>();

function commit(next: TableLook) {
  current = next;
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* storage unavailable: kept until reload */ }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useTableLook(): TableLook {
  return useSyncExternalStore(subscribe, () => current, () => current);
}

// The round table is its own chunk, so people who play on Classic never download it.
let roundModule: RoundModule | null = null;

async function loadRound(): Promise<RoundModule> {
  roundModule ??= await loadRoute(() => import("../components/round/roundDesign"));
  return roundModule;
}

/** The round table's components once loaded. `failed` means the caller should show Classic instead. */
export function useRoundModule(wanted: boolean): { module: RoundModule | null; failed: boolean } {
  const [module, setModule] = useState(roundModule);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!wanted || module) return undefined;
    let live = true;
    loadRound().then((loaded) => { if (live) setModule(loaded); }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [wanted, module]);
  // roundModule is read as well: a switch loads it first, so the new table is drawn in the same render.
  return { module: module ?? roundModule, failed };
}

type TransitionDocument = Document & { startViewTransition?: (update: () => void) => { finished: Promise<unknown> } };

/** Loads what the look needs, then switches. The new table opens as a circle from `origin` where the browser can do it. */
export async function changeLook(next: TableLook, origin?: Element | null): Promise<void> {
  if (next.design === "round") await loadRound();
  const root = document.documentElement;
  const start = (document as TransitionDocument).startViewTransition;
  if (!origin || !start || prefersReducedMotion()) {
    commit(next);
    return;
  }
  const box = origin.getBoundingClientRect();
  root.style.setProperty("--switch-x", `${box.left + box.width / 2}px`);
  root.style.setProperty("--switch-y", `${box.top + box.height / 2}px`);
  root.classList.add("table-switching");
  try {
    await start.call(document, () => flushSync(() => commit(next))).finished;
  } finally {
    root.classList.remove("table-switching");
  }
}
