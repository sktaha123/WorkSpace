// What is charged for a task (docs/prices.md). It keeps the names and prices of the day it was agreed, so a new price in
// the list changes no work that is there already. It lives beside the task, not on it, so that tasks can be sent to
// everyone without their prices.
const { supabaseAdmin } = require('../config/supabase');
const { isUuid } = require('./input');

const MAX_ITEMS = 30;
const MAX_NAME = 80;
const MAX_PRICE = 1000000000;
const MAX_QTY = 10000;
const MAX_TOTAL = 100000000000;
/** For a select on tasks. */
const SALE = ', sale:task_sales(items, total)';

const cents = (value) => Math.round(value * 100) / 100;
const amount = (value, max) => {
  const number = typeof value === 'string' && value.trim() ? Number(value) : value;
  return typeof number === 'number' && Number.isFinite(number) && number >= 0 && number <= max ? cents(number) : null;
};
const totalOf = (items) => cents(items.reduce((sum, item) => sum + item.price * item.qty, 0));

/** The things charged for, as sent: { value } or { error }. */
const readItems = (sent) => {
  if (!Array.isArray(sent) || sent.length > MAX_ITEMS) return { error: `Use up to ${MAX_ITEMS} lines.` };
  const value = [];
  for (const line of sent) {
    const name = typeof line?.name === 'string' ? line.name.trim().replace(/\s+/g, ' ') : '';
    if (!name) return { error: 'Write what the price is for.' };
    if (name.length > MAX_NAME) return { error: `Use up to ${MAX_NAME} letters for each line.` };
    const price = amount(line.price, MAX_PRICE);
    if (price === null) return { error: `Check the price of "${name}".` };
    const qty = amount(line.qty ?? 1, MAX_QTY);
    if (!qty) return { error: `Check how many of "${name}".` };
    value.push({ service: isUuid(line.service) ? line.service : null, name, price, qty });
  }
  if (totalOf(value) > MAX_TOTAL) return { error: 'That total is too high.' };
  return { value };
};

/** Lines that name something on another company's list lose that link. */
const ownServices = async (companyId, items) => {
  const ids = [...new Set(items.map((i) => i.service).filter(Boolean))];
  if (!ids.length) return items;
  const { data, error } = await supabaseAdmin.from('services').select('id').eq('company_id', companyId).in('id', ids);
  if (error) throw error;
  const own = new Set(data.map((s) => s.id));
  return items.map((i) => (own.has(i.service) ? i : { ...i, service: null }));
};

const saveSale = async (task, items) => {
  const { error } = items.length
    ? await supabaseAdmin.from('task_sales').upsert({ task_id: task.id, company_id: task.company_id, items, total: totalOf(items) }, { onConflict: 'task_id' })
    : await supabaseAdmin.from('task_sales').delete().eq('task_id', task.id);
  if (error) throw error;
};

module.exports = { SALE, MAX_PRICE, amount, cents, totalOf, readItems, ownServices, saveSale };
