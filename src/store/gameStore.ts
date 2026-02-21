import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { GoGame, Stone, type GameState, type Move } from '../engine/GoGame';
import { getAvatarUrl } from '../utils/avatars';
import { apiLogin, apiHeartbeat, type Invitation, type OnlinePlayer } from '../utils/api';

export interface Player {
  id: string;
  username: string;
  avatarUrl: string;
  rating: number;
  wins: number;
  losses: number;
  draws: number;
  level: number;
  title: string;
}

export interface ChatMessage {
  id: string;
  sender: string;
  senderAvatar: string;
  content: string;
  timestamp: number;
  type: 'chat' | 'system';
}

export interface GameRoom {
  id: string;
  name: string;
  host: Player;
  guest: Player | null;
  boardSize: 9 | 13 | 19;
  timeControl: number;
  status: 'waiting' | 'playing' | 'finished';
  spectators: Player[];
}

interface UserState {
  currentUser: Player | null;
  isLoggedIn: boolean;
}

interface GamePlayState {
  game: GoGame | null;
  gameState: GameState | null;
  selectedSize: 9 | 13 | 19;
  gameMode: 'local' | 'online' | 'ai';
  playerColor: Stone;
  timeControl: number;
  blackTime: number;
  whiteTime: number;
  lastMovePosition: { row: number; col: number } | null;
  // Online game specific
  onlineRoomId: string | null;
  onlineBoardSize: 9 | 13 | 19;
  onlineRole: 'black' | 'white' | 'spectator' | null;
  opponentName: string | null;
  waitingForOpponent: boolean;
}

interface OnlineState {
  currentRoom: GameRoom | null;
  availableRooms: GameRoom[];
  chatMessages: ChatMessage[];
  onlinePlayers: OnlinePlayer[];
  invitations: Invitation[];
  friends: Player[];
  isConnected: boolean;
}

interface UIState {
  showChat: boolean;
  showSettings: boolean;
  currentPage: 'login' | 'lobby' | 'game' | 'onlineGame' | 'profile';
  theme: 'classic' | 'dark' | 'sakura';
  musicVolume: number;
  sfxVolume: number;
  musicEnabled: boolean;
  sfxEnabled: boolean;
  showCoordinates: boolean;
  boardTheme: 'wood' | 'dark' | 'jade';
}

type AppState = UserState & GamePlayState & OnlineState & UIState & {
  login: (username: string) => Promise<void>;
  logout: () => void;

  newGame: (size?: 9 | 13 | 19) => void;
  placeStone: (row: number, col: number) => Move | null;
  pass: () => void;
  resign: () => void;
  setSelectedSize: (size: 9 | 13 | 19) => void;
  setGameMode: (mode: 'local' | 'online' | 'ai') => void;
  setPlayerColor: (color: Stone) => void;

  // Online game actions
  enterOnlineGame: (roomId: string, boardSize: 9 | 13 | 19, role: 'black' | 'white' | 'spectator') => void;
  setOnlineGameState: (state: GameState) => void;
  setOpponentName: (name: string | null) => void;
  setWaitingForOpponent: (waiting: boolean) => void;
  setOnlineRole: (role: 'black' | 'white' | 'spectator' | null) => void;
  setLastMovePosition: (pos: { row: number; col: number } | null) => void;

  setCurrentRoom: (room: GameRoom | null) => void;
  addChatMessage: (msg: ChatMessage) => void;
  setAvailableRooms: (rooms: GameRoom[]) => void;
  setOnlinePlayers: (players: OnlinePlayer[]) => void;
  setInvitations: (invitations: Invitation[]) => void;
  addInvitation: (inv: Invitation) => void;
  removeInvitation: (inviteId: string) => void;
  addFriend: (player: Player) => void;
  removeFriend: (playerId: string) => void;
  setConnected: (connected: boolean) => void;

  setShowChat: (show: boolean) => void;
  setCurrentPage: (page: 'login' | 'lobby' | 'game' | 'onlineGame' | 'profile') => void;
  setTheme: (theme: 'classic' | 'dark' | 'sakura') => void;
  setMusicVolume: (vol: number) => void;
  setSfxVolume: (vol: number) => void;
  setMusicEnabled: (enabled: boolean) => void;
  setSfxEnabled: (enabled: boolean) => void;
  setBoardTheme: (theme: 'wood' | 'dark' | 'jade') => void;
};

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
  const titles = [
    '入门', '初级', '中级', '上级', '高级',
    '业余初段', '业余三段', '业余五段', '业余七段', '职业级'
  ];
  return titles[level - 1] || '入门';
}

export const useStore = create<AppState>()(
  persist(
    (set, get) => ({
      currentUser: null,
      isLoggedIn: false,

      game: null,
      gameState: null,
      selectedSize: 19,
      gameMode: 'local',
      playerColor: Stone.Black,
      timeControl: 30,
      blackTime: 30 * 60,
      whiteTime: 30 * 60,
      lastMovePosition: null,
      onlineRoomId: null,
      onlineBoardSize: 19,
      onlineRole: null,
      opponentName: null,
      waitingForOpponent: false,

      currentRoom: null,
      availableRooms: [],
      chatMessages: [],
      onlinePlayers: [],
      invitations: [],
      friends: [],
      isConnected: false,

      showChat: false,
      showSettings: false,
      currentPage: 'login',
      theme: 'classic',
      musicVolume: 0.3,
      sfxVolume: 0.5,
      musicEnabled: true,
      sfxEnabled: true,
      showCoordinates: true,
      boardTheme: 'wood',

      login: async (username: string) => {
        try {
          const apiUser = await apiLogin(username);
          const player: Player = {
            id: apiUser.id,
            username: apiUser.username,
            avatarUrl: getAvatarUrl(username),
            rating: apiUser.rating,
            wins: apiUser.wins,
            losses: apiUser.losses,
            draws: apiUser.draws,
            level: apiUser.level,
            title: apiUser.title,
          };
          set({ currentUser: player, isLoggedIn: true, currentPage: 'lobby' });
          const hb = () => {
            const u = get().currentUser;
            if (u) apiHeartbeat({ userId: u.id, username: u.username, rating: u.rating, level: u.level, title: u.title }).catch(() => {});
          };
          hb();
          setInterval(hb, 60000);
        } catch {
          const id = `local_${Date.now().toString(36)}`;
          const rating = 1200;
          const level = calculateLevel(rating);
          const player: Player = {
            id,
            username,
            avatarUrl: getAvatarUrl(username),
            rating,
            wins: 0, losses: 0, draws: 0,
            level,
            title: getTitle(level),
          };
          set({ currentUser: player, isLoggedIn: true, currentPage: 'lobby' });
        }
      },

      logout: () => {
        set({ currentUser: null, isLoggedIn: false, currentPage: 'login', onlinePlayers: [], invitations: [], isConnected: false });
      },

      newGame: (size?: 9 | 13 | 19) => {
        const boardSize = size || get().selectedSize;
        const game = new GoGame(boardSize);
        set({
          game,
          gameState: game.getState(),
          currentPage: 'game',
          lastMovePosition: null,
          blackTime: get().timeControl * 60,
          whiteTime: get().timeControl * 60,
          gameMode: 'local',
          onlineRoomId: null,
          onlineRole: null,
        });
      },

      placeStone: (row: number, col: number) => {
        const { game } = get();
        if (!game) return null;
        const move = game.placeStone(row, col);
        if (move) {
          set({
            gameState: game.getState(),
            lastMovePosition: move.position,
          });
        }
        return move;
      },

      pass: () => {
        const { game } = get();
        if (!game) return;
        game.pass();
        set({ gameState: game.getState(), lastMovePosition: null });
      },

      resign: () => {
        const { game } = get();
        if (!game) return;
        game.resign();
        set({ gameState: game.getState() });
      },

      setSelectedSize: (size) => set({ selectedSize: size }),
      setGameMode: (mode) => set({ gameMode: mode }),
      setPlayerColor: (color) => set({ playerColor: color }),

      // Online game
      enterOnlineGame: (roomId, boardSize, role) => {
        const game = new GoGame(boardSize);
        set({
          game,
          gameState: game.getState(),
          currentPage: 'onlineGame',
          gameMode: 'online',
          onlineRoomId: roomId,
          onlineBoardSize: boardSize,
          onlineRole: role,
          lastMovePosition: null,
          waitingForOpponent: true,
          opponentName: null,
          chatMessages: [],
        });
      },
      setOnlineGameState: (state) => set({ gameState: state }),
      setOpponentName: (name) => set({ opponentName: name }),
      setWaitingForOpponent: (waiting) => set({ waitingForOpponent: waiting }),
      setOnlineRole: (role) => set({ onlineRole: role }),
      setLastMovePosition: (pos) => set({ lastMovePosition: pos }),

      setCurrentRoom: (room) => set({ currentRoom: room }),
      addChatMessage: (msg) => set((s) => ({ chatMessages: [...s.chatMessages.slice(-100), msg] })),
      setAvailableRooms: (rooms) => set({ availableRooms: rooms }),
      setOnlinePlayers: (players) => set({ onlinePlayers: players }),
      setInvitations: (invitations) => set({ invitations }),
      addInvitation: (inv) => set((s) => {
        if (s.invitations.some(i => i.id === inv.id)) return s;
        return { invitations: [inv, ...s.invitations].slice(0, 20) };
      }),
      removeInvitation: (inviteId) => set((s) => ({
        invitations: s.invitations.filter(i => i.id !== inviteId),
      })),
      addFriend: (player) => set((s) => {
        if (s.friends.find(f => f.id === player.id)) return s;
        return { friends: [...s.friends, player] };
      }),
      removeFriend: (playerId) => set((s) => ({
        friends: s.friends.filter(f => f.id !== playerId),
      })),
      setConnected: (connected) => set({ isConnected: connected }),

      setShowChat: (show) => set({ showChat: show }),
      setCurrentPage: (page) => set({ currentPage: page }),
      setTheme: (theme) => set({ theme }),
      setMusicVolume: (vol) => set({ musicVolume: vol }),
      setSfxVolume: (vol) => set({ sfxVolume: vol }),
      setMusicEnabled: (enabled) => set({ musicEnabled: enabled }),
      setSfxEnabled: (enabled) => set({ sfxEnabled: enabled }),
      setBoardTheme: (theme) => set({ boardTheme: theme }),
    }),
    {
      name: 'go-game-storage',
      partialize: (state) => ({
        currentUser: state.currentUser,
        isLoggedIn: state.isLoggedIn,
        theme: state.theme,
        musicVolume: state.musicVolume,
        sfxVolume: state.sfxVolume,
        musicEnabled: state.musicEnabled,
        sfxEnabled: state.sfxEnabled,
        boardTheme: state.boardTheme,
        friends: state.friends,
        selectedSize: state.selectedSize,
      }),
    }
  )
);
