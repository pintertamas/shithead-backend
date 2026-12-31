import { useEffect, useLayoutEffect } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "../auth/useAuth";
import { useServerTableSettings } from "../data/queries";
import { signInHasTables } from "../lib/signInDesign";
import { applyTableSettings, useShownLook, type TableDesign } from "../lib/tableLook";

// Also colours the phone's status bar where it isn't see-through (Android).
const PAGE: Record<TableDesign, string> = { round: "#5b1620", oldschool: "#2c130b", modern: "#07100d", chunky: "#ffffff", arena: "#07070c", classic: "#20382d" };

/** Puts the chosen design on <html>, where styles/looks.css reads it. The sign-in screens have a look of their own. */
export default function LookTheme() {
  const { design, color } = useShownLook();
  const { token } = useAuth();
  const tables = useServerTableSettings(token);
  const { pathname } = useLocation();
  const signIn = pathname === "/login" || pathname === "/auth/callback";

  useEffect(() => { if (tables) applyTableSettings(tables); }, [tables]);

  useLayoutEffect(() => {
    const root = document.documentElement;
    const themed = !signIn && design !== "classic";
    if (themed) root.dataset.look = design;
    else delete root.dataset.look;
    if (themed && design === "round") root.dataset.lookColor = color;
    else delete root.dataset.lookColor;
    const bar = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (bar) bar.content = signIn ? (signInHasTables() ? "#1d0b06" : PAGE.classic) : design === "round" && color === "night" ? "#0d2219" : PAGE[design];
  }, [design, color, signIn]);

  return null;
}
