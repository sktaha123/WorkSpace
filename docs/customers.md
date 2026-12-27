# Customers

`/customers`: everyone the company works for. Name, phone, address and a note; how much work is open and done; and on
their own page the work itself, with photos and what they answered. "New task for them" starts a task with their name.

- **The list fills itself.** A customer's name on a task, a repeating task or an accepted suggestion puts them in the
  list. Capitals and extra spaces do not make a new one, and the task takes the spelling of the list.
- **One entry for each name.** A new name goes on all their work, also finished work, and on the pages of a day that
  still work. Finished work does not count as changed. What a customer already received (receipts) stays as sent.
- **Two entries for one customer** become one: give one of them the other's name, and the app offers to join them. The
  one that stays keeps its own phone, address and note, and takes what it does not have.
- **Deleting** works only without work. Otherwise the phone and address can be emptied.
- **Call, WhatsApp, Map** are on their page, and on each of their tasks. "Send to customer" opens their own chat. Ten
  digits without a country count as an Indian number.

## Who sees what

| | Usually |
| --- | --- |
| `CUSTOMERS_SEE`: the list, and changing it | Managers and above |
| `CUSTOMERS_CONTACT`: phone and address, on tasks they can open | everyone |

The note is only on the customer's page. Without `CUSTOMERS_CONTACT` the server does not send phone and address at all.

## In the code

Migration 53: table `customers`, `customer_id` on `tasks` and `task_repeats`. A trigger (`private.link_customer`) keeps
`customer_id` and the name on the task together, so no other code sets it. `rename_customer()` and `join_customers()`
change everything in one go; `customer_work()` counts for the list. Server: `customer.controller.js`. Client:
`pages/Customers.jsx`, `pages/CustomerDetail.jsx`, `components/customers/`.
