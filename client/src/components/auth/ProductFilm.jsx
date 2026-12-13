import { useLayoutEffect, useRef, useState } from 'react';
import { Mark } from '../Brand';

// The film is drawn at this height and scaled to the space it gets. The window widens (up to
// MAX_WIDTH) when the screen is too short for it to fill the column by scaling alone.
const WIDTH = 440;
const MAX_WIDTH = 600;
const HEIGHT = 320;
const MENU = ['Home', 'Projects', 'Tasks', 'Reviews', 'Team'];

/** The cursor's place, in the film's own pixels, for the element marked `data-t={name}`. */
function placeOf(stage, name) {
  let node = name && stage.querySelector(`[data-t="${name}"]`);
  if (!node) return null;
  const size = { w: node.offsetWidth, h: node.offsetHeight };
  let x = 0;
  let y = 0;
  while (node && node !== stage) {
    x += node.offsetLeft;
    y += node.offsetTop;
    node = node.offsetParent;
  }
  return { x: x + size.w * 0.6, y: y + size.h * 0.6 };
}

/** A small app window that plays itself: the current scene, the menu, and a cursor using it. */
export default function ProductFilm({ scene, step, target, click, onStart }) {
  const frame = useRef(null);
  const stage = useRef(null);
  const [{ scale, width }, setSize] = useState({ scale: 1, width: WIDTH });
  const [cursor, setCursor] = useState({ x: WIDTH * 0.7, y: HEIGHT * 0.8 });

  useLayoutEffect(() => {
    // Fit the width, and never take more than a little over half of a short screen.
    const fit = () => {
      const space = frame.current.clientWidth;
      const next = Math.min(space / WIDTH, Math.max(0.8, (window.innerHeight * 0.55) / HEIGHT));
      setSize({ scale: next, width: Math.min(MAX_WIDTH, space / next) });
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(frame.current);
    window.addEventListener('resize', fit);
    return () => { observer.disconnect(); window.removeEventListener('resize', fit); };
  }, []);

  // After the step has drawn, move the cursor to what it uses. With no target it stays put.
  useLayoutEffect(() => {
    const next = placeOf(stage.current, target);
    if (next) setCursor(next);
  }, [scene.id, step, target, width]);

  const Screen = scene.screen;

  return (
    <div ref={frame} className="w-full">
      <div className="mx-auto" style={{ width: width * scale, height: HEIGHT * scale }}>
        <div
          ref={stage}
          className="relative flex flex-col overflow-hidden rounded-2xl border border-line-strong bg-surface text-left shadow-pop"
          style={{ width, height: HEIGHT, transform: `scale(${scale})`, transformOrigin: 'top left' }}
        >
          <div className="flex h-8 shrink-0 items-center gap-2 border-b border-line bg-surface-2 px-3">
            <Mark className="w-5 text-fg" />
            <span className="text-[11px] font-semibold text-fg">WorkSphere</span>
            <span className="ml-auto text-[10px] text-fg-3">Example company</span>
          </div>
          <div className="flex min-h-0 flex-1">
            <ul className="w-[86px] shrink-0 space-y-0.5 border-r border-line p-2" aria-hidden="true">
              {MENU.map((item) => (
                <li key={item} className={`rounded-md px-2 py-1.5 text-[11px] transition-colors ${item === scene.menu ? 'bg-surface-3 font-medium text-fg' : 'text-fg-3'}`}>{item}</li>
              ))}
            </ul>
            <div className="relative min-w-0 flex-1">
              <div key={scene.id} className="ws-film-scene h-full p-3"><Screen step={step} onStart={onStart} /></div>
            </div>
          </div>

          <svg aria-hidden="true" viewBox="0 0 24 24" className="ws-film-cursor" style={{ transform: `translate(${cursor.x}px, ${cursor.y}px)` }}>
            <path d="M4 2.5 L4 19 L8.6 15 L11.5 21.5 L14.6 20.1 L11.7 13.8 L18 13.5 Z" fill="#fff" stroke="#111" strokeWidth="1.4" />
          </svg>
          {click && <span key={`${scene.id}-${step}`} aria-hidden="true" className="ws-film-click" style={{ left: cursor.x, top: cursor.y }} />}
        </div>
      </div>
    </div>
  );
}
