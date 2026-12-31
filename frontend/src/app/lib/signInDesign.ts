const STORAGE_KEY = "shithead_sign_in_tables";
/** How long the sign-in page waits for the server before it goes by what this device saw last. */
const WAIT_MS = 1500;

let withTables = false;
let ready: Promise<void> | null = null;

function lastSeen(): boolean {
  try { return localStorage.getItem(STORAGE_KEY) === "true"; } catch { return false; }
}

async function askServer(): Promise<boolean> {
  const response = await fetch(`${import.meta.env.VITE_API_BASE_URL}/tables`);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const everyone = (await response.json() as { everyone?: unknown }).everyone === true;
  try { localStorage.setItem(STORAGE_KEY, String(everyone)); } catch { /* storage unavailable: asked again next time */ }
  return everyone;
}

/**
 * Picks the design of the sign-in screens and loads its stylesheet: the one with the tables once the admin gave them to
 * everyone, the original one until then. Picked once per page load, because the two stylesheets share class names. A late
 * answer counts on the next visit. `ask` is false on the way back from Google: the device saw the answer moments ago.
 */
export function loadSignInDesign(ask: boolean): Promise<void> {
  ready ??= (async () => {
    if (ask) {
      const timeout = new Promise<boolean>((resolve) => { window.setTimeout(() => resolve(lastSeen()), WAIT_MS); });
      withTables = await Promise.race([askServer().catch(lastSeen), timeout]);
    } else {
      withTables = lastSeen();
    }
    await (withTables ? import("../styles/login-tables.css") : import("../styles/login.css"));
  })().catch((error) => { ready = null; throw error; });
  return ready;
}

export const signInHasTables = () => withTables;
