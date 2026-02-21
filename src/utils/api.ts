// API client for Go Master backend

const API_BASE = import.meta.env.VITE_API_URL || 'https://go-master-api.boz14676.workers.dev';

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `HTTP ${res.status}`);
  }
  return data as T;
}

// ─── Auth ──────────────────────────────────

export interface ApiUser {
  id: string;
  username: string;
  avatarUrl: string;
  rating: number;
  wins: number;
  losses: number;
  draws: number;
  level: number;
  title: string;
  createdAt: number;
}

export async function apiLogin(username: string): Promise<ApiUser> {
  const res = await request<{ user: ApiUser }>('/api/login', {
    method: 'POST',
    body: JSON.stringify({ username }),
  });
  return res.user;
}

export async function apiGetUser(userId: string): Promise<ApiUser> {
  const res = await request<{ user: ApiUser }>(`/api/user/${userId}`);
  return res.user;
}

// ─── Rooms ─────────────────────────────────

export interface ApiRoom {
  id: string;
  name: string;
  hostId: string;
  hostName: string;
  hostRating: number;
  guestId: string | null;
  guestName: string | null;
  guestRating: number | null;
  boardSize: 9 | 13 | 19;
  timeControl: number;
  status: 'waiting' | 'playing' | 'finished';
  createdAt: number;
}

export async function apiListRooms(): Promise<ApiRoom[]> {
  const res = await request<{ rooms: ApiRoom[] }>('/api/rooms');
  return res.rooms;
}

export async function apiCreateRoom(params: {
  name: string;
  boardSize: number;
  timeControl: number;
  hostId: string;
  hostName: string;
  hostRating: number;
}): Promise<ApiRoom> {
  const res = await request<{ room: ApiRoom }>('/api/rooms', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  return res.room;
}

export async function apiJoinRoom(roomId: string, params: {
  guestId: string;
  guestName: string;
  guestRating: number;
}): Promise<ApiRoom> {
  const res = await request<{ room: ApiRoom }>(`/api/rooms/${roomId}/join`, {
    method: 'POST',
    body: JSON.stringify(params),
  });
  return res.room;
}

export async function apiDeleteRoom(roomId: string): Promise<void> {
  await request(`/api/rooms/${roomId}`, { method: 'DELETE' });
}

// ─── Online ────────────────────────────────

export interface OnlinePlayer {
  id: string;
  username: string;
  rating: number;
  level: number;
  title: string;
}

export async function apiGetOnlinePlayers(): Promise<OnlinePlayer[]> {
  const res = await request<{ players: OnlinePlayer[] }>('/api/online');
  return res.players;
}

export async function apiHeartbeat(user: {
  userId: string;
  username: string;
  rating: number;
  level: number;
  title: string;
}): Promise<void> {
  await request('/api/heartbeat', {
    method: 'POST',
    body: JSON.stringify(user),
  });
}

// ─── Leaderboard ───────────────────────────

export async function apiGetLeaderboard(): Promise<ApiUser[]> {
  const res = await request<{ players: ApiUser[] }>('/api/leaderboard');
  return res.players;
}

// ─── Invitations ────────────────────────────

export interface Invitation {
  id: string;
  fromId: string;
  fromName: string;
  fromRating: number;
  toId: string;
  roomId: string;
  roomName: string;
  boardSize: number;
  timestamp: number;
}

export async function apiSendInvite(params: {
  fromId: string;
  fromName: string;
  fromRating: number;
  toId: string;
  roomId: string;
  roomName: string;
  boardSize: number;
}): Promise<Invitation> {
  const res = await request<{ invitation: Invitation }>('/api/invite', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  return res.invitation;
}

export async function apiGetInvitations(userId: string): Promise<Invitation[]> {
  const res = await request<{ invitations: Invitation[] }>(`/api/invitations/${userId}`);
  return res.invitations;
}

export async function apiDeleteInvitation(userId: string, inviteId: string): Promise<void> {
  await request(`/api/invitations/${userId}/${inviteId}`, { method: 'DELETE' });
}

// ─── WebSocket ─────────────────────────────

const WS_BASE = API_BASE.replace('https://', 'wss://').replace('http://', 'ws://');

export function connectToRoom(
  roomId: string,
  boardSize: number,
  onMessage: (msg: { type: string; payload: Record<string, unknown> }) => void,
  onClose?: () => void,
): WebSocket {
  const ws = new WebSocket(`${WS_BASE}/ws/${roomId}?roomId=${roomId}&boardSize=${boardSize}`);

  ws.addEventListener('message', (event) => {
    try {
      const msg = JSON.parse(event.data);
      onMessage(msg);
    } catch {
      // ignore
    }
  });

  ws.addEventListener('close', () => {
    onClose?.();
  });

  return ws;
}

export function connectToLobby(
  onMessage: (msg: { type: string; payload: Record<string, unknown> }) => void,
  onClose?: () => void,
): WebSocket {
  const ws = new WebSocket(`${WS_BASE}/ws/lobby`);

  ws.addEventListener('message', (event) => {
    try {
      const msg = JSON.parse(event.data);
      onMessage(msg);
    } catch {
      // ignore
    }
  });

  ws.addEventListener('close', () => {
    onClose?.();
  });

  return ws;
}
