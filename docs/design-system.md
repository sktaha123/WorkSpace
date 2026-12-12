# WorkSphere design system

Short on purpose. The source of truth is `client/src/index.css`. If this page and that file disagree, the file wins; fix this page.

## Direction

**Graphite**: black, white and neutral greys. Colour only carries meaning (green on track, amber at risk, red off track or destructive). Flat surfaces with hairline borders, shadows only for things that float, short motion that shows a change. Read `docs/redesign/anti-slop.md` before adding visuals or copy.

## Tokens

Use a token or a Tailwind class, not a hex value.

| Token | Value | Use |
|---|---|---|
| `bg-brand`, `border-brand`, `ring-brand` | `#171717` | Primary actions, progress fills, selected states. Text on `bg-brand` is white. |
| `text-brand-ink` | `#171717` | Emphasised text and icons on light surfaces. |
| `slate-50` to `slate-950` | neutral greys | The `slate` scale is overridden in `@theme`, so `slate-*` classes are neutral, not blue-grey. |
| `--ws-bg`, `--ws-surface`, `--ws-surface-subtle` | `#fafafa`, `#fff`, `#f4f4f4` | Page, card, quiet panel. |
| `--ws-text-primary`, `-secondary`, `-muted` | `#171717`, `#5f5f5f`, `#8f8f8f` | Body, supporting, hints. Muted is for icons and disabled text, not for information a user needs to read. |
| `--ws-border`, `--ws-border-hover` | `#eaeaea`, `#d6d6d6` | Card and input borders. |
| Radius | 10, 12, 14 px | `rounded-xl`, `rounded-2xl`, `rounded-3xl`. Buttons and inputs 10 px, cards 12 px. |
| `font-sans` | Lexend 300 to 700 | All text. `font-bold` and `font-extrabold` render at 600 and `font-black` at 700. |
| `--ease-ws` | `cubic-bezier(0.22, 1, 0.36, 1)` | The only easing curve. |
| `--duration-fast / base / slow` | 140, 220, 320 ms | Hover and press, menus and state changes, page and modal entrances. |

Chart colours still live in `pages/Dashboard.jsx`. There is no dark mode yet.

## Components

- **Cards:** `ws-card` (static), `ws-card-interactive` (clickable: quiet border and shadow change), `ws-card-dark`.
- **Buttons:** `ws-btn-primary` (the one main action on a screen), `ws-btn-dark`, `ws-btn-secondary`.
- **Badges:** `ws-badge` plus a colour: `-green`, `-amber`, `-red`, `-blue`, `-gray`, `-dark`, `-neon` (neutral).
- **Inputs:** `ws-input`.
- **Logo and loading:** `components/Brand.jsx`. `Mark` is the logo, `Loader` for pages and sections, `Spinner` inside buttons. Do not add ring spinners.
- **Loading content:** `skeleton-shimmer` placeholders that mirror the layout they stand in for.
- **Icons:** navigation uses `components/Icons.jsx`. Other places still use `lucide-react` until they are redrawn.
- **Modals:** the shared `components/Modal.jsx`.

## Layout

- The shell is `layouts/MainLayout.jsx`: sidebar, top bar, content capped at 1240px, phone bottom bar.
- Screens that belong together share tabs through `utils/sections.js`; add a tab there, not a menu entry.
- Page tops use `PageHeader`. Create forms use `<Modal variant="sheet">`; short questions use the centred `Modal`.

## Motion rules

1. Entrances decelerate (`--ease-ws`) and move 6 px at most.
2. Hover and press use `--duration-fast`. Menus and state changes use `--duration-base`.
3. Only the loader loops.
4. No bounce, glow, confetti or hover lift.
5. `prefers-reduced-motion: reduce` turns animation off.

## Accessibility baseline

- Every interactive element shows a focus ring for keyboard users.
- Pinch zoom is allowed. On touch screens fields use 16 px text so the browser does not zoom on focus.
- Not yet covered: see `docs/phase-4-audit-findings.md`, F5 to F8.

## When adding UI

Reuse a class or component above before writing utilities. Do not add a new colour, radius, shadow or easing without adding a token.
