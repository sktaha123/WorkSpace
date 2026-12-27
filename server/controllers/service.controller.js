// The price list (docs/prices.md): what the company does or sells, and for how much.
const { supabaseAdmin } = require('../config/supabase');
const { isUuid } = require('../utils/input');
const { MAX_PRICE, amount } = require('../utils/sales');

const FIELDS = 'id, name, price, active';
const MOST = 500;
const MAX_NAME = 80;
const TAKEN = '23505';

const refuse = (res, code, message) => res.status(code).json({ success: false, message });
const failed = (res, error, message) => {
  console.error('Service error:', error.message);
  refuse(res, 500, message);
};
const run = async (query) => {
  const { data, error } = await query;
  if (error) throw error;
  return data;
};
const all = (companyId) => run(supabaseAdmin.from('services').select(FIELDS).eq('company_id', companyId).order('name').limit(MOST));

const readService = (body, { creating = false } = {}) => {
  const value = {};
  if (creating || body.name !== undefined) {
    value.name = typeof body.name === 'string' ? body.name.trim().replace(/\s+/g, ' ') : '';
    if (!value.name) return { error: 'Write what it is.' };
    if (value.name.length > MAX_NAME) return { error: `Use up to ${MAX_NAME} letters for the name.` };
  }
  if (creating || body.price !== undefined) {
    value.price = amount(body.price, MAX_PRICE);
    if (value.price === null) return { error: 'Write the price as a number.' };
  }
  return { value };
};
exports.readService = readService;
exports.MOST = MOST;

// GET /services   What is offered now.
exports.getServices = async (req, res) => {
  try {
    res.status(200).json({ success: true, services: (await all(req.company.id)).filter((s) => s.active) });
  } catch (error) { failed(res, error, 'The price list did not load.'); }
};

/** Something with this name was offered before: it comes back with the new price. */
const bringBack = async (companyId, value) => {
  const old = (await all(companyId)).find((s) => s.name.toLowerCase() === value.name.toLowerCase());
  if (!old || old.active) return null;
  return run(supabaseAdmin.from('services').update({ ...value, active: true }).eq('id', old.id).eq('company_id', companyId).select(FIELDS).single());
};
exports.bringBack = bringBack;

// POST /services   { name, price }
exports.createService = async (req, res) => {
  try {
    const { value, error } = readService(req.body, { creating: true });
    if (error) return refuse(res, 400, error);
    const { count, error: countError } = await supabaseAdmin.from('services').select('id', { count: 'exact', head: true }).eq('company_id', req.company.id);
    if (countError) throw countError;
    if (count >= MOST) return refuse(res, 400, `The price list can have up to ${MOST} lines.`);
    const { data, error: saveError } = await supabaseAdmin.from('services')
      .insert({ ...value, company_id: req.company.id, created_by: req.user.id }).select(FIELDS).single();
    if (saveError && saveError.code !== TAKEN) throw saveError;
    const service = data || await bringBack(req.company.id, value);
    if (!service) return refuse(res, 409, `${value.name} is in the list already.`);
    res.status(201).json({ success: true, service });
  } catch (error) { failed(res, error, 'Could not save it.'); }
};

// PATCH /services/:serviceId   Work that is there already keeps its price.
exports.updateService = async (req, res) => {
  try {
    const { value, error } = readService(req.body);
    if (error) return refuse(res, 400, error);
    if (!isUuid(req.params.serviceId)) return refuse(res, 404, 'This is no longer in the list.');
    if (!Object.keys(value).length) return refuse(res, 400, 'Nothing to change.');
    const { data, error: saveError } = await supabaseAdmin.from('services').update(value)
      .eq('id', req.params.serviceId).eq('company_id', req.company.id).select(FIELDS).maybeSingle();
    if (saveError?.code === TAKEN) return refuse(res, 409, `${value.name} is in the list already, or was before.`);
    if (saveError) throw saveError;
    if (!data) return refuse(res, 404, 'This is no longer in the list.');
    res.status(200).json({ success: true, service: data });
  } catch (error) { failed(res, error, 'Could not save it.'); }
};

// DELETE /services/:serviceId   It is no longer offered. Work and pay that point to it still find it.
exports.removeService = async (req, res) => {
  try {
    if (!isUuid(req.params.serviceId)) return refuse(res, 404, 'This is no longer in the list.');
    const found = await run(supabaseAdmin.from('services').update({ active: false })
      .eq('id', req.params.serviceId).eq('company_id', req.company.id).select('id'));
    if (!found.length) return refuse(res, 404, 'This is no longer in the list.');
    res.status(200).json({ success: true });
  } catch (error) { failed(res, error, 'Could not take it off the list.'); }
};
