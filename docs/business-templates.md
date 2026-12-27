# Ready-made start for a business

A new company says what it does: salon, real estate, repair and service, shop, office, or something else. The next page offers goals and checklists that fit. They choose, rename and set amounts there, and can change everything later like anything they made themselves. "Start empty" skips it.

- The same page is open to existing companies: Goals > More > Ready-made goals, the empty Goals page, and Settings > How you use Goalstrand. It offers only what the company does not have yet.
- Money goals have no amount until somebody types one. Percentages have a usual one, such as 90% on time.
- Choosing a goal in a Simple company turns Goals on. Only the owner can do that; without it others are offered checklists only.
- It needs the permission to set company goals. Checklists also need the one to give out tasks.
- Either everything is added or nothing (`POST /okrs/start`).

The business also sets the workplace (photo on new tasks) when the company is made. It never hides or locks anything.

Code: `client/src/utils/readyBusinesses.js` (goals and which lists), `client/src/utils/readyChecklists.js` (the lists), `client/src/pages/ReadyMade.jsx`, `companies.business` (migration 52). To add a business, add it to `BUSINESSES` in `client/src/utils/levels.js`, `server/config/levels.js` and the check in the database, and to `readyBusinesses.js`. `server/test/ready-checklists.test.js` checks that the server accepts all of it.
