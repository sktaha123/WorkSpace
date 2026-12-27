// How much of Goalstrand a company sees (docs/company-levels.md). It hides screens and is not a permission: roles decide
// who may do what, and a price plan is something else (config/plans.js).
const LEVELS = ['SIMPLE', 'TEAM'];
const FEATURES = ['PROJECTS', 'DEPARTMENTS', 'GOALS', 'REPORTS'];
const WORKPLACES = ['CUSTOMER_SITES', 'OFFICE', 'SHOP', 'FACTORY'];

/** What the company does. It chooses the ready-made goals and checklists it is offered (docs/business-templates.md). */
const BUSINESSES = ['SALON', 'REAL_ESTATE', 'REPAIR', 'INTERIORS', 'SHOP', 'RESTAURANT', 'FACTORY', 'AGENCY', 'TEAM', 'OTHER'];

const hasFeature = (company, feature) => company.level !== 'SIMPLE' || (company.extra_features || []).includes(feature);

/** The columns to save from what was sent, or { error }. What was not sent is left out. */
const setupColumns = ({ level, workplace, business, extraFeatures } = {}) => {
  const columns = {};
  if (level !== undefined) {
    if (!LEVELS.includes(level)) return { error: `Level must be one of: ${LEVELS.join(', ')}.` };
    columns.level = level;
  }
  if (workplace !== undefined) {
    if (!WORKPLACES.includes(workplace)) return { error: `Workplace must be one of: ${WORKPLACES.join(', ')}.` };
    columns.workplace = workplace;
  }
  if (business !== undefined) {
    if (!BUSINESSES.includes(business)) return { error: `Business must be one of: ${BUSINESSES.join(', ')}.` };
    columns.business = business;
  }
  if (extraFeatures !== undefined) {
    if (!Array.isArray(extraFeatures) || !extraFeatures.every((f) => FEATURES.includes(f))) {
      return { error: `Extra features can be: ${FEATURES.join(', ')}.` };
    }
    columns.extra_features = [...new Set(extraFeatures)];
  }
  return { columns };
};

module.exports = { LEVELS, FEATURES, WORKPLACES, BUSINESSES, hasFeature, setupColumns };
