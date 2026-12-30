import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";
import type { GameStateView } from "../../api/game";
import { setCardStage } from "../../lib/tableAnimations";
import type { ArenaScene } from "./scene";

/** Draws the 3D scene behind the table. Until it runs, or where 3D isn't available, the flat table shows. */
export default function ArenaStage({ state, boardRef }: { state: GameStateView; boardRef: RefObject<HTMLElement> }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<ArenaScene | null>(null);
  const latest = useRef(state);
  latest.current = state;

  useEffect(() => {
    const board = boardRef.current;
    let live = true;
    // Loaded with the design (lib/tableLook.ts), so this resolves at once.
    void import("./scene").then(({ ArenaScene }) => {
      if (!live || !board || !hostRef.current) return;
      const scene = new ArenaScene(hostRef.current, board);
      sceneRef.current = scene;
      board.dataset.scene = "on";
      const { discardPile, discardCount, deckCount } = latest.current;
      scene.sync(discardPile, discardCount, deckCount);
      setCardStage(scene);
    }).catch(() => { hostRef.current?.replaceChildren(); });
    return () => {
      live = false;
      if (board) delete board.dataset.scene;
      setCardStage(null);
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
  }, [boardRef]);

  // After every render: the page has just moved the seats and cards that the scene follows.
  useLayoutEffect(() => { sceneRef.current?.sync(state.discardPile, state.discardCount, state.deckCount); });

  return <div className="rt-scene" ref={hostRef} aria-hidden="true" />;
}
