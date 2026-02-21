import { useEffect, useRef } from 'react';
import { useStore } from '../store/gameStore';
import { connectToLobby, type Invitation, type OnlinePlayer } from '../utils/api';

export default function LobbyRealtime() {
  const {
    isLoggedIn,
    currentUser,
    setOnlinePlayers,
    setInvitations,
    addInvitation,
    setConnected,
  } = useStore();

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const reconnectAttemptsRef = useRef(0);

  useEffect(() => {
    if (!isLoggedIn || !currentUser) return;

    let cancelled = false;

    const clearReconnectTimer = () => {
      if (reconnectTimerRef.current !== null) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
    };

    const scheduleReconnect = () => {
      if (cancelled) return;
      if (reconnectTimerRef.current !== null) return;
      const attempt = reconnectAttemptsRef.current++;
      const delay = Math.min(10000, 800 * Math.pow(2, attempt));
      reconnectTimerRef.current = window.setTimeout(() => {
        reconnectTimerRef.current = null;
        connect();
      }, delay);
    };

    const handleMessage = (msg: { type: string; payload: Record<string, unknown> }) => {
      switch (msg.type) {
        case 'lobby_state': {
          const p = msg.payload as { onlinePlayers?: OnlinePlayer[]; invitations?: Invitation[] };
          if (p.onlinePlayers) setOnlinePlayers(p.onlinePlayers);
          if (p.invitations) setInvitations(p.invitations);
          break;
        }
        case 'online_update': {
          const p = msg.payload as { onlinePlayers?: OnlinePlayer[] };
          if (p.onlinePlayers) setOnlinePlayers(p.onlinePlayers);
          break;
        }
        case 'invitation': {
          const p = msg.payload as { invitation?: Invitation };
          if (p.invitation) addInvitation(p.invitation);
          break;
        }
      }
    };

    const connect = () => {
      if (cancelled) return;

      try { wsRef.current?.close(); } catch { /* ignore */ }

      const ws = connectToLobby(handleMessage, () => {
        setConnected(false);
        scheduleReconnect();
      });
      wsRef.current = ws;

      ws.addEventListener('open', () => {
        clearReconnectTimer();
        reconnectAttemptsRef.current = 0;
        setConnected(true);
        ws.send(JSON.stringify({
          type: 'lobby_join',
          payload: {
            id: currentUser.id,
            username: currentUser.username,
            rating: currentUser.rating,
            level: currentUser.level,
            title: currentUser.title,
          },
        }));
      });

      ws.addEventListener('close', () => {
        setConnected(false);
        scheduleReconnect();
      });

      ws.addEventListener('error', () => {
        // close handler will schedule reconnect
      });
    };

    connect();

    return () => {
      cancelled = true;
      clearReconnectTimer();
      setConnected(false);
      try { wsRef.current?.close(); } catch { /* ignore */ }
      wsRef.current = null;
    };
  }, [isLoggedIn, currentUser, setOnlinePlayers, setInvitations, addInvitation, setConnected]);

  return null;
}

