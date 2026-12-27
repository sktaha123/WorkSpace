# Ready-made start for a business

A new company says what it does: salon, real estate, repair, interiors, shop, restaurant, factory, agency, office, or something else. The next page offers goals, checklists, prices, work steps and task details that fit. They choose, rename and set amounts there, and can change everything later like anything they made themselves. "Start empty" skips it.

- The same page is open to existing companies: Goals > More > Ready-made goals, the empty Goals page, and Settings > How you use Goalstrand. It offers only what the company does not have yet.
- Money goals and prices have no amount until somebody types one. Percentages have a usual one, such as 90% on time.
- Work steps and details are ticked for a new company, and not for one that is at work already.
- Choosing a goal in a Simple company turns Goals on. Only the owner can do that; without it others are offered the rest.
- It needs the permission to set company goals. Checklists also need the one to give out tasks; prices, steps and details need `WORK_SETUP` and `PRICES_SEE`.
- **Nothing that is there is replaced** (`POST /okrs/start`): own steps, a detail, a price or a checklist with the same name stay. What was sent is checked before anything is saved, and when a goal is refused nothing is added.

The business also sets the workplace (photo on new tasks) when the company is made. It never hides or locks anything.

## An owner's own templates
Settings > Work and prices > Your templates saves how the company works now: company goals that repeat (with their first number), checklists, price list, currency, work steps and task details. **Never people, customers, tasks or pay.** Up to 20.

- A template belongs to the owner (`setup_templates.owner_id`), so all their companies can use it and nobody else sees it.
- It is a copy. Changing the company later changes no template, and deleting a template changes no company.
- Ready-made starts and templates have one shape on the screen: `kitOf` in `readyBusinesses.js`.

Code: `client/src/utils/readyBusinesses.js`, `client/src/utils/readyChecklists.js`, `client/src/pages/ReadyMade.jsx`, `server/controllers/template.controller.js`, `companies.business` (migrations 52 and 54). To add a business, add it to `BUSINESSES` in `client/src/utils/levels.js`, `server/config/levels.js` and the check in the database, and to `readyBusinesses.js`. `server/test/ready-checklists.test.js` checks that the server accepts all of it.
