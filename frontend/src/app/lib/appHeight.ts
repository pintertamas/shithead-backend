/**
 * Real screen height for the iPhone home screen app. There iOS can report svh/dvh as if Safari's bars were showing, and
 * with a translucent status bar the layout viewport can end above the bottom of the screen. The measured height replaces
 * those units (--app-h, --dyn-h in theme.css), and --view-gap is the strip below the viewport, which already keeps the
 * content clear of the home indicator. Browser tabs and other platforms keep the CSS units.
 */
const MAX_GAP = 100;

function isEditing(): boolean {
  const active = document.activeElement;
  return active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement;
}

function measure(): void {
  // The on-screen keyboard must not shrink the table; the chat sheet follows the visual viewport on its own.
  if (isEditing()) return;
  const height = window.innerHeight;
  if (height <= 0) return;
  const { width, height: screenHeight } = window.screen;
  const portrait = height >= window.innerWidth;
  const gap = (portrait ? Math.max(width, screenHeight) : Math.min(width, screenHeight)) - height;
  const root = document.documentElement.style;
  root.setProperty("--app-h", `${height}px`);
  root.setProperty("--dyn-h", `${height}px`);
  // A large difference is a split-screen window, not the status bar offset.
  root.setProperty("--view-gap", `${gap > 0 && gap <= MAX_GAP ? gap : 0}px`);
}

export function installAppHeight(): void {
  if ((navigator as Navigator & { standalone?: boolean }).standalone !== true) return;
  measure();
  // iOS settles the size shortly after launch, rotation and return from the background, not always with an event.
  const measureSoon = () => {
    measure();
    for (const delay of [100, 400, 1000]) window.setTimeout(measure, delay);
  };
  measureSoon();
  window.addEventListener("resize", measureSoon);
  window.addEventListener("orientationchange", measureSoon);
  window.addEventListener("pageshow", measureSoon);
  document.addEventListener("visibilitychange", measureSoon);
  document.addEventListener("focusout", measureSoon);
}
