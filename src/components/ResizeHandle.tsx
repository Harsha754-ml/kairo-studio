import { useRef, useState } from 'react';

export function ResizeHandle({
  side,
  width,
  min,
  max,
  onResize,
  onCommit,
}: {
  side: 'left' | 'right';
  width: number;
  min: number;
  max: number;
  onResize: (next: number) => void;
  onCommit?: (next: number) => void;
}) {
  const [dragging, setDragging] = useState(false);
  const startRef = useRef({ x: 0, w: width });

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={`Resize ${side} panel`}
      tabIndex={0}
      className={`resize-handle${dragging ? ' dragging' : ''}`}
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        startRef.current = { x: e.clientX, w: width };
        setDragging(true);
      }}
      onPointerMove={(e) => {
        if (!dragging) return;
        const delta = side === 'left' ? e.clientX - startRef.current.x : startRef.current.x - e.clientX;
        const next = Math.max(min, Math.min(max, Math.round(startRef.current.w + delta)));
        onResize(next);
      }}
      onPointerUp={(e) => {
        if (!dragging) return;
        setDragging(false);
        const delta = side === 'left' ? e.clientX - startRef.current.x : startRef.current.x - e.clientX;
        const next = Math.max(min, Math.min(max, Math.round(startRef.current.w + delta)));
        onCommit?.(next);
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault();
          const step = e.shiftKey ? 24 : 8;
          const dir = (e.key === 'ArrowRight' ? 1 : -1) * (side === 'left' ? 1 : -1);
          const next = Math.max(min, Math.min(max, width + dir * step));
          onResize(next);
          onCommit?.(next);
        }
      }}
    />
  );
}
