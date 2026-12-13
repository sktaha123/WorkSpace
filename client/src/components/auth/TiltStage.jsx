import { useRef } from 'react';

const MAX_DEGREES = 9;

/**
 * Holds its children in 3D space and leans towards the mouse, with a soft glare that follows it.
 * Children set their own depth with translateZ. Only CSS variables change on move, so React does
 * not re-render. Touch screens and reduced motion keep the resting pose (see .ws-tilt in index.css).
 */
export default function TiltStage({ children }) {
  const ref = useRef(null);

  const lean = (e) => {
    if (e.pointerType !== 'mouse') return;
    const box = ref.current.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width;
    const y = (e.clientY - box.top) / box.height;
    const style = ref.current.style;
    style.setProperty('--rx', `${(0.5 - y) * MAX_DEGREES}deg`);
    style.setProperty('--ry', `${(x - 0.5) * MAX_DEGREES * 1.4}deg`);
    style.setProperty('--gx', `${x * 100}%`);
    style.setProperty('--gy', `${y * 100}%`);
  };
  const rest = () => ['--rx', '--ry', '--gx', '--gy'].forEach((name) => ref.current.style.removeProperty(name));

  return (
    <div className="ws-tilt-scene" onPointerMove={lean} onPointerLeave={rest}>
      <div ref={ref} className="ws-tilt">{children}</div>
    </div>
  );
}
