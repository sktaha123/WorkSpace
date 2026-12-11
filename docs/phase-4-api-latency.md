# Phase 4: why pages take 2 to 4 seconds (finding F1)

Status: investigation only. No code, database or hosting setting was changed. Fixes below need your approval.

## What was measured, and how

Read-only probes from the developer machine: a Node script that times calls to Supabase with the server's own client (keys never printed), and `curl` against the production API health endpoints. Probe scripts are scratch files outside the repo. All numbers are from one machine on one network in one session, so treat them as orders of magnitude, not guarantees.

## Facts

1. **Every company-scoped API request makes four Supabase calls one after the other before the real work starts** (code: `server/middleware/auth.middleware.js` and `tenant.middleware.js`):
   1. `auth.getUser(token)`, a network call to Supabase Auth
   2. `profiles` select (all columns)
   3. `companies` select (all columns)
   4. `company_members` select (all columns)
   The handler's own queries come after these.
2. **One Supabase call costs about 130 to 220 ms from this machine** (median). Four in a row: median about 0.9 to 1.1 s, with slow runs of 1.5 to 3 s. This is overhead on every request, before any data is fetched.
3. **A page fires many requests at once.** Members and Tasks each make 7. Each carries its own four-call chain, so one page view causes about 28 Supabase calls. Measured page-ready times were 2.2 to 4.0 s, individual API calls 1 to 5 s, worst 12.8 s (Tasks).
4. **Parallelising the three independent database calls cuts the chain a lot.** Same probe, same machine: today's order (4 sequential) median 1126 ms; auth first, then profile, company and membership together: median 364 ms, about 3 times faster. The slow tail (p90 about 3 s) did not improve, so it comes from the connection, not from our code.
5. **Production is slower per database call than my laptop is.** Against the live API (10 samples each): `/api/health` (no database) averaged 0.62 s; `/api/ready` (one `profiles` query) averaged 1.17 s. So one database call from the server on Render costs about 0.5 s, against about 0.14 s from this laptop. That points to the Render server and the Supabase database being far from each other. The edge that answered me was Mumbai (Cloudflare `BOM`), but the Render origin is slower to reach even without the database (about 0.45 to 0.6 s for a response that does nothing), so it is probably not in India either.
6. **The first production request after idle took 12.7 s.** That is the Render free plan putting the server to sleep and waking it. Anyone who opens the app after a quiet period waits that long before anything loads.
7. Responses are not compressed (no compression middleware in `server.js`). Minor for small JSON, relevant for the Dashboard and Members payloads.

## What I could not determine

- **The region of the Supabase project and of the Render service.** I have no tool that reads either. Both are visible in their dashboards (Supabase: Project Settings, Infrastructure; Render: the service's settings, Region). Fact 5 is an inference.
- How much of the dev-machine slowness (facts 2 to 4) is distance, your home network, or Windows and OneDrive effects.
- Whether the production numbers are typical or were affected by the free plan's shared CPU.

## Recommended fixes, in order of value for effort

| # | Change | Expected effect | Cost and risk |
|---|---|---|---|
| 1 | **Run the profile, company and membership queries in parallel** after the token check, and select only the columns that are used instead of `*`. | About 3x faster chain in the probe. In production it would save roughly two of four sequential round trips, about 1 s. | Small code change in two middleware files, no behaviour change. The live test (49 checks) covers access rules. Low risk. |
| 2 | **Put the Render service and the Supabase database in the same region.** | Each database call drops from about 0.5 s to a few milliseconds in production. This is the largest gain of all. | Needs checking both regions first. If they differ, moving means creating a new Render service in the right region (free plan allows it, new URL) or a new Supabase project (not possible on the free plan, you have one). **Moving Supabase is not an option for you; moving Render is.** No code change; the Vercel and Render environment variables and CORS origin would change if the URL changes. Needs your approval and a short outage plan. |
| 3 | **Remove the sleep delay** with a paid always-on Render instance, or an uptime pinger. | Removes the 12.7 s first-load wait. | A pinger is free but a workaround that breaks the plan's terms of fair use in some cases; always-on is a paid plan. **DECISION** for you. |
| 4 | **Cache the access check for a short time** (for example 30 s per user and company). | Removes most of the per-request overhead. | **Security trade-off:** a removed or suspended member keeps access for up to the cache time. I do not recommend this until 1 and 2 are done and measured. |
| 5 | **Verify the token locally** instead of calling Supabase Auth each time. | Removes one round trip per request. | Changes the authentication design and depends on the project's signing-key setup. Needs its own plan. Not recommended now. |
| 6 | **Fewer requests per page** (Members and Tasks make 7) and **gzip compression**. | Moderate; the page waits for the slowest request. | Client and server changes, belongs with the screen pass. |

My recommendation: do 1 now (small, safe, measurable), check the two regions yourself for 2, decide 3, and leave 4 to 6 until after.

## How I would verify fix 1

Run the probe and the in-browser page timings before and after on the same machine, run `npm test` (60 tests) and the full live test (49 checks), and report the numbers, including that the slow tail is unchanged if it is.

## What is not done

No timing was taken inside the running server (there is no per-step timing in its logs; the access log only records total time per request, and I could not read your server console). Adding a per-step timing line in development would give exact numbers if you want them.

## Result of fix 1 (built on branch `phase-4-api-latency`)

What changed: `server/middleware/auth.middleware.js` starts the profile read while Supabase verifies the token. It reads the id from the token's unverified payload only as a hint, and uses the early result only if that id equals the id Supabase confirms; otherwise it fetches the profile again. `server/middleware/tenant.middleware.js` reads the company and the membership together (the membership read is skipped for a Super Admin, as before). The checks run in the same order with the same responses. A chain of four sequential calls became two steps.

Not done, on purpose: narrowing `select('*')` to named columns. `req.user` is returned whole by some routes and `req.company` and `req.membership` are read in many controllers, so a column list could silently drop a field. The saving would be payload size only.

Measured on the same machine against the same throwaway company, three runs each, a local server started from each version, single request repeated 20 times, and a "page" of 7 parallel requests repeated 6 times:

| | Single request, median | Page of 7, median |
|---|---|---|
| Before | 876, 927, 1114 ms | 1405, 1685, 1984 ms |
| After | 511, 414, 399 ms | 639, 573, 495 ms |

About 2.2 times faster for one request and 3 times for a page. The occasional 3 s spikes remain (max of the page runs: 3.1 to 3.3 s after, 3.6 to 5.8 s before). This was measured against the local server and the remote database; production has the extra Render to Supabase distance described above, where each saved round trip is worth more.

Checks: 12 new tests in `server/test/access-middleware.test.js` (four fail against the old middleware, so they detect the change); all 72 server tests pass; the full live test passes 49 of 49 with clean-up confirmed.
