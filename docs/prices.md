# Prices

What a company does or sells, and for how much. Settings, Work and prices, Price list.

- `services` is the list. Taking something off the list only hides it (`active = false`): work and pay that point to it still find it. Adding the same name again brings the old line back.
- `task_sales` holds what is charged for one task: lines `{ service, name, price, qty }` and their `total`. Names and prices are copied when they are chosen, so a new price in the list never changes work that exists. It is a table of its own so that a task can be sent to everyone without its price.
- A repeating task keeps its lines in `task_repeats.items`, and every new task gets them.
- **Who:** `PRICES_SEE` (usually everyone) shows the list and the prices on tasks a person can open. `WORK_SETUP` (usually admins) changes the list. A price on a task is changed by whoever may edit the task; the person doing it only when the task allows that, and never after it was sent.
- **Goals:** the source `SALES` adds up the prices of finished work on the day it was approved (`goal_numbers()`, migration 54). The totals of a goal are seen by everyone who sees the goal, also without `PRICES_SEE`.
- **Customers:** their page says what finished work was worth, for whoever may see prices.
- This is not an invoice and the app takes no payments.
