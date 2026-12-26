# Join by link

Agreed with the owner on 2026-12-25.

An Owner or Admin makes one link on People and shares it. A new person opens it, signs in with Google or email, and
asks to join. An Owner or Admin accepts them. Until then they see nothing of the company. The request shows on Home and on the Members page.

## Rules

- A company has one link at a time. It works for 7 days, or until it is turned off. A new link replaces the last one.
- Everyone joins as an Employee without a department. A role can be changed afterwards on People.
- Owners and Admins are told in the inbox and by phone alert when someone asks. Asking again does not tell them again.
- Turning the link off does not remove people who already asked.
- Someone who was declined needs a new link to ask again. Someone who left the company can ask like anyone else.
- The link shows the company's name and who made it, while that person is still an Owner or Admin.

## How it works

| What | Where |
|---|---|
| Data | `join_links`, `join_requests`, `accept_join_request()` (migration 28) |
| Company side | `GET`, `POST`, `DELETE /api/companies/:companyId/join-link`, `GET .../join-requests`, `POST .../join-requests/:requestId` |
| New person | `GET /api/join/:token` (public), `POST /api/join/:token`, `GET /api/join/mine` |
| Server | `server/controllers/join.controller.js` |
| Screens | `pages/JoinPage.jsx`, `components/people/JoinLink.jsx`, `components/people/JoinRequests.jsx`, waiting: `components/CompanyGate.jsx` |

- Signing in leaves the page, so the link is remembered on the device for a day (`services/joining.js`) and `MainLayout`
  brings the person back to it. The request is then sent by itself.
- Email confirmation can open in another browser. The email therefore points back to the link. Supabase only does this
  when the address is in its allowed redirect URLs (`https://<site>/join/*`); otherwise it opens the front page and the
  person taps the invite link again.
- People who join by email are not asked for a username. One is made from their name, and the database adds characters
  when it is taken.
- The invitation to someone who already has an account (`invitations`) still exists next to this.
