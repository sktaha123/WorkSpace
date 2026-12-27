# Company levels

Not every company needs every screen. Someone who creates a company answers two questions, and the answers choose what
the company starts with. Nobody is asked to pick "simple" or "complex".

- **How many people work with you?** Up to 15 starts with **Simple**, more with **Team**.
- **Where do you mostly work?** At customers' places, in an office, in a shop, in a factory. An office also starts with
  Projects. Everywhere but an office, a new task asks for a photo unless that is ticked off. It also chooses the
  examples in the empty task form.

| | Simple | Team |
|---|---|---|
| Tasks, photos, customer proof, attendance, leave, chat, calendar, Today | yes | yes |
| Projects, departments, goals, reports with the Monday summary | each can be turned on | yes |

- **Only screens are hidden.** Nothing is deleted, and turning something back on shows it as it was. A level is not a
  permission (roles decide that) and not a price plan (`server/config/plans.js`).
- **Changing it**: Settings > How you use Goalstrand. Only the Owner, because it changes everyone's screens. Open apps
  follow at once.
- **A saved link to a hidden screen** says it is turned off. The Owner can turn it on there.
- **Existing companies** are Team, which is what they had. Nobody was asked where they work, so new tasks there do not
  ask for a photo by themselves.
- A department manager keeps their powers while Departments is hidden, and a task keeps its project and goal.
- Without Reports there is no Monday summary alert. The evening alert (docs/day-summary.md) goes to every company.
- A third level for large companies (branches, own roles, activity record) is not built and not offered.

Code: `companies.level`, `extra_features`, `workplace` (migration 34), `server/config/levels.js`,
`PATCH /api/companies/:id/setup`, `client/src/utils/levels.js`, `hooks/useFeatures.js` (every menu asks it),
`components/FeatureGate.jsx`, `components/settings/SetupSection.jsx`, `pages/CreateCompany.jsx`.

A new screen that Simple companies should not see gets a `feature` in the menus and a `FeatureGate` around its route.
Copies of such a list are in `Sidebar.jsx`, `PhoneMenu.jsx`, `utils/sections.js` and `CommandPalette.jsx`.

A new company is asked what it does. That sets where it works, and offers ready-made goals and checklists (`docs/business-templates.md`).
