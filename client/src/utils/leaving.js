/**
 * Lets something that has just closed leave the screen instead of vanishing: a lifeless copy of it plays `className`
 * and is gone. The real one is already closed, so nothing waits for this.
 */
export function leave(node, className) {
  if (!node || window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.effects === 'off') return;
  const scrolled = [...node.querySelectorAll('[data-lenis-prevent]')].map((el) => el.scrollTop);
  const copy = node.cloneNode(true);
  copy.querySelectorAll('[id], [role], [for], [name]').forEach((el) => ['id', 'role', 'for', 'name'].forEach((a) => el.removeAttribute(a)));
  copy.querySelectorAll('video, audio, iframe').forEach((el) => el.remove());
  copy.setAttribute('aria-hidden', 'true');
  copy.inert = true;
  copy.classList.add(className);
  document.body.append(copy);
  copy.querySelectorAll('[data-lenis-prevent]').forEach((el, i) => { el.scrollTop = scrolled[i]; });
  setTimeout(() => copy.remove(), 200);
}
