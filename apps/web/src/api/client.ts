import type { ApiError, FriendsResponse, GradeLevel, Lab, LabSubmission, TodayResponse, LeaderboardEntry, MeStats, User } from '../types';

const API_URL = import.meta.env.VITE_API_URL || '';

let accessToken: string | null = localStorage.getItem('cq365_access') || null;
let refreshPromise: Promise<string | null> | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
  if (token) localStorage.setItem('cq365_access', token);
  else localStorage.removeItem('cq365_access');
}

export function getAccessToken() {
  return accessToken;
}

async function refreshAccessToken(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;
  refreshPromise = (async () => {
    try {
      const res = await fetch(`${API_URL}/api/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
      });
      if (!res.ok) {
        setAccessToken(null);
        return null;
      }
      const data = (await res.json()) as { accessToken: string };
      setAccessToken(data.accessToken);
      return data.accessToken;
    } catch {
      setAccessToken(null);
      return null;
    } finally {
      refreshPromise = null;
    }
  })();
  return refreshPromise;
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  retry = true
): Promise<T> {
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string>),
  };
  if (options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (accessToken) {
    headers['Authorization'] = `Bearer ${accessToken}`;
  }

  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (res.status === 401 && retry && !path.includes('/auth/login') && !path.includes('/auth/register')) {
    const newToken = await refreshAccessToken();
    if (newToken) return request<T>(path, options, false);
  }

  if (!res.ok) {
    let err: ApiError = { code: 'UNKNOWN', messageKey: 'error.internal' };
    try {
      const body = await res.json();
      if (body?.error) err = body.error;
    } catch {
      /* ignore */
    }
    const e = new Error(err.messageKey) as Error & { apiError: ApiError; status: number };
    e.apiError = err;
    e.status = res.status;
    throw e;
  }

  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export async function register(email: string, pseudo: string, password: string) {
  const data = await request<{ accessToken: string; user: User }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email, pseudo, password }),
  });
  setAccessToken(data.accessToken);
  return data;
}

export async function login(email: string, password: string) {
  const data = await request<{ accessToken: string; user: User }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  setAccessToken(data.accessToken);
  return data;
}

export async function logout() {
  try {
    await request('/api/auth/logout', { method: 'POST' });
  } finally {
    setAccessToken(null);
  }
}

export async function fetchMe() {
  return request<{ user: User; stats: MeStats }>('/api/me');
}

export async function updateProfile(data: {
  pseudo?: string;
  certificateName?: string;
  emailReminders?: boolean;
  avatarUrl?: string | null;
}) {
  return request<{ user: User }>('/api/me', {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
}

export async function deleteAccount(confirmPseudo: string) {
  return request<void>('/api/me', {
    method: 'DELETE',
    body: JSON.stringify({ confirmPseudo }),
  });
}

export async function fetchGrades() {
  return request<{ grades: GradeLevel[] }>('/api/grades');
}

export async function uploadAvatar(image: Blob) {
  return request<{ avatarUrl: string }>('/api/me/avatar', {
    method: 'PUT',
    headers: { 'Content-Type': image.type },
    body: image,
  });
}

export async function removeAvatar() {
  return request<void>('/api/me/avatar', { method: 'DELETE' });
}

export async function fetchFriends() {
  return request<FriendsResponse>('/api/friends');
}

export async function inviteFriend(pseudo: string) {
  return request<{ status: 'pending' | 'accepted'; user: { pseudo: string } }>('/api/friends', {
    method: 'POST',
    body: JSON.stringify({ pseudo }),
  });
}

export async function acceptFriend(friendshipId: string) {
  return request<{ ok: true }>(`/api/friends/${encodeURIComponent(friendshipId)}/accept`, { method: 'POST' });
}

export async function removeFriend(friendshipId: string) {
  return request<void>(`/api/friends/${encodeURIComponent(friendshipId)}`, { method: 'DELETE' });
}

const contentLang = (lang: string) => (lang === 'fr' ? 'fr' : 'en');

export async function fetchLabs(month: number | undefined, lang: string) {
  const q = new URLSearchParams({ lang: contentLang(lang) });
  if (month) q.set('month', String(month));
  return request<{ labs: Lab[] }>(`/api/labs?${q}`);
}

export async function fetchToday(lang: string) {
  return request<TodayResponse>(`/api/labs/today?lang=${contentLang(lang)}`);
}

export async function fetchLab(id: string, lang: string) {
  return request<{ lab: Lab }>(`/api/labs/${encodeURIComponent(id)}?lang=${contentLang(lang)}`);
}

export async function revealHint(id: string, lang: string) {
  return request<{ hintsUsed: number; hintsTotal: number; hints: string[]; score: number }>(
    `/api/labs/${encodeURIComponent(id)}/hints?lang=${contentLang(lang)}`,
    { method: 'POST' }
  );
}

export async function submitLab(id: string, flag: string) {
  return request<{ submission: LabSubmission }>(`/api/labs/${encodeURIComponent(id)}/submit`, {
    method: 'POST',
    body: JSON.stringify({ flag }),
  });
}

export async function fetchLeaderboard(params: {
  scope: 'month' | 'year' | 'all';
  year?: number;
  month?: number;
  limit?: number;
}) {
  const sp = new URLSearchParams();
  sp.set('scope', params.scope);
  if (params.year) sp.set('year', String(params.year));
  if (params.month) sp.set('month', String(params.month));
  if (params.limit) sp.set('limit', String(params.limit));
  return request<{
    scope: string;
    year?: number;
    month?: number;
    entries: LeaderboardEntry[];
  }>(`/api/leaderboard?${sp}`);
}
