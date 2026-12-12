import { useEffect, useRef } from 'react';
import { useBackgroundEffects } from '../utils/theme';

/**
 * Aurora curtains behind the app: wavy bright lower edges with rays fading upward, drifting slowly.
 * Drawn on a small canvas that CSS stretches to the screen, which softens it without a blur filter.
 * One frame only for reduced motion; nothing is drawn while the tab is hidden.
 * Colours come from the --ws-glow-* variables, so they follow the theme.
 */
const WIDTH = 240;
const HEIGHT = 150;
const FRAME_MS = 66; // about 15 frames a second is smooth for movement this slow
const SPRITE_HEIGHT = 64;

// base = height of the lower edge, reach = ray length (both as a share of the canvas).
const CURTAINS = [
  { colour: '--ws-glow-a', base: 0.46, sway: 0.13, reach: 0.62, speed: 0.11, phase: 0.0 },
  { colour: '--ws-glow-b', base: 0.62, sway: 0.11, reach: 0.48, speed: 0.08, phase: 2.1 },
  { colour: '--ws-glow-c', base: 0.3, sway: 0.09, reach: 0.34, speed: 0.14, phase: 4.3 },
  { colour: '--ws-glow-d', base: 0.55, sway: 0.15, reach: 0.55, speed: 0.07, phase: 1.2 },
  { colour: '--ws-glow-e', base: 0.4, sway: 0.12, reach: 0.58, speed: 0.09, phase: 3.4 },
  { colour: '--ws-glow-f', base: 0.82, sway: 0.1, reach: 0.5, speed: 0.1, phase: 5.5 },
];

/** A one-pixel-wide ray: faint at the top, brightest just above its lower edge. */
function raySprite(colour) {
  const sprite = document.createElement('canvas');
  sprite.width = 1;
  sprite.height = SPRITE_HEIGHT;
  const ctx = sprite.getContext('2d');
  ctx.fillStyle = colour;
  ctx.fillRect(0, 0, 1, SPRITE_HEIGHT);

  // Shape the opacity with a mask, keeping the theme colour's own alpha.
  const mask = ctx.createLinearGradient(0, 0, 0, SPRITE_HEIGHT);
  mask.addColorStop(0, 'rgba(0,0,0,0)');
  mask.addColorStop(0.55, 'rgba(0,0,0,0.35)');
  mask.addColorStop(0.86, 'rgba(0,0,0,1)');
  mask.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalCompositeOperation = 'destination-in';
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, 1, SPRITE_HEIGHT);
  return sprite;
}

export default function Aurora() {
  const canvasRef = useRef(null);
  // Switched off, there is no canvas at all, so no last frame can stay on screen.
  const enabled = useBackgroundEffects() !== 'off';

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx) return undefined;

    const root = document.documentElement;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    let sprites = [];
    let frame = 0;
    let last = 0;

    const readColours = () => {
      const styles = getComputedStyle(root);
      sprites = CURTAINS.map((curtain) => raySprite(styles.getPropertyValue(curtain.colour).trim()));
    };

    const draw = (ms) => {
      const t = ms / 1000;
      ctx.clearRect(0, 0, WIDTH, HEIGHT);
      // On dark, overlapping curtains add light; on light they simply layer.
      ctx.globalCompositeOperation = root.dataset.theme === 'light' ? 'source-over' : 'lighter';

      CURTAINS.forEach((curtain, i) => {
        const { base, sway, reach, speed, phase } = curtain;
        const s = t * speed;
        for (let x = 0; x < WIDTH; x += 1) {
          const u = x / WIDTH;
          // The fold of the curtain: two waves travelling in opposite directions.
          const edge = base
            + sway * Math.sin(u * 4.2 + s * 2.0 + phase)
            + sway * 0.6 * Math.sin(u * 9.5 - s * 2.9 + phase * 2);
          // Vertical rays that brighten and fade as they move along it.
          const rays = 0.55
            + 0.3 * Math.sin(u * 38 + s * 5.0 + Math.sin(u * 7 - s) * 3)
            + 0.15 * Math.sin(u * 91 - s * 7.0 + phase);
          // Whole stretches of the curtain swell and die away.
          const swell = 0.5 + 0.5 * Math.sin(u * 3.1 - s * 1.7 + phase * 3);
          const alpha = Math.max(0, rays * (0.25 + 0.75 * swell));
          const height = HEIGHT * reach * (0.55 + 0.45 * rays);
          ctx.globalAlpha = Math.min(1, alpha);
          ctx.drawImage(sprites[i], x, HEIGHT * edge - height * 0.86, 1, height);
        }
      });
      ctx.globalAlpha = 1;
    };

    const tick = (ms) => {
      frame = requestAnimationFrame(tick);
      if (ms - last < FRAME_MS) return;
      last = ms;
      draw(ms);
    };

    const start = () => {
      cancelAnimationFrame(frame);
      readColours();
      // A fixed moment for the still picture, so it looks the same each visit.
      if (reduced.matches) draw(20000);
      else {
        last = 0;
        draw(performance.now());
        frame = requestAnimationFrame(tick);
      }
    };

    start();
    const theme = new MutationObserver(start);
    theme.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    reduced.addEventListener('change', start);

    return () => {
      cancelAnimationFrame(frame);
      theme.disconnect();
      reduced.removeEventListener('change', start);
    };
  }, [enabled]);

  if (!enabled) return null;
  return <canvas ref={canvasRef} width={WIDTH} height={HEIGHT} aria-hidden="true" className="ws-aurora" />;
}
