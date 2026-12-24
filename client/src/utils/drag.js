const SLOP = 8; // px before a touch counts as a drag

/**
 * Follows a one-finger drag along one axis and leaves everything else (taps, scrolling the other way) alone.
 * `canStart(event)` may refuse a touch, `sign` limits the drag to one direction (1 is right or down).
 * onMove(distance) runs while dragging, onEnd(distance, speed) once at the end; speed is px per ms.
 * Returns a function that stops listening.
 */
export function listenDrag(el, { axis, sign = 1, canStart = () => true, onMove, onEnd }) {
  let start = null;
  let dragging = false;
  let distance = 0;

  const onStart = (e) => {
    dragging = false;
    distance = 0;
    const touch = e.touches[0];
    start = e.touches.length === 1 && canStart(e) ? { x: touch.clientX, y: touch.clientY, at: e.timeStamp } : null;
  };
  const finish = (e, cancelled) => {
    if (dragging) onEnd(cancelled ? 0 : distance, cancelled ? 0 : distance / Math.max(1, e.timeStamp - start.at));
    dragging = false;
    start = null;
  };
  const onTouchMove = (e) => {
    if (!start) return;
    if (e.touches.length > 1) { finish(e, true); return; }
    const x = e.touches[0].clientX - start.x;
    const y = e.touches[0].clientY - start.y;
    const [along, across] = axis === 'x' ? [x * sign, y] : [y * sign, x];
    if (!dragging) {
      if (Math.max(Math.abs(along), Math.abs(across)) < SLOP) return;
      if (along < Math.abs(across) * 1.2) { start = null; return; }
      dragging = true;
    }
    if (e.cancelable) e.preventDefault();
    distance = Math.max(0, along - SLOP);
    onMove(distance);
  };
  const onTouchEnd = (e) => finish(e, false);
  const onCancel = (e) => finish(e, true);

  el.addEventListener('touchstart', onStart, { passive: true });
  el.addEventListener('touchmove', onTouchMove, { passive: false });
  el.addEventListener('touchend', onTouchEnd);
  el.addEventListener('touchcancel', onCancel);
  return () => {
    el.removeEventListener('touchstart', onStart);
    el.removeEventListener('touchmove', onTouchMove);
    el.removeEventListener('touchend', onTouchEnd);
    el.removeEventListener('touchcancel', onCancel);
  };
}
