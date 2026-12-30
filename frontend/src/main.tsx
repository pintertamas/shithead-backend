import React from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import AppRoutes from "./app/routes";
import { loadAuth } from "./app/auth/authStore";
import { fetchScreen } from "./app/routeModules";
import { installAppHeight } from "./app/lib/appHeight";
import { prepareLook } from "./app/lib/tableLook";
import "./app/styles/theme.css";
import "./app/styles/layout.css";
import "./app/styles/table.css";
import "./app/styles/table-fit.css";
import "./app/styles/table-desktop-fix.css";
import "./app/styles/many-players.css";
import "./app/styles/safe-area.css";

const basename = import.meta.env.BASE_URL === "/" ? undefined : import.meta.env.BASE_URL;

installAppHeight();

// The sign-in screens are split off too. Load the one that is needed first, so they open without a placeholder.
const signIn = window.location.pathname.endsWith("/auth/callback") ? "callback" : loadAuth() ? null : "login";
const signInReady = signIn ? fetchScreen(signIn).catch(() => undefined) : undefined;

void Promise.all([prepareLook(), signInReady]).then(() => {
  createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      <BrowserRouter basename={basename}>
        <AppRoutes />
      </BrowserRouter>
    </React.StrictMode>
  );
});
