import { useStore } from '../store/gameStore';
import { Stone } from '../engine/GoGame';
import { playUISound } from '../utils/audio';

export default function GamePanel() {
  const {
    gameState, currentUser, pass, resign, sfxEnabled,
    newGame, setCurrentPage, selectedSize,
  } = useStore();

  if (!gameState) return null;

  const handlePass = () => {
    if (sfxEnabled) playUISound('click');
    pass();
  };

  const handleResign = () => {
    if (sfxEnabled) playUISound('click');
    if (window.confirm('确定要认输吗？')) {
      resign();
    }
  };

  const handleNewGame = () => {
    if (sfxEnabled) playUISound('success');
    newGame(selectedSize);
  };

  const handleBackToLobby = () => {
    if (sfxEnabled) playUISound('click');
    setCurrentPage('lobby');
  };

  const currentColor = gameState.currentPlayer === Stone.Black ? '黑方' : '白方';
  const komi = 6.5;

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      gap: '16px',
      minWidth: '260px',
      maxWidth: '300px',
    }}>
      {/* Game Info Card */}
      <div className="card" style={{ padding: '20px' }}>
        <h3 style={{
          fontFamily: 'var(--font-display)',
          fontSize: '18px',
          fontWeight: 700,
          marginBottom: '16px',
          background: 'var(--gradient-primary)',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
        }}>
          对局信息
        </h3>

        {/* Player info */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '16px' }}>
          {/* Black player */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            padding: '10px 12px',
            borderRadius: 'var(--radius-md)',
            background: gameState.currentPlayer === Stone.Black
              ? 'rgba(229, 49, 112, 0.1)'
              : 'transparent',
            border: gameState.currentPlayer === Stone.Black
              ? '1px solid rgba(229, 49, 112, 0.3)'
              : '1px solid transparent',
            transition: 'all var(--transition-normal)',
          }}>
            <div style={{
              width: '24px',
              height: '24px',
              borderRadius: '50%',
              background: 'radial-gradient(circle at 35% 30%, #555 0%, #111 100%)',
              boxShadow: '1px 1px 3px rgba(0,0,0,0.4)',
              flexShrink: 0,
            }} />
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: '13px', fontWeight: 600 }}>
                黑方 {currentUser?.username || '玩家1'}
              </div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                提子: {gameState.capturedByBlack}
              </div>
            </div>
            {gameState.currentPlayer === Stone.Black && !gameState.isGameOver && (
              <div style={{
                width: '8px',
                height: '8px',
                borderRadius: '50%',
                background: 'var(--accent-primary)',
                animation: 'glowPulse 1.5s ease-in-out infinite',
              }} />
            )}
          </div>

          {/* White player */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            padding: '10px 12px',
            borderRadius: 'var(--radius-md)',
            background: gameState.currentPlayer === Stone.White
              ? 'rgba(229, 49, 112, 0.1)'
              : 'transparent',
            border: gameState.currentPlayer === Stone.White
              ? '1px solid rgba(229, 49, 112, 0.3)'
              : '1px solid transparent',
            transition: 'all var(--transition-normal)',
          }}>
            <div style={{
              width: '24px',
              height: '24px',
              borderRadius: '50%',
              background: 'radial-gradient(circle at 35% 30%, #fff 0%, #d8d8d0 100%)',
              boxShadow: '1px 1px 3px rgba(0,0,0,0.2)',
              flexShrink: 0,
            }} />
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: '13px', fontWeight: 600 }}>
                白方 (贴目 {komi})
              </div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                提子: {gameState.capturedByWhite}
              </div>
            </div>
            {gameState.currentPlayer === Stone.White && !gameState.isGameOver && (
              <div style={{
                width: '8px',
                height: '8px',
                borderRadius: '50%',
                background: 'var(--accent-primary)',
                animation: 'glowPulse 1.5s ease-in-out infinite',
              }} />
            )}
          </div>
        </div>

        {/* Game status */}
        <div style={{
          padding: '12px',
          borderRadius: 'var(--radius-md)',
          background: gameState.isGameOver
            ? 'rgba(78, 205, 196, 0.1)'
            : 'rgba(255, 255, 255, 0.03)',
          border: gameState.isGameOver
            ? '1px solid rgba(78, 205, 196, 0.3)'
            : 'var(--border-subtle)',
          textAlign: 'center',
          marginBottom: '8px',
        }}>
          {gameState.isGameOver ? (
            <div>
              <div style={{
                fontSize: '15px',
                fontWeight: 700,
                color: 'var(--accent-jade)',
                marginBottom: '4px',
              }}>
                对局结束
              </div>
              <div style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                {gameState.winner === Stone.Black ? '黑方胜' : '白方胜'}
                {gameState.territory && (
                  <span style={{ display: 'block', marginTop: '4px', fontSize: '12px' }}>
                    黑: {gameState.territory.black + gameState.capturedByBlack}目 |
                    白: {gameState.territory.white + gameState.capturedByWhite + komi}目
                  </span>
                )}
              </div>
            </div>
          ) : (
            <div style={{ fontSize: '14px', color: 'var(--text-secondary)' }}>
              {currentColor}执子 · 第 {gameState.moves.length + 1} 手
            </div>
          )}
        </div>

        {/* Move count */}
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          fontSize: '12px',
          color: 'var(--text-muted)',
          padding: '0 4px',
        }}>
          <span>棋盘: {gameState.size}×{gameState.size}</span>
          <span>总手数: {gameState.moves.length}</span>
        </div>
      </div>

      {/* Action buttons */}
      <div className="card" style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {!gameState.isGameOver ? (
          <>
            <button className="btn btn-secondary" onClick={handlePass} style={{ width: '100%' }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M5 12h14M12 5l7 7-7 7" />
              </svg>
              虚手 (Pass)
            </button>
            <button className="btn btn-danger btn-sm" onClick={handleResign} style={{ width: '100%' }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
                <line x1="4" y1="22" x2="4" y2="15" />
              </svg>
              认输
            </button>
          </>
        ) : (
          <button className="btn btn-primary" onClick={handleNewGame} style={{ width: '100%' }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <polyline points="1 4 1 10 7 10" />
              <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" />
            </svg>
            再来一局
          </button>
        )}

        <button className="btn btn-secondary btn-sm" onClick={handleBackToLobby} style={{ width: '100%' }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M19 12H5M12 19l-7-7 7-7" />
          </svg>
          返回大厅
        </button>
      </div>

      {/* Recent moves */}
      <div className="card" style={{ padding: '16px', maxHeight: '180px', overflow: 'hidden' }}>
        <h4 style={{
          fontSize: '13px',
          fontWeight: 600,
          marginBottom: '10px',
          color: 'var(--text-secondary)',
        }}>
          落子记录
        </h4>
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '4px',
          maxHeight: '130px',
          overflowY: 'auto',
          fontSize: '12px',
        }}>
          {gameState.moves.slice(-10).reverse().map((move, i) => {
            const moveNum = gameState.moves.length - i;
            const color = move.stone === Stone.Black ? '黑' : '白';
            const pos = move.position
              ? `${String.fromCharCode(65 + (move.position.col >= 8 ? move.position.col + 1 : move.position.col))}${gameState.size - move.position.row}`
              : '虚手';
            return (
              <div
                key={moveNum}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  padding: '4px 8px',
                  borderRadius: '6px',
                  background: i === 0 ? 'rgba(229, 49, 112, 0.08)' : 'transparent',
                  color: 'var(--text-muted)',
                }}
              >
                <span>#{moveNum} {color}</span>
                <span>{pos}</span>
                {move.captured.length > 0 && (
                  <span style={{ color: 'var(--accent-secondary)' }}>
                    +{move.captured.length}
                  </span>
                )}
              </div>
            );
          })}
          {gameState.moves.length === 0 && (
            <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '12px 0' }}>
              等待落子...
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
