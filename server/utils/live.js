/**
 * Tells everyone connected to a company that something in one area changed, so open screens can fetch it again.
 * It carries no data: each client re-reads through the API, which applies that person's own access rules.
 */
const announce = (io, companyId, area) => {
  io?.to(`company_${companyId}`).emit('company_changed', { companyId, area });
};

// Chat sends its own events. Pay is nobody else's business, not even that it changed.
const SILENT = ['communication', 'pay'];

/** 'tasks' for /api/companies/:id/tasks/123. Anything on the company itself (members, invites, profile) is 'company'. */
const areaOf = (url) => {
  const [, segment] = String(url || '').split('?')[0].match(/\/companies\/[^/]+\/([^/]+)/) || [];
  return ['tasks', 'projects', 'okrs', 'departments', 'attendance', 'verification', 'customers', 'counts', ...SILENT].includes(segment) ? segment : 'company';
};

/** After a successful change to a company, announce it. One place, so no controller can forget. */
const announceWhenDone = (req, res) => {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return;
  const area = areaOf(req.originalUrl);
  if (SILENT.includes(area)) return;
  res.on('finish', () => { if (res.statusCode < 400) announce(req.io, req.company.id, area); });
};

module.exports = { announce, announceWhenDone, areaOf };
