import { useEffect, useRef, type ReactNode } from "react";
import Icon from "../Icon";

/** Bottom sheet on phones, centred box on wide screens. Escape, the close button and a tap outside close it. */
export default function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  return (
    <dialog ref={ref} className="rt-sheet" aria-label={title} onClose={onClose}
      onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
      <div className="rt-sheet-body">
        <div className="rt-sheet-head">
          <h2>{title}</h2>
          <button type="button" className="rt-icon" aria-label="Close" onClick={() => ref.current?.close()}><Icon name="close" size={22} /></button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
