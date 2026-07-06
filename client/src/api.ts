const API_BASE = '/api';

function getToken(): string | null {
  return localStorage.getItem('token');
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Request failed');
  }
  return data as T;
}

export const api = {
  register: (username: string, email: string, password: string) =>
    request<{ user: { id: string; username: string; email: string }; token: string }>(
      '/auth/register',
      { method: 'POST', body: JSON.stringify({ username, email, password }) }
    ),

  login: (email: string, password: string) =>
    request<{ user: { id: string; username: string; email: string }; token: string }>(
      '/auth/login',
      { method: 'POST', body: JSON.stringify({ email, password }) }
    ),

  me: () => request<{ id: string; username: string; email: string }>('/auth/me'),

  getRooms: () => request<import('./types').Room[]>('/rooms'),

  createRoom: (name: string) =>
    request<import('./types').Room>('/rooms', {
      method: 'POST',
      body: JSON.stringify({ name }),
    }),

  getRoom: (id: string) => request<import('./types').Room>(`/rooms/${id}`),
};

export function getSocketUrl(): string {
  if (import.meta.env.VITE_SOCKET_URL) {
    return import.meta.env.VITE_SOCKET_URL;
  }
  return `${window.location.protocol}//${window.location.hostname}:3001`;
}
