const BASE = '/api';

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(body.error || res.statusText);
  }
  return res.json();
}

export const api = {
  // Dashboard
  getDashboard: () => request<any>('/dashboard'),

  // Servers
  getServers: () => request<any[]>('/servers'),
  getServer: (id: number) => request<any>(`/servers/${id}`),
  addServer: (data: { name: string; url: string; use_case?: string; use_case_id?: string; description?: string }) =>
    request<any>('/servers', { method: 'POST', body: JSON.stringify(data) }),
  updateServer: (id: number, data: any) =>
    request<any>(`/servers/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteServer: (id: number) =>
    request<any>(`/servers/${id}`, { method: 'DELETE' }),

  // Health checks
  getHealthHistory: (id: number, limit = 100) =>
    request<any[]>(`/servers/${id}/health?limit=${limit}`),

  // Reports
  getReports: (id: number, period = 'daily', limit = 30) =>
    request<any[]>(`/servers/${id}/reports?period=${period}&limit=${limit}`),

  // Manual check
  triggerCheck: () => request<any>('/check', { method: 'POST' }),
};
