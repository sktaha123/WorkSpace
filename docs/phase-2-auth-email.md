# Phase 2 / P2-6: Auth and email checklist

Status: DRAFT, 2026-12-11. Documentation only. No code, migration or dashboard setting was changed.
Most items below are dashboard switches that only the project owner can change; the API available to Claude cannot read or set Supabase Auth settings.

## 1. What was verified, and how

| # | Finding | Evidence |
|---|---|---|
| A1 | **There is no password-reset flow.** The login page has no "Forgot password" link, there is no reset page, and nothing in the client or server calls `resetPasswordForEmail` or `updateUser`. A user who forgets a password has no way back in, except Google sign-in users, who have no password. | `grep` over `client/src` and `server` for reset, forgot, `resetPasswordForEmail`, `updateUser`: no hits |
| A2 | **Sign-up goes from the browser straight to Supabase Auth**, not through the Express server. The server's rate limits (P2-1) therefore do not protect sign-up; only Supabase's own Auth limits do. | `AuthContext.jsx` calls `supabase.auth.signUp` |
| A3 | **The client allows 6-character passwords** (`minLength={6}` on the register form). The real minimum is a Supabase Auth setting; the default is 6. | `Register.jsx`; setting not readable |
| A4 | **Google sign-in is in use.** At least one account was created through it (providers present: `email`, `google`). It sends users back to `window.location.origin`, so that exact origin must be in Supabase's redirect allow-list. | `AuthContext.jsx` `loginWithGoogle`; `auth.users` provider list |
| A5 | **Sign-up sends no `emailRedirectTo`.** A confirmation link therefore lands on the project's Site URL. If the Site URL is still `http://localhost:3000` (the Supabase default) the link breaks for real users. | `AuthContext.jsx` `signUp` call |
| A6 | **The code handles both modes**: with email confirmation off the user is signed in at once; with it on they see "Check your email to confirm your account." All 8 current users are confirmed (0 unconfirmed, 0 anonymous), so this has not been exercised by a real unconfirmed sign-up. | `AuthContext.jsx`; `auth.users` counts |
| A7 | **Sessions are stored in the browser** (`persistSession: true`, local storage) with automatic refresh. The access-token lifetime and refresh rules are Supabase settings (default 1 hour). | `client/src/lib/supabase.js` |
| A8 | **Leaked-password protection is off**, per the Supabase advisor (WARN). | `get_advisors` (security), 2026-12-11 |
| A9 | **Nothing in the repo sends email.** All email comes from Supabase Auth's own sender, which is a shared, heavily rate-limited sender meant for testing. | Phase 2 plan H8; no `sendMail` in the code |

**Not verified (needs the dashboard):** whether email confirmation is on, the Site URL and redirect list, the password minimum, session lifetimes, whether a custom SMTP sender is set, the Google OAuth client configuration.

## 2. Checklist for the owner (Supabase dashboard, Authentication)

Do these in order. Tick each when done. Tell Claude the result of items marked "report".

- [ ] **Leaked-password protection** (Sign In / Providers, password security): turn on "Prevent use of leaked passwords". It may require a paid plan. Report if it is greyed out.
- [ ] **Minimum password length**: raise from 6 to at least 8. Then ask Claude to change the register form's `minLength` to match (a small client change; not done yet because the setting decides the number).
- [ ] **Site URL** (URL Configuration): set to the production client, `https://momentum-vert-chi.vercel.app`. Not `localhost`.
- [ ] **Redirect URLs** (URL Configuration): allow the production origin above, `http://localhost:5173` for development, and (optional) a wildcard for Vercel previews if sign-in must work on preview deployments. Keep this list short; every entry is a place Supabase will send a signed-in session.
- [ ] **Email confirmation** (Sign In / Providers, Email): decide and report. For a B2B product the recommended setting is **on**, so a typo or someone else's address cannot create an account. The register form already handles it.
- [ ] **Custom SMTP** (Emails, SMTP settings): the built-in sender allows only a few emails per hour and is not for production. Before any real customer signs up, configure a transactional sender (Resend, Postmark, Amazon SES or similar). The SMTP password is a secret: you enter it in the dashboard yourself; do not paste it in chat.
- [ ] **Email templates** (Emails, Templates): check the confirmation and reset templates use your product name and that links point to the Site URL.
- [ ] **Sessions** (Sessions, paid plans only): the defaults are acceptable for now. Decide later whether to set a maximum session length or inactivity timeout for enterprise customers.
- [ ] **Auth rate limits** (Rate Limits): review the sign-up, sign-in and email limits; they are the only protection for sign-up (A2). Report the values if you want them reviewed.
- [ ] **Google provider** (Providers, Google): confirm the Google Cloud OAuth client lists Supabase's callback URL, and that the consent screen shows your product name.
- [ ] **CAPTCHA** (Bot and Abuse Protection): optional now; turn on before a public marketing launch, because sign-up is open to anyone.

## 3a. Update (2026-12-11, branch phase-2-forgot-password)

Built, not yet merged: items 1 and 2 below. Found while doing it: `AuthLayout.jsx` renders its own sign-in and sign-up forms and never renders its child routes, so `pages/Login.jsx` and `pages/Register.jsx` are never shown. The earlier 8-character change to `Register.jsx` (PR #16) therefore had no visible effect; the rule now lives in `AuthLayout.jsx`, where the real form is.

- New pages `/forgot-password` and `/reset-password`, placed outside `AuthLayout` so the recovery sign-in is not redirected to the dashboard.
- **Required before the reset email works:** `https://momentum-vert-chi.vercel.app/**` must be in Supabase Redirect URLs (section 2), and the Site URL must be set. Without it Supabase falls back to the Site URL and the link will not reach `/reset-password`.
- Checked in a browser: the link on the sign-in form, both pages, the expired-link state, and the sign-up minimum. **Not checked:** an actual reset email and a real password change (it would send real email and change a real account). Test once with your own address after merging.

## 3. Work for Claude (small code changes, each needs your yes)

1. **Forgot-password flow** (the main gap, A1): a "Forgot password?" link on the login page, a request page that calls `supabase.auth.resetPasswordForEmail(email, { redirectTo })`, and a "set new password" page that calls `supabase.auth.updateUser({ password })` after the recovery link. Needs the redirect URL from section 2 and a working email sender to be testable end to end. Always show the same neutral message whether or not the address exists.
2. **Password minimum** in the register form, matching the dashboard setting.
3. **`emailRedirectTo`** on sign-up, so confirmation links never depend on the dashboard default.
4. **Change-password** option on the profile page, for signed-in users.

Items 1 to 4 are best built and tested on the staging project (P2-2), so that real email is not sent from production while testing.

## 4. How to test once configured (do on staging first)

1. Register a new account with an address you control. Expect: a confirmation email from your sender (not Supabase's default), a link that opens the app on the right domain, then a signed-in session.
2. Sign out and sign in with username and with email.
3. Use "Forgot password" (after item 1 above). Expect a reset email, a link to the app, a new password that works, and the old one rejected.
4. Try a known-leaked password such as `password123`. Expect a rejection.
5. Sign in with Google. Expect a return to the app, not an error page.

## 5. Risks if left as is

- **Locked-out users** with no recovery path (A1). This is the highest-impact item for a real customer.
- **Broken confirmation links** if the Site URL is the default (A5).
- **Emails not arriving** at all once more than a few sign-ups happen per hour (A9).
- **Weak and leaked passwords** accepted (A3, A8).
