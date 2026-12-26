# No AI slop: rules for WorkSphere

"AI slop" is design and writing that was never decided: the first default, repeated everywhere, that could belong to any product. The test for every element is **"what would be lost if this were removed?"** If nothing, remove it.

These rules are a working checklist drawn from community catalogues ([ban list](https://github.com/Laith0003/ux-skill/wiki/Anti-AI-slop-ban-list), [de-slopify guide](https://uxdesign.cc/how-to-de-slopify-your-designs-4c40c57c1dc9)), not an established standard.

## Colour
- Greys and near-black, plus one accent (deep red) for actions, selection and "today". Green, amber and red mean status only; red also marks destructive actions.
- No purple, violet, indigo, pink or cyan accents. (The aurora background may use soft rose, violet and teal; components may not.) The only gradient is the slow aurora behind the app, the one ambient motion allowed besides loaders (the product owner's choice). No coloured shadows on components. One exception, also the owner's choice: the sign-in screen plays a short film of the app with soft light that changes by chapter, with a pause button, stopping while off screen, and not playing for reduced motion.
- No tinted background behind an icon just to decorate it.

## Visuals
- Show the product or the user's own data. No blobs, orbs, particle fields, globes, or abstract "network" art.
- No glassmorphism or decorative blur. One exception, the owner's choice: in an open conversation the header, the message field and the small buttons over it are frosted (`.ws-glass`), because messages pass behind them. Never on messages, lists, dialogs or other screens.
- No confetti or particle bursts.
- No emoji as icons. One icon set, drawn for this product.
- Not every number needs a card, and not every card needs an icon.
- One corner radius per element type (chat has its own rounder set, see `docs/design-system.md`). Shadows only for things that float (menus, dialogs).

## Motion
- Only to show a change: something was created, moved, saved or is loading.
- Under 350 ms for interface changes. Nothing loops except loading.
- Off for people who ask for reduced motion.

## Text
- Say what the thing does, in the user's words. "Sign in", not "Embark on your journey".
- Banned: seamless, supercharge, elevate, unlock, empower, streamline, robust, revolutionise, cutting-edge, next-generation, all-in-one, effortless.
- No slogans in groups of three. No exclamation marks. No emoji. Avoid em dashes in interface copy.
- Empty states say what goes here and offer the one action that fills it.
- Errors say what happened and what to do next.
- Never claim a behaviour the product does not have.

## Honesty
- No invented statistics, testimonials, customer logos or "trusted by" rows.
- Example data is labelled as an example.

## No boxed cards (owner's rule, December 2026)

- Page content sits directly on the page. Separate it with space, a heading and one thin line (`.ws-section`), never a bordered or filled box around each group.
- Boxes are for things that float or move: dialogs, menus, sheets (`.ws-panel`) and tasks dragged on the optional board.
- Phones have their own shell: top bar, tab bar, bottom sheets and one-line rows. Check both layouts for every change.
- The website says what the software is in the first look: one sentence and its six parts. Scrolling joins them into one app and then shows each part with its benefit. After that come the other features as small pictures, how to start, who gets what, eight real screens, the customer's page and the questions. It explains the software, not a story about one trade. White, ink and one red; the cloth woven from the strands is its only ornament. No floating phones, no slogans, no invented customers or numbers, and the example company is made up. See `docs/speed-and-reliability.md` for how it is built.
- Landing page pictures are captures of the real app with example data, and the page says so. Retake them when a screen changes.

## Three fonts, three jobs (December 2026)

The website is set in Instrument Sans, its own file, cut to the signs it uses. The three fonts below are the app's.

- Newsreader (`font-display`, weight 500): page titles, the name of the open item, and big numbers. Never for buttons, labels or anything under 22px.
- Lexend (`font-sans`): everything people read or press.
- Geist Mono (`font-mono`): small figures only, such as times, counts and percentages.

## One text scale (December 2026)

The sizes live in `client/src/index.css` and change with the screen, so a component names one size and never adds `lg:text-…` or `text-[13px]`.

- App: `text-2xs` badges and times, `text-xs` details, `text-sm` rows, buttons and section headings, `text-base` sentences, `text-lg` brand, `text-2xl` the open item, `text-3xl` big numbers, `text-4xl` the page title.
- Landing and sign-in: `text-lead`, `text-sub`, `text-section`, `text-hero`, each 1.3 to 1.9 times the one before.
- A line that waits to slide in sits in `.ws-lp-mask` and is hidden with `autoAlpha` until its turn.
