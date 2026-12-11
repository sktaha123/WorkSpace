# WorkSphere design system

Short on purpose. The source of truth is `client/src/index.css`. If this page and that file disagree, the file wins; fix this page.

## Direction

Calm, light and quiet, in the spirit of Apple, Linear and Stripe: flat white surfaces with hairline borders, near-black text, one brand accent used sparingly, soft low shadows only for depth, and short motion that never gets in the way. Nothing glows, bounces or loops unless it shows activity (skeletons, typing, a pending send).

The brand accent is the existing lime. This is a refinement of the current identity, not a rebrand.

## Tokens

Use a token, not a hex value. Never write `#a3e635` or `#3f6212` in a class or style.

| Token | Value | Use |
|---|---|---|
| `bg-brand`, `border-brand`, `ring-brand` | `#a3e635` | Fills, highlights, focus accents. Use `/10` to `/20` opacity for tinted backgrounds (`bg-brand/20`). |
| `text-brand-ink`, `bg-brand-ink` | `#3f6212` | Text and icons in the brand colour on light surfaces. The bright lime is not readable as text on white. |
| `--ws-bg`, `--ws-surface`, `--ws-surface-subtle` | `#f4f5f8`, `#fff`, `#f8fafc` | Page, card, quiet panel. |
| `--ws-text-primary`, `-secondary`, `-muted` | `#18181b`, `#64748b`, `#94a3b8` | Body, supporting, hints. Muted is for icons and disabled text, not for information a user needs to read. |
| `--ws-border`, `--ws-border-hover` | hairline slate | Card and input borders. |
| `--ws-shadow-sm / md / lg` | soft, low | Rest, hover, overlays. |
| `--ws-radius-sm / md / lg` | 8, 12, 16 px | Small controls, inputs, panels. Cards use 20 px, buttons and badges are pills. |
| `--ease-ws` | `cubic-bezier(0.22, 1, 0.36, 1)` | The only easing curve. Decelerates; no overshoot. |
| `--duration-fast / base / slow` | 140, 220, 320 ms | Hover and press, menus and state changes, page and modal entrances. |

Chart and data-visualisation colours still live in the page files (Dashboard). Moving them to tokens is part of the screen pass.

## Components (CSS classes)

- **Cards:** `ws-card` (static), `ws-card-interactive` (clickable: quiet border and shadow change, no movement), `ws-card-dark`.
- **Buttons:** `ws-btn-primary` (the one main action on a screen), `ws-btn-dark` (strong secondary), `ws-btn-secondary` (everything else). All have a small press response (`scale .98`) and a 50% disabled state. One primary button per screen section.
- **Badges:** `ws-badge` plus a colour: `-green`, `-amber`, `-red`, `-blue`, `-gray`, `-dark`, `-neon`.
- **Inputs:** `ws-input`. Border darkens on hover, brand ring on focus.
- **Loading:** `skeleton-shimmer` for placeholders that mirror the layout they stand in for.
- **Modals:** the shared `components/Modal.jsx`, not hand-built overlays.

## Motion rules

1. Entrances decelerate (`--ease-ws`) and move 6 px at most. Pages fade in per route (`MainLayout`). Lists can opt in with `ws-stagger` on the container (40 ms between the first eight children).
2. Hover and press use `--duration-fast`. Menus and state changes use `--duration-base`.
3. Animate `opacity`, `transform`, colour and shadow only. Never `all`, never width or height.
4. No bounce, no neon glow, no hover lift on cards.
5. `prefers-reduced-motion: reduce` turns every animation and transition off, and the smooth-scroll library is not started. This is global and automatic; do not add per-component exceptions.

## Accessibility baseline (built in)

- Every interactive element shows a focus ring for keyboard users (`:focus-visible`, unlayered so `outline-none` utilities cannot remove it). Text fields draw their own ring.
- Pinch zoom is allowed. On touch screens fields use 16 px text so the browser does not zoom on focus.
- Placeholder text is AA contrast on white.
- Not yet covered: the `text-[9px]` and `text-[10px]` uses, unlabelled controls, tap targets under 32 px (see `docs/phase-4-audit-findings.md`, F5 to F8).

## When adding UI

Reuse a class above before writing utilities. If three places need the same new pattern, add it to `index.css` and list it here. Do not add a new colour, radius, shadow or easing without adding a token.
