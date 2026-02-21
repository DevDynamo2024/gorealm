import { useEffect, useRef, useCallback, useState } from 'react';
import GoBoard from '../components/GoBoard';
import ChatPanel from '../components/ChatPanel';
import { useStore } from '../store/gameStore';
import { Stone, GoGame } from '../engine/GoGame';
import { connectToRoom } from '../utils/api';
import { playUISound } from '../utils/audio';

export default function OnlineGamePage() {
  const {
    gameState, currentUser, onlineRoomId, onlineBoardSize, onlineRole,
    opponentName, waitingForOpponent, sfxEnabled, showChat, setShowChat,
    setCurrentPage, setOnlineGameState, setOpponentName, setWaitingForOpponent,
    setOnlineRole, setLastMovePosition, addChatMessage,
  } = useStore();

  const wsRef = useRef<WebSocket | null>(null);
  const gameRef = useRef<GoGame | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<'connecting' | 'connected' | 'disconnected'>('connecting');

  // Initialize game engine
  useEffect(() => {
    if (!gameRef.current) {
      gameRef.current = new GoGame(onlineBoardSize);
      setOnlineGameState(gameRef.current.getState());
    }
  }, [onlineBoardSize, setOnlineGameState]);

  // Use ref for opponentName to avoid stale closures
  const opponentNameRef = useRef(opponentName);
  opponentNameRef.current = opponentName;

  // Connect WebSocket
  useEffect(() => {
    if (!onlineRoomId || !currentUser) return;

    const ws = connectToRoom(
      onlineRoomId,
      onlineBoardSize,
      (msg) => {
        switch (msg.type) {
          case 'state': {
            const p = msg.payload as { gameState: unknown; players: Array<{ id: string; username: string }>; gameStarted?: boolean };
            if (p.players) {
              const others = p.players.filter(pp => pp.id !== currentUser.id);
              if (others.length > 0) {
                setOpponentName(others[0].username);
                setWaitingForOpponent(false);
              }
              // Determine role based on join order
              const myIndex = p.players.findIndex(pp => pp.id === currentUser.id);
              if (myIndex === 0) setOnlineRole('black');
              else if (myIndex === 1) setOnlineRole('white');
            }
            // If server says game has started, stop waiting
            if (p.gameStarted) {
              setWaitingForOpponent(false);
            }
            break;
          }
          case 'player_joined': {
            const p = msg.payload as { id: string; username: string; playerCount: number };
            if (p.id !== currentUser.id) {
              setOpponentName(p.username);
              setWaitingForOpponent(false);
              addChatMessage({
                id: `sys_${Date.now()}`, sender: '系统', senderAvatar: '',
                content: `${p.username} 加入了房间`, timestamp: Date.now(), type: 'system',
              });
            }
            break;
          }
          case 'game_start': {
            setWaitingForOpponent(false);
            addChatMessage({
              id: `sys_${Date.now()}`, sender: '系统', senderAvatar: '',
              content: '对局开始！黑方先行', timestamp: Date.now(), type: 'system',
            });
            break;
          }
          case 'move': {
            const p = msg.payload as { row: number; col: number; stone: number; captured: Array<{ row: number; col: number }>; gameState: unknown };
            // Apply move to local game engine
            if (gameRef.current) {
              const move = gameRef.current.placeStone(p.row, p.col);
              if (move) {
                setOnlineGameState(gameRef.current.getState());
                setLastMovePosition({ row: p.row, col: p.col });
              }
            }
            break;
          }
          case 'pass': {
            if (gameRef.current) {
              gameRef.current.pass();
              setOnlineGameState(gameRef.current.getState());
              setLastMovePosition(null);
            }
            addChatMessage({
              id: `sys_${Date.now()}`, sender: '系统', senderAvatar: '',
              content: '对手选择了虚手 (Pass)', timestamp: Date.now(), type: 'system',
            });
            break;
          }
          case 'resign': {
            const p = msg.payload as { playerId: string };
            if (gameRef.current) {
              gameRef.current.resign();
              setOnlineGameState(gameRef.current.getState());
            }
            const resignerName = p.playerId === currentUser.id ? '你' : (opponentNameRef.current || '对手');
            addChatMessage({
              id: `sys_${Date.now()}`, sender: '系统', senderAvatar: '',
              content: `${resignerName} 认输了`, timestamp: Date.now(), type: 'system',
            });
            break;
          }
          case 'player_left': {
            const p = msg.payload as { username: string };
            addChatMessage({
              id: `sys_${Date.now()}`, sender: '系统', senderAvatar: '',
              content: `${p.username} 离开了房间`, timestamp: Date.now(), type: 'system',
            });
            break;
          }
          case 'chat': {
            const p = msg.payload as { sender: string; senderId: string; content: string; timestamp: number };
            addChatMessage({
              id: `msg_${Date.now()}_${Math.random()}`, sender: p.sender, senderAvatar: '',
              content: p.content, timestamp: p.timestamp, type: 'chat',
            });
            break;
          }
        }
      },
      () => {
        setConnectionStatus('disconnected');
      }
    );

    ws.addEventListener('open', () => {
      setConnectionStatus('connected');
      // Join room
      ws.send(JSON.stringify({
        type: 'join',
        payload: {
          id: currentUser.id,
          username: currentUser.username,
          rating: currentUser.rating,
          role: 'player',
        },
      }));
    });

    wsRef.current = ws;

    return () => {
      ws.close();
      wsRef.current = null;
    };
  }, [onlineRoomId, currentUser, onlineBoardSize]);

  // Periodic sync while waiting for opponent - ensures we detect opponent even if initial messages were missed
  useEffect(() => {
    if (!waitingForOpponent) return;
    const interval = setInterval(() => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'sync', payload: {} }));
      }
    }, 3000);
    return () => clearInterval(interval);
  }, [waitingForOpponent]);

  // Handle placing stone (send via WebSocket)
  const handlePlaceStone = useCallback((row: number, col: number) => {
    if (!gameState || gameState.isGameOver || waitingForOpponent) return;
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;

    // Check if it's my turn
    const isMyTurn =
      (onlineRole === 'black' && gameState.currentPlayer === Stone.Black) ||
      (onlineRole === 'white' && gameState.currentPlayer === Stone.White);

    if (!isMyTurn) return;

    const stoneValue = gameState.currentPlayer === Stone.Black ? 1 : 2;
    wsRef.current.send(JSON.stringify({
      type: 'move',
      payload: { row, col, stone: stoneValue },
    }));

    // Optimistically apply locally
    if (gameRef.current) {
      const move = gameRef.current.placeStone(row, col);
      if (move) {
        setOnlineGameState(gameRef.current.getState());
        setLastMovePosition({ row, col });
      }
    }
  }, [gameState, onlineRole, waitingForOpponent, setOnlineGameState, setLastMovePosition]);

  const handlePass = () => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    if (!gameState || gameState.isGameOver) return;
    const isMyTurn =
      (onlineRole === 'black' && gameState.currentPlayer === Stone.Black) ||
      (onlineRole === 'white' && gameState.currentPlayer === Stone.White);
    if (!isMyTurn) return;
    if (sfxEnabled) playUISound('click');
    wsRef.current.send(JSON.stringify({ type: 'pass', payload: {} }));
    if (gameRef.current) {
      gameRef.current.pass();
      setOnlineGameState(gameRef.current.getState());
      setLastMovePosition(null);
    }
  };

  const handleResign = () => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    if (!gameState || gameState.isGameOver) return;
    if (!window.confirm('确定要认输吗？')) return;
    if (sfxEnabled) playUISound('click');
    wsRef.current.send(JSON.stringify({ type: 'resign', payload: {} }));
    if (gameRef.current) {
      gameRef.current.resign();
      setOnlineGameState(gameRef.current.getState());
    }
  };

  const handleSendChat = (content: string) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(JSON.stringify({ type: 'chat', payload: { content } }));
  };

  const handleBackToLobby = () => {
    wsRef.current?.close();
    setCurrentPage('lobby');
  };

  const isMyTurn = gameState && !gameState.isGameOver && !waitingForOpponent && (
    (onlineRole === 'black' && gameState.currentPlayer === Stone.Black) ||
    (onlineRole === 'white' && gameState.currentPlayer === Stone.White)
  );
  const myColor = onlineRole === 'black' ? '黑方' : '白方';
  const komi = 6.5;
  const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;

  return (
    <div style={{
      position: 'relative', zIndex: 1,
      display: 'flex', flexDirection: isMobile ? 'column' : 'row',
      height: '100vh', overflow: 'hidden',
    }}>
      {/* Game area */}
      <div style={{
        flex: 1, display: 'flex',
        flexDirection: isMobile ? 'column' : 'row',
        alignItems: 'center', justifyContent: 'center',
        gap: isMobile ? '8px' : '24px',
        padding: isMobile ? '8px 4px' : '20px',
        overflow: isMobile ? 'auto' : 'hidden',
      }}>
        {/* Top bar on mobile */}
        {isMobile && (
          <div style={{
            width: '100%', display: 'flex', justifyContent: 'space-between',
            alignItems: 'center', padding: '0 8px', flexShrink: 0,
          }}>
            <button onClick={handleBackToLobby} style={{
              background: 'none', border: 'none', color: 'var(--text-secondary)',
              fontSize: '13px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px',
            }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
              返回
            </button>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', textAlign: 'center' }}>
              {waitingForOpponent ? '等待对手加入...' : (
                isMyTurn
                  ? <span style={{ color: 'var(--accent-primary)', fontWeight: 600 }}>轮到你落子</span>
                  : <span>等待对手落子...</span>
              )}
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button className="btn btn-icon btn-secondary" onClick={() => setShowChat(!showChat)} style={{ width: '32px', height: '32px' }}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
              </button>
            </div>
          </div>
        )}

        {/* Board */}
        <GoBoard onPlaceStone={handlePlaceStone} disabled={!isMyTurn || waitingForOpponent} />

        {/* Mobile bottom controls */}
        {isMobile && gameState && (
          <div style={{
            width: '100%', padding: '8px', display: 'flex', gap: '8px',
            justifyContent: 'center', flexShrink: 0,
          }}>
            {/* Player info compact */}
            <div style={{
              flex: 1, display: 'flex', alignItems: 'center', gap: '6px',
              padding: '8px 12px', borderRadius: 'var(--radius-md)',
              background: 'rgba(255,255,255,0.05)', border: 'var(--border-subtle)',
            }}>
              <div style={{
                width: '18px', height: '18px', borderRadius: '50%', flexShrink: 0,
                background: onlineRole === 'black'
                  ? 'radial-gradient(circle at 35% 30%, #555 0%, #111 100%)'
                  : 'radial-gradient(circle at 35% 30%, #fff 0%, #d8d8d0 100%)',
                boxShadow: '1px 1px 2px rgba(0,0,0,0.3)',
              }} />
              <div style={{ fontSize: '12px', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {currentUser?.username} ({myColor})
              </div>
            </div>
            <div style={{
              flex: 1, display: 'flex', alignItems: 'center', gap: '6px',
              padding: '8px 12px', borderRadius: 'var(--radius-md)',
              background: 'rgba(255,255,255,0.05)', border: 'var(--border-subtle)',
            }}>
              <div style={{
                width: '18px', height: '18px', borderRadius: '50%', flexShrink: 0,
                background: onlineRole === 'black'
                  ? 'radial-gradient(circle at 35% 30%, #fff 0%, #d8d8d0 100%)'
                  : 'radial-gradient(circle at 35% 30%, #555 0%, #111 100%)',
                boxShadow: '1px 1px 2px rgba(0,0,0,0.3)',
              }} />
              <div style={{ fontSize: '12px', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {opponentName || '等待中...'}
              </div>
            </div>
          </div>
        )}

        {/* Mobile action buttons */}
        {isMobile && gameState && !gameState.isGameOver && (
          <div style={{ display: 'flex', gap: '8px', padding: '0 8px', width: '100%' }}>
            <button className="btn btn-secondary btn-sm" onClick={handlePass}
              disabled={!isMyTurn} style={{ flex: 1, opacity: isMyTurn ? 1 : 0.5 }}>
              虚手
            </button>
            <button className="btn btn-danger btn-sm" onClick={handleResign}
              style={{ flex: 1 }}>
              认输
            </button>
          </div>
        )}

        {/* Desktop side panel */}
        {!isMobile && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', minWidth: '260px', maxWidth: '300px' }}>
            {/* Connection status */}
            <div style={{
              display: 'flex', alignItems: 'center', gap: '6px',
              padding: '8px 12px', borderRadius: 'var(--radius-md)',
              background: connectionStatus === 'connected' ? 'rgba(78,205,196,0.08)' : 'rgba(255,71,87,0.08)',
              border: connectionStatus === 'connected' ? '1px solid rgba(78,205,196,0.2)' : '1px solid rgba(255,71,87,0.2)',
            }}>
              <div style={{
                width: '8px', height: '8px', borderRadius: '50%',
                background: connectionStatus === 'connected' ? '#4ecdc4' : connectionStatus === 'connecting' ? '#ffd700' : '#ff4757',
              }} />
              <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                {connectionStatus === 'connected' ? '已连接' : connectionStatus === 'connecting' ? '连接中...' : '已断开'}
              </span>
            </div>

            {/* Waiting overlay */}
            {waitingForOpponent && (
              <div className="card" style={{ padding: '24px', textAlign: 'center' }}>
                <div style={{
                  width: '40px', height: '40px', margin: '0 auto 12px',
                  border: '3px solid rgba(229,49,112,0.2)', borderTopColor: 'var(--accent-primary)',
                  borderRadius: '50%', animation: 'spin 1s linear infinite',
                }} />
                <div style={{ fontSize: '14px', fontWeight: 600, marginBottom: '4px' }}>
                  等待对手加入...
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                  分享房间链接给好友
                </div>
              </div>
            )}

            {/* Game info */}
            <div className="card" style={{ padding: '16px' }}>
              <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '16px', fontWeight: 700, marginBottom: '12px',
                background: 'var(--gradient-primary)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
                在线对局
              </h3>

              {/* Black */}
              <div style={{
                display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px',
                borderRadius: 'var(--radius-md)', marginBottom: '8px',
                background: gameState?.currentPlayer === Stone.Black ? 'rgba(229,49,112,0.1)' : 'transparent',
                border: gameState?.currentPlayer === Stone.Black ? '1px solid rgba(229,49,112,0.3)' : '1px solid transparent',
                transition: 'all var(--transition-normal)',
              }}>
                <div style={{ width: '22px', height: '22px', borderRadius: '50%', background: 'radial-gradient(circle at 35% 30%, #555 0%, #111 100%)', boxShadow: '1px 1px 3px rgba(0,0,0,0.4)', flexShrink: 0 }} />
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: '13px', fontWeight: 600 }}>
                    黑方 {onlineRole === 'black' ? currentUser?.username : (opponentName || '等待中')}
                    {onlineRole === 'black' && <span style={{ fontSize: '10px', color: 'var(--accent-primary)', marginLeft: '4px' }}>(你)</span>}
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>提子: {gameState?.capturedByBlack || 0}</div>
                </div>
                {gameState?.currentPlayer === Stone.Black && !gameState.isGameOver && (
                  <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: 'var(--accent-primary)', animation: 'glowPulse 1.5s ease-in-out infinite' }} />
                )}
              </div>

              {/* White */}
              <div style={{
                display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px',
                borderRadius: 'var(--radius-md)',
                background: gameState?.currentPlayer === Stone.White ? 'rgba(229,49,112,0.1)' : 'transparent',
                border: gameState?.currentPlayer === Stone.White ? '1px solid rgba(229,49,112,0.3)' : '1px solid transparent',
                transition: 'all var(--transition-normal)',
              }}>
                <div style={{ width: '22px', height: '22px', borderRadius: '50%', background: 'radial-gradient(circle at 35% 30%, #fff 0%, #d8d8d0 100%)', boxShadow: '1px 1px 3px rgba(0,0,0,0.2)', flexShrink: 0 }} />
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: '13px', fontWeight: 600 }}>
                    白方 {onlineRole === 'white' ? currentUser?.username : (opponentName || '等待中')}
                    {onlineRole === 'white' && <span style={{ fontSize: '10px', color: 'var(--accent-primary)', marginLeft: '4px' }}>(你)</span>}
                    <span style={{ fontSize: '10px', color: 'var(--text-muted)', marginLeft: '4px' }}>贴目{komi}</span>
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>提子: {gameState?.capturedByWhite || 0}</div>
                </div>
                {gameState?.currentPlayer === Stone.White && !gameState.isGameOver && (
                  <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: 'var(--accent-primary)', animation: 'glowPulse 1.5s ease-in-out infinite' }} />
                )}
              </div>

              {/* Status */}
              <div style={{
                padding: '10px', borderRadius: 'var(--radius-md)', textAlign: 'center', marginTop: '12px',
                background: gameState?.isGameOver ? 'rgba(78,205,196,0.1)' : isMyTurn ? 'rgba(229,49,112,0.08)' : 'rgba(255,255,255,0.03)',
                border: gameState?.isGameOver ? '1px solid rgba(78,205,196,0.3)' : isMyTurn ? '1px solid rgba(229,49,112,0.2)' : 'var(--border-subtle)',
              }}>
                {gameState?.isGameOver ? (
                  <div style={{ fontSize: '14px', fontWeight: 700, color: 'var(--accent-jade)' }}>
                    对局结束 · {gameState.winner === Stone.Black ? '黑方胜' : '白方胜'}
                  </div>
                ) : waitingForOpponent ? (
                  <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>等待对手加入...</div>
                ) : isMyTurn ? (
                  <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--accent-primary)' }}>轮到你落子</div>
                ) : (
                  <div style={{ fontSize: '13px', color: 'var(--text-muted)' }}>等待对手落子...</div>
                )}
              </div>
            </div>

            {/* Actions */}
            {gameState && !gameState.isGameOver && (
              <div className="card" style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <button className="btn btn-secondary btn-sm" onClick={handlePass}
                  disabled={!isMyTurn} style={{ width: '100%', opacity: isMyTurn ? 1 : 0.5 }}>
                  虚手 (Pass)
                </button>
                <button className="btn btn-danger btn-sm" onClick={handleResign} style={{ width: '100%' }}>
                  认输
                </button>
              </div>
            )}

            <button className="btn btn-secondary btn-sm" onClick={handleBackToLobby} style={{ width: '100%' }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
              返回大厅
            </button>
          </div>
        )}
      </div>

      {/* Chat */}
      {showChat && <ChatPanel onSend={handleSendChat} />}
      {!showChat && !isMobile && (
        <button className="btn btn-icon btn-secondary" onClick={() => setShowChat(true)}
          style={{ position: 'fixed', bottom: '20px', right: '20px', width: '48px', height: '48px', zIndex: 10, boxShadow: 'var(--shadow-md)' }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
        </button>
      )}

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
