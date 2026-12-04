async function request(path, { method = 'GET', json, body } = {}) {
  let response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: { 'X-Requested-With': 'fetch', ...(json && { 'Content-Type': 'application/json' }) },
      body: json ? JSON.stringify(json) : body,
    });
  } catch {
    throw new Error('Cannot reach the server. Check your connection.');
  }
  const data = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(data?.error ?? `Request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }
  return data;
}

export const api = {
  users: () => request('/users'),
  me: () => request('/session'),
  signIn: (email) => request('/session', { method: 'POST', json: { email } }),
  signOut: () => request('/session', { method: 'DELETE' }),
  list: () => request('/documents'),
  get: (id) => request(`/documents/${id}`),
  create: (json = {}) => request('/documents', { method: 'POST', json }),
  update: (id, json) => request(`/documents/${id}`, { method: 'PATCH', json }),
  remove: (id) => request(`/documents/${id}`, { method: 'DELETE' }),
  importFile: (file) => request(`/import?filename=${encodeURIComponent(file.name)}`, { method: 'POST', body: file }),
  shares: (id) => request(`/documents/${id}/shares`),
  share: (id, json) => request(`/documents/${id}/shares`, { method: 'POST', json }),
  revoke: (id, userId) => request(`/documents/${id}/shares/${userId}`, { method: 'DELETE' }),
};

// Saves still in flight, so the document list does not load stale data.
const pending = new Set();
export const track = (promise) => {
  pending.add(promise);
  promise.finally(() => pending.delete(promise));
  return promise;
};
export const settled = () => Promise.allSettled([...pending]);
