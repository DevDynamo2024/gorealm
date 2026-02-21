import { useEffect, useState } from 'react';
import GoBoard from '../components/GoBoard';
import GamePanel from '../components/GamePanel';
import ChatPanel from '../components/ChatPanel';
import { useStore } from '../store/gameStore';
import { Stone } from '../engine/GoGame';
import { playUISound } from '../utils/audio';

export default function GamePage() {
  const { gameState, newGame, selectedSize, showChat, setShowChat, pass, resign, sfxEnabled, setCurrentPage, currentUser } = useStore();
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    if (!gameState) newGame(selectedSize);
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  const handlePass = () => { if (sfxEnabled) playUISound('click'); pass(); };
  const handleResign = () => {
    if (sfxEnabled) playUISound('click');
    if (window.confirm('确定要认输吗？')) resign();
  };

  const currentColor = gameState?.currentPlayer === Stone.Black ? '黑方' : '白方';

  return (
    <div style={{
      position: 'relative', zIndex: 1,
      display: 'flex', flexDirection: isMobile ? 'column' : 'row',
      height: '100vh', overflow: 'hidden',
    }}>
      <div style={{
        flex: 1, display: 'flex',
        flexDirection: isMobile ? 'column' : 'row',
        alignItems: 'center', justifyContent: 'center',
        gap: isMobile ? '8px' : '24px',
        padding: isMobile ? '8px 4px' : '20px',
        overflow: isMobile ? 'auto' : 'hidden',
      }}>
        {/* Mobile top bar */}
        {isMobile && (
          <div style={{
            width: '100%', display: 'flex', justifyContent: 'space-between',
            alignItems: 'center', padding: '0 8px', flexShrink: 0,
          }}>
            <button onClick={() => { if (sfxEnabled) playUISound('click'); setCurrentPage('lobby'); }} style={{
              background: 'none', border: 'none', color: 'var(--text-secondary)',
              fontSize: '13px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px',
            }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
              返回
            </button>
            <div style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
              {gameState?.isGameOver
                ? (gameState.winner === Stone.Black ? '黑方胜' : '白方胜')
                : `${currentColor}执子 · 第${(gameState?.moves.length || 0) + 1}手`
              }
            </div>
            <button className="btn btn-icon btn-secondary" onClick={() => setShowChat(!showChat)} style={{ width: '32px', height: '32px' }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
            </button>
          </div>
        )}

        {/* Board */}
        <GoBoard />

        {/* Mobile: compact info + action buttons */}
        {isMobile && gameState && (
          <>
            <div style={{ width: '100%', padding: '4px 8px', display: 'flex', gap: '8px' }}>
              <div style={{
                flex: 1, display: 'flex', alignItems: 'center', gap: '6px',
                padding: '8px 12px', borderRadius: 'var(--radius-md)',
                background: gameState.currentPlayer === Stone.Black ? 'rgba(229,49,112,0.1)' : 'rgba(255,255,255,0.05)',
                border: gameState.currentPlayer === Stone.Black ? '1px solid rgba(229,49,112,0.3)' : 'var(--border-subtle)',
              }}>
                <div style={{ width: '16px', height: '16px', borderRadius: '50%', background: 'radial-gradient(circle at 35% 30%, #555 0%, #111 100%)', flexShrink: 0 }} />
                <span style={{ fontSize: '12px', fontWeight: 600 }}>黑 {currentUser?.username || '玩家1'}</span>
                <span style={{ fontSize: '10px', color: 'var(--text-muted)', marginLeft: 'auto' }}>+{gameState.capturedByBlack}</span>
              </div>
              <div style={{
                flex: 1, display: 'flex', alignItems: 'center', gap: '6px',
                padding: '8px 12px', borderRadius: 'var(--radius-md)',
                background: gameState.currentPlayer === Stone.White ? 'rgba(229,49,112,0.1)' : 'rgba(255,255,255,0.05)',
                border: gameState.currentPlayer === Stone.White ? '1px solid rgba(229,49,112,0.3)' : 'var(--border-subtle)',
              }}>
                <div style={{ width: '16px', height: '16px', borderRadius: '50%', background: 'radial-gradient(circle at 35% 30%, #fff 0%, #d8d8d0 100%)', flexShrink: 0 }} />
                <span style={{ fontSize: '12px', fontWeight: 600 }}>白 玩家2</span>
                <span style={{ fontSize: '10px', color: 'var(--text-muted)', marginLeft: 'auto' }}>+{gameState.capturedByWhite}</span>
              </div>
            </div>
            {!gameState.isGameOver ? (
              <div style={{ display: 'flex', gap: '8px', padding: '0 8px 8px', width: '100%' }}>
                <button className="btn btn-secondary btn-sm" onClick={handlePass} style={{ flex: 1 }}>虚手</button>
                <button className="btn btn-danger btn-sm" onClick={handleResign} style={{ flex: 1 }}>认输</button>
              </div>
            ) : (
              <div style={{ display: 'flex', gap: '8px', padding: '0 8px 8px', width: '100%' }}>
                <button className="btn btn-primary btn-sm" onClick={() => newGame(selectedSize)} style={{ flex: 1 }}>再来一局</button>
                <button className="btn btn-secondary btn-sm" onClick={() => setCurrentPage('lobby')} style={{ flex: 1 }}>返回大厅</button>
              </div>
            )}
          </>
        )}

        {/* Desktop side panel */}
        {!isMobile && <GamePanel />}
      </div>

      {!showChat && !isMobile && (
        <button className="btn btn-icon btn-secondary" onClick={() => setShowChat(true)}
          style={{ position: 'fixed', bottom: '20px', right: '20px', width: '48px', height: '48px', zIndex: 10, boxShadow: 'var(--shadow-md)' }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
        </button>
      )}
      {showChat && <ChatPanel />}
    </div>
  );
}
