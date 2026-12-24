const MB = 1024 * 1024;

// What each plan includes. A company's plan is in companies.plan; a new plan is one more line here.
const PLANS = {
  FREE: { name: 'Free', storageMb: 100 },
};

const planOf = (company) => PLANS[company.plan] || PLANS.FREE;

/** Bytes of files the company may keep: a limit agreed with that company, otherwise its plan's. */
const storageLimit = (company) => (company.storage_limit_mb ?? planOf(company).storageMb) * MB;

module.exports = { MB, PLANS, planOf, storageLimit };
