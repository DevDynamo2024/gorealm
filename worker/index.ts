/**
 * Go Master - Cloudflare Worker Backend
 * KV for persistence (users, room listings)
 * Durable Objects for real-time WebSocket game rooms
 */

export interface Env {
  GO_KV: KVNamespace;
  GAME_ROOMS: DurableObjectNamespace;
  LOBBY: DurableObjectNamespace;
}

// ─── Types ──────────────────────────────────────────────

interface User {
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

interface RoomSummary {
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

// ─── Helpers ────────────────────────────────────────────

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

function err(message: string, status = 400): Response {
  return json({ error: message }, status);
}

async function forwardToLobby(request: Request, env: Env): Promise<Response> {
  const doId = env.LOBBY.idFromName('lobby');
  const stub = env.LOBBY.get(doId);
  return stub.fetch(request);
}

function hashUsername(username: string): string {
  let hash = 0;
  for (let i = 0; i < username.length; i++) {
    const c = username.charCodeAt(i);
    hash = ((hash << 5) - hash) + c;
    hash |= 0;
  }
  return 'u_' + Math.abs(hash).toString(36);
}

function calculateLevel(rating: number): number {
  if (rating < 800) return 1;
  if (rating < 1000) return 2;
  if (rating < 1200) return 3;
  if (rating < 1400) return 4;
  if (rating < 1600) return 5;
  if (rating < 1800) return 6;
  if (rating < 2000) return 7;
  if (rating < 2200) return 8;
  if (rating < 2400) return 9;
  return 10;
}

function getTitle(level: number): string {
  const titles: Record<number, string> = {
    1: '入门', 2: '初级', 3: '中级', 4: '上级', 5: '高级',
    6: '业余初段', 7: '业余三段', 8: '业余五段', 9: '业余七段', 10: '职业级',
  };
  return titles[level] || '入门';
}

// ─── Main Worker ────────────────────────────────────────

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    try {
      // Lobby WebSocket -> Durable Object
      if (url.pathname === '/ws/lobby') {
        return forwardToLobby(request, env);
      }

      // WebSocket route -> Durable Object
      if (url.pathname.startsWith('/ws/')) {
        const roomId = url.pathname.replace('/ws/', '').split('/')[0];
        if (!roomId) return err('Missing room ID');
        const doId = env.GAME_ROOMS.idFromName(roomId);
        const stub = env.GAME_ROOMS.get(doId);
        return stub.fetch(request);
      }

      // REST API routes
      const path = url.pathname;
      const method = request.method;

      // ── Auth ──
      if (method === 'POST' && path === '/api/login') {
        return handleLogin(request, env);
      }
      if (method === 'GET' && path.startsWith('/api/user/')) {
        const userId = path.replace('/api/user/', '');
        return handleGetUser(userId, env);
      }

      // ── Rooms ──
      if (method === 'GET' && path === '/api/rooms') {
        return handleListRooms(env);
      }
      if (method === 'POST' && path === '/api/rooms') {
        return handleCreateRoom(request, env);
      }
      if (method === 'POST' && path.match(/^\/api\/rooms\/[^/]+\/join$/)) {
        const roomId = path.split('/')[3];
        return handleJoinRoom(roomId, request, env);
      }
      if (method === 'DELETE' && path.match(/^\/api\/rooms\/[^/]+$/)) {
        const roomId = path.split('/')[3];
        return handleDeleteRoom(roomId, request, env);
      }

      // ── Online players ──
      if (method === 'GET' && path === '/api/online') {
        return forwardToLobby(request, env);
      }
      if (method === 'POST' && path === '/api/heartbeat') {
        return handleHeartbeat(request, env);
      }

      // ── Leaderboard ──
      if (method === 'GET' && path === '/api/leaderboard') {
        return handleLeaderboard(env);
      }

      // ── Invitations ──
      if (method === 'POST' && path === '/api/invite') {
        return forwardToLobby(request, env);
      }
      if (method === 'GET' && path.match(/^\/api\/invitations\/[^/]+$/)) {
        return forwardToLobby(request, env);
      }
      if (method === 'DELETE' && path.match(/^\/api\/invitations\/[^/]+\/[^/]+$/)) {
        return forwardToLobby(request, env);
      }

      return json({ service: 'Go Master API', version: '1.0.0' });
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : 'Unknown error';
      return err('Internal error: ' + message, 500);
    }
  },
};

// ─── API Handlers ───────────────────────────────────────

async function handleLogin(request: Request, env: Env): Promise<Response> {
  const body = await request.json() as { username?: string };
  const username = body.username?.trim();
  if (!username || username.length < 1 || username.length > 20) {
    return err('用户名须为 1-20 个字符');
  }

  const userId = hashUsername(username);

  // Check if user exists
  const existing = await env.GO_KV.get(`user:${userId}`, 'json') as User | null;
  if (existing) {
    // Update last login
    await env.GO_KV.put(`user:${userId}`, JSON.stringify(existing));
    // Track online
    await env.GO_KV.put(`online:${userId}`, JSON.stringify({
      id: userId, username: existing.username, rating: existing.rating,
      level: existing.level, title: existing.title,
    }), { expirationTtl: 120 });
    return json({ user: existing });
  }

  // Create new user
  const rating = 1200;
  const level = calculateLevel(rating);
  const user: User = {
    id: userId,
    username,
    avatarUrl: '', // Generated client-side
    rating,
    wins: 0,
    losses: 0,
    draws: 0,
    level,
    title: getTitle(level),
    createdAt: Date.now(),
  };

  await env.GO_KV.put(`user:${userId}`, JSON.stringify(user));
  // Add to leaderboard index
  await addToLeaderboard(env, user);
  // Track online
  await env.GO_KV.put(`online:${userId}`, JSON.stringify({
    id: userId, username, rating, level, title: user.title,
  }), { expirationTtl: 120 });

  return json({ user });
}

async function handleGetUser(userId: string, env: Env): Promise<Response> {
  const user = await env.GO_KV.get(`user:${userId}`, 'json');
  if (!user) return err('User not found', 404);
  return json({ user });
}

async function handleListRooms(env: Env): Promise<Response> {
  const roomIndex = await env.GO_KV.get('rooms:index', 'json') as string[] | null;
  if (!roomIndex || roomIndex.length === 0) {
    return json({ rooms: [] });
  }

  const rooms: RoomSummary[] = [];
  for (const roomId of roomIndex) {
    const room = await env.GO_KV.get(`room:${roomId}`, 'json') as RoomSummary | null;
    if (room && room.status !== 'finished') {
      rooms.push(room);
    }
  }

  return json({ rooms });
}

async function handleCreateRoom(request: Request, env: Env): Promise<Response> {
  const body = await request.json() as {
    name?: string;
    boardSize?: number;
    timeControl?: number;
    hostId?: string;
    hostName?: string;
    hostRating?: number;
  };

  if (!body.name?.trim()) return err('请输入房间名称');
  if (!body.hostId || !body.hostName) return err('缺少用户信息');

  const boardSize = ([9, 13, 19].includes(body.boardSize || 0) ? body.boardSize : 19) as 9 | 13 | 19;
  const timeControl = Math.max(5, Math.min(60, body.timeControl || 30));

  const roomId = 'r_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);

  const room: RoomSummary = {
    id: roomId,
    name: body.name.trim(),
    hostId: body.hostId,
    hostName: body.hostName,
    hostRating: body.hostRating || 1200,
    guestId: null,
    guestName: null,
    guestRating: null,
    boardSize,
    timeControl,
    status: 'waiting',
    createdAt: Date.now(),
  };

  // Save room
  await env.GO_KV.put(`room:${roomId}`, JSON.stringify(room), { expirationTtl: 7200 }); // 2 hour TTL

  // Update index
  const index = (await env.GO_KV.get('rooms:index', 'json') as string[] | null) || [];
  index.unshift(roomId);
  // Keep only recent 50 rooms
  await env.GO_KV.put('rooms:index', JSON.stringify(index.slice(0, 50)));

  return json({ room });
}

async function handleJoinRoom(roomId: string, request: Request, env: Env): Promise<Response> {
  const body = await request.json() as {
    guestId?: string;
    guestName?: string;
    guestRating?: number;
  };

  if (!body.guestId || !body.guestName) return err('缺少用户信息');

  const room = await env.GO_KV.get(`room:${roomId}`, 'json') as RoomSummary | null;
  if (!room) return err('房间不存在', 404);
  if (room.status !== 'waiting') return err('房间已开始对局');
  if (room.guestId) return err('房间已满');
  if (room.hostId === body.guestId) return err('不能加入自己创建的房间');

  room.guestId = body.guestId;
  room.guestName = body.guestName;
  room.guestRating = body.guestRating || 1200;
  room.status = 'playing';

  await env.GO_KV.put(`room:${roomId}`, JSON.stringify(room), { expirationTtl: 7200 });

  return json({ room });
}

async function handleDeleteRoom(roomId: string, request: Request, env: Env): Promise<Response> {
  await env.GO_KV.delete(`room:${roomId}`);

  // Update index
  const index = (await env.GO_KV.get('rooms:index', 'json') as string[] | null) || [];
  const newIndex = index.filter(id => id !== roomId);
  await env.GO_KV.put('rooms:index', JSON.stringify(newIndex));

  return json({ ok: true });
}

async function handleGetOnlinePlayers(env: Env): Promise<Response> {
  const list = await env.GO_KV.list({ prefix: 'online:' });
  const players = [];
  for (const key of list.keys) {
    const player = await env.GO_KV.get(key.name, 'json');
    if (player) players.push(player);
  }
  return json({ players });
}

async function handleHeartbeat(request: Request, env: Env): Promise<Response> {
  const body = await request.json() as { userId?: string; username?: string; rating?: number; level?: number; title?: string };
  if (!body.userId) return err('Missing userId');
  await env.GO_KV.put(`online:${body.userId}`, JSON.stringify({
    id: body.userId, username: body.username, rating: body.rating,
    level: body.level, title: body.title,
  }), { expirationTtl: 120 });
  return json({ ok: true });
}

async function handleLeaderboard(env: Env): Promise<Response> {
  const lb = (await env.GO_KV.get('leaderboard', 'json') as User[] | null) || [];
  return json({ players: lb });
}

async function addToLeaderboard(env: Env, user: User) {
  const lb = (await env.GO_KV.get('leaderboard', 'json') as User[] | null) || [];
  const existing = lb.findIndex(u => u.id === user.id);
  if (existing >= 0) lb[existing] = user;
  else lb.push(user);
  lb.sort((a, b) => b.rating - a.rating);
  await env.GO_KV.put('leaderboard', JSON.stringify(lb.slice(0, 100)));
}

// ─── Invitations ──────────────────────────────────────

async function handleSendInvite(request: Request, env: Env): Promise<Response> {
  const body = await request.json() as {
    fromId?: string;
    fromName?: string;
    fromRating?: number;
    toId?: string;
    roomId?: string;
    roomName?: string;
    boardSize?: number;
  };
  if (!body.fromId || !body.toId || !body.roomId) return err('缺少参数');

  const inviteId = 'inv_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
  const invitation = {
    id: inviteId,
    fromId: body.fromId,
    fromName: body.fromName || '未知',
    fromRating: body.fromRating || 1200,
    toId: body.toId,
    roomId: body.roomId,
    roomName: body.roomName || '对局房间',
    boardSize: body.boardSize || 19,
    timestamp: Date.now(),
  };

  await env.GO_KV.put(`invitation:${body.toId}:${inviteId}`, JSON.stringify(invitation), { expirationTtl: 300 });
  return json({ invitation });
}

async function handleGetInvitations(userId: string, env: Env): Promise<Response> {
  const list = await env.GO_KV.list({ prefix: `invitation:${userId}:` });
  const invitations = [];
  for (const key of list.keys) {
    const inv = await env.GO_KV.get(key.name, 'json');
    if (inv) invitations.push(inv);
  }
  return json({ invitations });
}

async function handleDeleteInvitation(userId: string, inviteId: string, env: Env): Promise<Response> {
  await env.GO_KV.delete(`invitation:${userId}:${inviteId}`);
  return json({ ok: true });
}

// ─── Durable Object: GameRoom ───────────────────────────

interface PlayerConn {
  ws: WebSocket;
  id: string;
  username: string;
  rating: number;
}

interface GameRoomState {
  board: number[][];
  size: number;
  currentPlayer: 1 | 2; // 1=Black, 2=White
  moves: Array<{ row: number; col: number; stone: number; captured: Array<{ row: number; col: number }> } | null>;
  capturedByBlack: number;
  capturedByWhite: number;
  koPoint: { row: number; col: number } | null;
  consecutivePasses: number;
  isGameOver: boolean;
  winner: number | null;
  blackPlayer: { id: string; username: string; rating: number } | null;
  whitePlayer: { id: string; username: string; rating: number } | null;
}

export class GameRoom {
  private state: DurableObjectState;
  private env: Env;
  private players: Map<WebSocket, PlayerConn> = new Map();
  private spectators: Map<WebSocket, PlayerConn> = new Map();
  private gameState: GameRoomState | null = null;
  private roomId: string = '';
  private boardSize: number = 19;

  constructor(state: DurableObjectState, env: Env) {
    this.state = state;
    this.env = env;
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const upgradeHeader = request.headers.get('Upgrade');

    if (upgradeHeader !== 'websocket') {
      return new Response('Expected WebSocket', { status: 426 });
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    // Extract params from URL
    this.roomId = url.searchParams.get('roomId') || '';
    this.boardSize = parseInt(url.searchParams.get('boardSize') || '19');

    this.handleSession(server);

    return new Response(null, {
      status: 101,
      webSocket: client,
      headers: CORS_HEADERS,
    });
  }

  private handleSession(ws: WebSocket) {
    ws.accept();

    ws.addEventListener('message', (event) => {
      try {
        const msg = JSON.parse(event.data as string);
        this.handleMessage(ws, msg);
      } catch {
        ws.send(JSON.stringify({ type: 'error', payload: { message: 'Invalid message' } }));
      }
    });

    ws.addEventListener('close', () => {
      const player = this.players.get(ws);
      if (player) {
        this.players.delete(ws);
        this.broadcast({ type: 'player_left', payload: { id: player.id, username: player.username } });
      }
      this.spectators.delete(ws);
    });

    ws.addEventListener('error', () => {
      this.players.delete(ws);
      this.spectators.delete(ws);
    });
  }

  private sendState(ws: WebSocket) {
    const playerArr = Array.from(this.players.values());
    const gameStarted = !!(this.gameState?.blackPlayer && this.gameState?.whitePlayer);
    ws.send(JSON.stringify({
      type: 'state',
      payload: {
        gameState: this.gameState,
        players: playerArr.map(p => ({ id: p.id, username: p.username, rating: p.rating })),
        spectatorCount: this.spectators.size,
        gameStarted,
      },
    }));
  }

  private handleMessage(ws: WebSocket, msg: { type: string; payload: Record<string, unknown> }) {
    switch (msg.type) {
      case 'join': {
        const { id, username, rating, role } = msg.payload as { id: string; username: string; rating: number; role: string };
        const conn: PlayerConn = { ws, id, username, rating };

        // Clean up any existing connection for this player (reconnection)
        for (const [existingWs, existingConn] of this.players) {
          if (existingConn.id === id && existingWs !== ws) {
            this.players.delete(existingWs);
            try { existingWs.close(1000, 'reconnected'); } catch { /* ignore */ }
          }
        }
        for (const [existingWs, existingConn] of this.spectators) {
          if (existingConn.id === id && existingWs !== ws) {
            this.spectators.delete(existingWs);
            try { existingWs.close(1000, 'reconnected'); } catch { /* ignore */ }
          }
        }

        if (role === 'spectator') {
          this.spectators.set(ws, conn);
        } else {
          this.players.set(ws, conn);
        }

        // Init game state if needed
        if (!this.gameState) {
          this.gameState = this.createGameState(this.boardSize);
        }

        // Assign players to roles
        const playerArr = Array.from(this.players.values());
        if (playerArr.length >= 1 && !this.gameState.blackPlayer) {
          this.gameState.blackPlayer = { id: playerArr[0].id, username: playerArr[0].username, rating: playerArr[0].rating };
        }

        const wasWaiting = !this.gameState.whitePlayer;
        if (playerArr.length >= 2 && !this.gameState.whitePlayer) {
          this.gameState.whitePlayer = { id: playerArr[1].id, username: playerArr[1].username, rating: playerArr[1].rating };
        }

        const gameStarted = !!(this.gameState.blackPlayer && this.gameState.whitePlayer);

        // Send current state to the joining player
        this.sendState(ws);

        // Notify others about the new player
        this.broadcast({
          type: 'player_joined',
          payload: { id, username, rating, playerCount: this.players.size },
        }, ws);

        // If game just became ready (2nd player joined), send game_start to ALL players individually
        if (gameStarted && wasWaiting) {
          for (const [pws] of this.players) {
            try {
              pws.send(JSON.stringify({
                type: 'game_start',
                payload: { gameState: this.gameState },
              }));
            } catch { /* closed */ }
          }
          for (const [sws] of this.spectators) {
            try {
              sws.send(JSON.stringify({
                type: 'game_start',
                payload: { gameState: this.gameState },
              }));
            } catch { /* closed */ }
          }
        }
        break;
      }

      case 'sync': {
        // Client requesting current state (used for periodic sync)
        this.sendState(ws);
        break;
      }

      case 'move': {
        const { row, col, stone } = msg.payload as { row: number; col: number; stone: number };
        if (!this.gameState || this.gameState.isGameOver) return;

        // Validate it's the right player's turn
        const player = this.players.get(ws);
        if (!player) return;

        const isBlack = this.gameState.blackPlayer?.id === player.id;
        const isWhite = this.gameState.whitePlayer?.id === player.id;
        if (this.gameState.currentPlayer === 1 && !isBlack) return;
        if (this.gameState.currentPlayer === 2 && !isWhite) return;

        // Apply move on server (basic validation)
        if (row < 0 || row >= this.gameState.size || col < 0 || col >= this.gameState.size) return;
        if (this.gameState.board[row][col] !== 0) return;

        this.gameState.board[row][col] = stone;
        // Capture logic
        const captured = this.processCaptures(row, col, stone);
        this.gameState.moves.push({ row, col, stone, captured });

        if (stone === 1) this.gameState.capturedByBlack += captured.length;
        else this.gameState.capturedByWhite += captured.length;

        // Ko detection
        this.gameState.koPoint = null;
        if (captured.length === 1) {
          const group = this.getGroup(row, col, this.gameState.board);
          const liberties = this.getLiberties(group, this.gameState.board);
          if (group.length === 1 && liberties.length === 1) {
            this.gameState.koPoint = captured[0];
          }
        }

        this.gameState.currentPlayer = this.gameState.currentPlayer === 1 ? 2 : 1;
        this.gameState.consecutivePasses = 0;

        this.broadcast({
          type: 'move',
          payload: { row, col, stone, captured, gameState: this.gameState },
        });
        break;
      }

      case 'pass': {
        if (!this.gameState || this.gameState.isGameOver) return;
        const player = this.players.get(ws);
        if (!player) return;

        this.gameState.consecutivePasses++;
        this.gameState.koPoint = null;
        this.gameState.moves.push(null);

        if (this.gameState.consecutivePasses >= 2) {
          this.gameState.isGameOver = true;
          // Simple scoring
          this.gameState.winner = this.gameState.capturedByBlack > this.gameState.capturedByWhite + 6.5 ? 1 : 2;
        } else {
          this.gameState.currentPlayer = this.gameState.currentPlayer === 1 ? 2 : 1;
        }

        this.broadcast({
          type: 'pass',
          payload: { gameState: this.gameState },
        });
        break;
      }

      case 'resign': {
        if (!this.gameState || this.gameState.isGameOver) return;
        const player = this.players.get(ws);
        if (!player) return;

        this.gameState.isGameOver = true;
        const isBlack = this.gameState.blackPlayer?.id === player.id;
        this.gameState.winner = isBlack ? 2 : 1;

        this.broadcast({
          type: 'resign',
          payload: { playerId: player.id, gameState: this.gameState },
        });
        break;
      }

      case 'chat': {
        const player = this.players.get(ws) || this.spectators.get(ws);
        if (!player) return;
        this.broadcast({
          type: 'chat',
          payload: {
            sender: player.username,
            senderId: player.id,
            content: (msg.payload.content as string || '').slice(0, 200),
            timestamp: Date.now(),
          },
        });
        break;
      }
    }
  }

  private createGameState(size: number): GameRoomState {
    return {
      board: Array.from({ length: size }, () => Array(size).fill(0)),
      size,
      currentPlayer: 1,
      moves: [],
      capturedByBlack: 0,
      capturedByWhite: 0,
      koPoint: null,
      consecutivePasses: 0,
      isGameOver: false,
      winner: null,
      blackPlayer: null,
      whitePlayer: null,
    };
  }

  private processCaptures(row: number, col: number, stone: number): Array<{ row: number; col: number }> {
    const board = this.gameState!.board;
    const opponent = stone === 1 ? 2 : 1;
    const captured: Array<{ row: number; col: number }> = [];
    const neighbors = this.getNeighbors(row, col, board.length);

    for (const n of neighbors) {
      if (board[n.row][n.col] === opponent) {
        const group = this.getGroup(n.row, n.col, board);
        const liberties = this.getLiberties(group, board);
        if (liberties.length === 0) {
          for (const pos of group) {
            board[pos.row][pos.col] = 0;
            captured.push(pos);
          }
        }
      }
    }

    return captured;
  }

  private getNeighbors(row: number, col: number, size: number): Array<{ row: number; col: number }> {
    const n: Array<{ row: number; col: number }> = [];
    if (row > 0) n.push({ row: row - 1, col });
    if (row < size - 1) n.push({ row: row + 1, col });
    if (col > 0) n.push({ row, col: col - 1 });
    if (col < size - 1) n.push({ row, col: col + 1 });
    return n;
  }

  private getGroup(row: number, col: number, board: number[][]): Array<{ row: number; col: number }> {
    const color = board[row][col];
    if (color === 0) return [];
    const group: Array<{ row: number; col: number }> = [];
    const visited = new Set<string>();
    const stack = [{ row, col }];
    while (stack.length > 0) {
      const pos = stack.pop()!;
      const key = `${pos.row},${pos.col}`;
      if (visited.has(key)) continue;
      if (board[pos.row][pos.col] !== color) continue;
      visited.add(key);
      group.push(pos);
      for (const n of this.getNeighbors(pos.row, pos.col, board.length)) {
        if (!visited.has(`${n.row},${n.col}`)) stack.push(n);
      }
    }
    return group;
  }

  private getLiberties(group: Array<{ row: number; col: number }>, board: number[][]): Array<{ row: number; col: number }> {
    const liberties: Array<{ row: number; col: number }> = [];
    const seen = new Set<string>();
    for (const pos of group) {
      for (const n of this.getNeighbors(pos.row, pos.col, board.length)) {
        const key = `${n.row},${n.col}`;
        if (!seen.has(key) && board[n.row][n.col] === 0) {
          seen.add(key);
          liberties.push(n);
        }
      }
    }
    return liberties;
  }

  private broadcast(msg: { type: string; payload: unknown }, exclude?: WebSocket) {
    const data = JSON.stringify(msg);
    const allConns = [...this.players, ...this.spectators];
    for (const [ws] of allConns) {
      if (ws === exclude) continue;
      try { ws.send(data); } catch { /* closed */ }
    }
  }
}

// ─── Durable Object: LobbyHub (online + invitations) ────────────────

interface LobbyPlayer {
  id: string;
  username: string;
  rating: number;
  level: number;
  title: string;
  connectedAt: number;
}

interface LobbyInvitation {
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

const INVITATION_TTL_MS = 5 * 60 * 1000;

export class LobbyHub {
  private state: DurableObjectState;
  private env: Env;
  private conns: Map<WebSocket, LobbyPlayer> = new Map();
  private wsByUserId: Map<string, WebSocket> = new Map();

  constructor(state: DurableObjectState, env: Env) {
    this.state = state;
    this.env = env;
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const upgradeHeader = request.headers.get('Upgrade');

    if (upgradeHeader === 'websocket') {
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      this.handleSession(server);
      return new Response(null, {
        status: 101,
        webSocket: client,
        headers: CORS_HEADERS,
      });
    }

    const path = url.pathname;
    const method = request.method;

    if (method === 'GET' && path === '/api/online') {
      return json({ players: this.getOnlinePlayers() });
    }

    if (method === 'POST' && path === '/api/invite') {
      const body = await request.json() as {
        fromId?: string;
        fromName?: string;
        fromRating?: number;
        toId?: string;
        roomId?: string;
        roomName?: string;
        boardSize?: number;
      };
      if (!body.fromId || !body.toId || !body.roomId) return err('缺少参数');

      const inviteId = 'inv_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
      const invitation: LobbyInvitation = {
        id: inviteId,
        fromId: body.fromId,
        fromName: body.fromName || '未知',
        fromRating: body.fromRating || 1200,
        toId: body.toId,
        roomId: body.roomId,
        roomName: body.roomName || '对局房间',
        boardSize: body.boardSize || 19,
        timestamp: Date.now(),
      };

      await this.state.storage.put(this.inviteKey(invitation.toId, invitation.id), invitation);

      const targetWs = this.wsByUserId.get(invitation.toId);
      if (targetWs) {
        try {
          targetWs.send(JSON.stringify({ type: 'invitation', payload: { invitation } }));
        } catch { /* closed */ }
      }

      return json({ invitation });
    }

    if (method === 'GET' && path.match(/^\/api\/invitations\/[^/]+$/)) {
      const userId = path.split('/')[3];
      const invitations = await this.getInvitations(userId);
      return json({ invitations });
    }

    if (method === 'DELETE' && path.match(/^\/api\/invitations\/[^/]+\/[^/]+$/)) {
      const parts = path.split('/');
      const userId = parts[3];
      const inviteId = parts[4];
      await this.state.storage.delete(this.inviteKey(userId, inviteId));
      return json({ ok: true });
    }

    return err('Not found', 404);
  }

  private inviteKey(userId: string, inviteId: string) {
    return `inv:${userId}:${inviteId}`;
  }

  private handleSession(ws: WebSocket) {
    ws.accept();

    ws.addEventListener('message', (event) => {
      try {
        const msg = JSON.parse(event.data as string) as { type: string; payload?: Record<string, unknown> };
        void this.handleWsMessage(ws, msg);
      } catch {
        try { ws.send(JSON.stringify({ type: 'error', payload: { message: 'Invalid message' } })); } catch { /* closed */ }
      }
    });

    ws.addEventListener('close', () => {
      const user = this.conns.get(ws);
      if (user) {
        this.conns.delete(ws);
        const currentWs = this.wsByUserId.get(user.id);
        if (currentWs === ws) this.wsByUserId.delete(user.id);
        this.broadcastOnlineUpdate();
      }
    });

    ws.addEventListener('error', () => {
      const user = this.conns.get(ws);
      if (user) {
        this.conns.delete(ws);
        const currentWs = this.wsByUserId.get(user.id);
        if (currentWs === ws) this.wsByUserId.delete(user.id);
        this.broadcastOnlineUpdate();
      }
    });
  }

  private async handleWsMessage(ws: WebSocket, msg: { type: string; payload?: Record<string, unknown> }) {
    if (msg.type !== 'lobby_join') return;

    const p = msg.payload as Partial<LobbyPlayer> & { id?: string; username?: string; rating?: number; level?: number; title?: string };
    const id = typeof p.id === 'string' ? p.id : '';
    const username = typeof p.username === 'string' ? p.username : '';
    if (!id || !username) return;

    const player: LobbyPlayer = {
      id,
      username,
      rating: typeof p.rating === 'number' ? p.rating : 1200,
      level: typeof p.level === 'number' ? p.level : 1,
      title: typeof p.title === 'string' ? p.title : '',
      connectedAt: Date.now(),
    };

    // Ensure a single active connection per userId (refresh/reconnect)
    const existingWs = this.wsByUserId.get(id);
    if (existingWs && existingWs !== ws) {
      this.conns.delete(existingWs);
      this.wsByUserId.delete(id);
      try { existingWs.close(1000, 'reconnected'); } catch { /* ignore */ }
    }

    this.conns.set(ws, player);
    this.wsByUserId.set(id, ws);

    const invitations = await this.getInvitations(id);
    try {
      ws.send(JSON.stringify({
        type: 'lobby_state',
        payload: {
          onlinePlayers: this.getOnlinePlayers(),
          invitations,
        },
      }));
    } catch { /* closed */ }

    this.broadcastOnlineUpdate();
  }

  private getOnlinePlayers(): Array<Pick<LobbyPlayer, 'id' | 'username' | 'rating' | 'level' | 'title'>> {
    const byId = new Map<string, LobbyPlayer>();
    for (const player of this.conns.values()) {
      const existing = byId.get(player.id);
      if (!existing || existing.connectedAt < player.connectedAt) {
        byId.set(player.id, player);
      }
    }
    return Array.from(byId.values()).map(p => ({
      id: p.id,
      username: p.username,
      rating: p.rating,
      level: p.level,
      title: p.title,
    }));
  }

  private async getInvitations(userId: string): Promise<LobbyInvitation[]> {
    const prefix = `inv:${userId}:`;
    const now = Date.now();
    const list = await this.state.storage.list({ prefix });

    const invitations: LobbyInvitation[] = [];
    const expiredKeys: string[] = [];
    for (const [key, value] of list) {
      const inv = value as LobbyInvitation;
      if (!inv || typeof inv.timestamp !== 'number') continue;
      if (now - inv.timestamp > INVITATION_TTL_MS) {
        expiredKeys.push(key);
        continue;
      }
      invitations.push(inv);
    }

    if (expiredKeys.length > 0) {
      await this.state.storage.delete(expiredKeys);
    }

    invitations.sort((a, b) => b.timestamp - a.timestamp);
    return invitations;
  }

  private broadcastOnlineUpdate() {
    this.broadcast({
      type: 'online_update',
      payload: { onlinePlayers: this.getOnlinePlayers() },
    });
  }

  private broadcast(msg: { type: string; payload: unknown }, exclude?: WebSocket) {
    const data = JSON.stringify(msg);
    for (const ws of this.conns.keys()) {
      if (ws === exclude) continue;
      try { ws.send(data); } catch { /* closed */ }
    }
  }
}
