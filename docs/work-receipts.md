# The page a customer gets

When work is approved, whoever may approve it can send the customer a link: `/r/<token>`. It opens without an account.

- **What it shows:** company name and logo, what was done, customer, date, the photos that were chosen with their
  times, who did and checked it, and a message. Nothing else. A photo without a known time shows none.
- **How long:** 90 days. It can be turned off in the task. Sending a new one turns off the old one, so a task has one
  working page. A suspended company's pages do not open.
- **The answer:** once, "Looks good" or "Something is wrong" with a note. Good news goes to the sender and the person
  who did the work. A problem goes to the sender and the owners, on their phones too.
- **"Something is wrong"** never changes the task by itself. On Home someone chooses "It is solved", or "Give to ...",
  which opens the task again, puts the customer's words on it and asks for a new photo.
- **Looking yourself** uses `?preview=1`, which does not count as opened and cannot answer.
- Anyone who has the link can open it and answer: treat it like the photo itself. The token has 144 random bits, the
  request log hides it, and the page asks search engines not to list it.

Table `receipts` (migration 29), `server/controllers/receipt.controller.js`, `client/src/pages/ReceiptPage.jsx`,
`client/src/components/receipts/`. Names on the page are those of that day.

`/r/example` is the same page with made-up data and one photo, the same as on the website, for people who do not use Goalstrand yet. It is
linked from the landing page and the first screen, sends nothing, and needs no server. After changing the page,
change its small copy on the website too (`.customer` in `client/index.html`).
