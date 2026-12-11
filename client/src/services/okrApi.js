import API from './api';

// One function per OKR route (docs/phase-3-okr-api.md). The server enforces every rule;
// these only carry the request and return response.data.
const base = (companyId) => `/companies/${companyId}/okrs`;

export const okrApi = {
  listCycles: (c) => API.get(`${base(c)}/cycles`).then((r) => r.data),
  createCycle: (c, body) => API.post(`${base(c)}/cycles`, body).then((r) => r.data),
  updateCycle: (c, id, body) => API.patch(`${base(c)}/cycles/${id}`, body).then((r) => r.data),
  closeCycle: (c, id) => API.post(`${base(c)}/cycles/${id}/close`).then((r) => r.data),

  listObjectives: (c, params) => API.get(`${base(c)}/objectives`, { params }).then((r) => r.data),
  getMine: (c, params) => API.get(`${base(c)}/me`, { params }).then((r) => r.data),
  getObjective: (c, id) => API.get(`${base(c)}/objectives/${id}`).then((r) => r.data),
  createObjective: (c, body) => API.post(`${base(c)}/objectives`, body).then((r) => r.data),
  updateObjective: (c, id, body) => API.patch(`${base(c)}/objectives/${id}`, body).then((r) => r.data),
  archiveObjective: (c, id) => API.post(`${base(c)}/objectives/${id}/archive`).then((r) => r.data),
  deleteObjective: (c, id) => API.delete(`${base(c)}/objectives/${id}`).then((r) => r.data),

  createKeyResult: (c, objectiveId, body) => API.post(`${base(c)}/objectives/${objectiveId}/key-results`, body).then((r) => r.data),
  updateKeyResult: (c, id, body) => API.patch(`${base(c)}/key-results/${id}`, body).then((r) => r.data),
  deleteKeyResult: (c, id) => API.delete(`${base(c)}/key-results/${id}`).then((r) => r.data),

  listCheckins: (c, keyResultId) => API.get(`${base(c)}/key-results/${keyResultId}/checkins`).then((r) => r.data),
  createCheckin: (c, keyResultId, body) => API.post(`${base(c)}/key-results/${keyResultId}/checkins`, body).then((r) => r.data),
};

/** The server's message when it sent one, otherwise a fallback. */
export const errorMessage = (err, fallback) => err?.response?.data?.message || fallback;
