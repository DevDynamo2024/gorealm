import { useState } from 'react';
import { useStore } from '../store/gameStore';
import { apiCreateRoom } from '../utils/api';
import { playUISound } from '../utils/audio';

interface Props {
  onClose: () => void;
  onCreated: () => void;
}

export default function CreateRoomModal({ onClose, onCreated }: Props) {
  const { currentUser, sfxEnabled, enterOnlineGame } = useStore();
  const [name, setName] = useState('');
  const [boardSize, setBoardSize] = useState<9 | 13 | 19>(19);
  const [timeControl, setTimeControl] = useState(30);
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState('');

  const handleCreate = async () => {
    if (!name.trim()) {
      setError('请输入房间名称');
      return;
    }
    if (!currentUser) return;

    setIsCreating(true);
    setError('');

    try {
      const room = await apiCreateRoom({
        name: name.trim(),
        boardSize,
        timeControl,
        hostId: currentUser.id,
        hostName: currentUser.username,
        hostRating: currentUser.rating,
      });

      if (sfxEnabled) playUISound('success');
      onCreated();
      // Enter the online game as the host (black)
      enterOnlineGame(room.id, boardSize, 'black');
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : '创建失败';
      setError(message);
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.6)',
        zIndex: 100,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backdropFilter: 'blur(8px)',
      }}
      onClick={onClose}
    >
      <div
        className="card animate-fade-in-scale"
        style={{ padding: '32px', width: '420px', maxWidth: '90vw' }}
        onClick={(e) => e.stopPropagation()}
      >
        <h3 style={{
          fontFamily: 'var(--font-display)',
          fontSize: '20px',
          fontWeight: 700,
          marginBottom: '24px',
          background: 'var(--gradient-primary)',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
        }}>
          创建对局房间
        </h3>

        {/* Room name */}
        <div style={{ marginBottom: '20px' }}>
          <label style={{
            display: 'block',
            fontSize: '12px',
            fontWeight: 600,
            color: 'var(--text-secondary)',
            marginBottom: '8px',
            textTransform: 'uppercase',
            letterSpacing: '1px',
          }}>
            房间名称
          </label>
          <input
            className="input"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="例如：新手友好局"
            maxLength={30}
            autoFocus
          />
        </div>

        {/* Board size */}
        <div style={{ marginBottom: '20px' }}>
          <label style={{
            display: 'block',
            fontSize: '12px',
            fontWeight: 600,
            color: 'var(--text-secondary)',
            marginBottom: '8px',
            textTransform: 'uppercase',
            letterSpacing: '1px',
          }}>
            棋盘大小
          </label>
          <div style={{ display: 'flex', gap: '8px' }}>
            {([9, 13, 19] as const).map((size) => (
              <button
                key={size}
                onClick={() => setBoardSize(size)}
                style={{
                  flex: 1,
                  padding: '12px',
                  borderRadius: 'var(--radius-md)',
                  border: boardSize === size
                    ? '2px solid var(--accent-primary)'
                    : '2px solid rgba(255,255,255,0.1)',
                  background: boardSize === size
                    ? 'rgba(229, 49, 112, 0.1)'
                    : 'rgba(255,255,255,0.03)',
                  color: boardSize === size
                    ? 'var(--text-primary)'
                    : 'var(--text-muted)',
                  cursor: 'pointer',
                  fontSize: '15px',
                  fontWeight: 700,
                  transition: 'all var(--transition-fast)',
                }}
              >
                {size}×{size}
                <div style={{ fontSize: '10px', fontWeight: 400, marginTop: '2px' }}>
                  {size === 9 ? '入门' : size === 13 ? '中级' : '标准'}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Time control */}
        <div style={{ marginBottom: '24px' }}>
          <label style={{
            display: 'block',
            fontSize: '12px',
            fontWeight: 600,
            color: 'var(--text-secondary)',
            marginBottom: '8px',
            textTransform: 'uppercase',
            letterSpacing: '1px',
          }}>
            用时 (分钟): {timeControl}
          </label>
          <div style={{ display: 'flex', gap: '8px' }}>
            {[10, 20, 30, 60].map((t) => (
              <button
                key={t}
                onClick={() => setTimeControl(t)}
                style={{
                  flex: 1,
                  padding: '10px',
                  borderRadius: 'var(--radius-md)',
                  border: timeControl === t
                    ? '2px solid var(--accent-jade)'
                    : '2px solid rgba(255,255,255,0.1)',
                  background: timeControl === t
                    ? 'rgba(78, 205, 196, 0.1)'
                    : 'rgba(255,255,255,0.03)',
                  color: timeControl === t
                    ? 'var(--accent-jade)'
                    : 'var(--text-muted)',
                  cursor: 'pointer',
                  fontSize: '14px',
                  fontWeight: 600,
                  transition: 'all var(--transition-fast)',
                }}
              >
                {t}分
              </button>
            ))}
          </div>
        </div>

        {/* Error */}
        {error && (
          <div style={{
            padding: '10px 14px',
            borderRadius: 'var(--radius-sm)',
            background: 'rgba(255, 71, 87, 0.1)',
            border: '1px solid rgba(255, 71, 87, 0.3)',
            color: '#ff4757',
            fontSize: '13px',
            marginBottom: '16px',
          }}>
            {error}
          </div>
        )}

        {/* Buttons */}
        <div style={{ display: 'flex', gap: '10px' }}>
          <button
            className="btn btn-secondary"
            onClick={onClose}
            style={{ flex: 1 }}
          >
            取消
          </button>
          <button
            className="btn btn-primary"
            onClick={handleCreate}
            disabled={isCreating || !name.trim()}
            style={{ flex: 1, opacity: !name.trim() ? 0.5 : 1 }}
          >
            {isCreating ? (
              <div style={{
                width: '18px', height: '18px',
                border: '2px solid rgba(255,255,255,0.3)',
                borderTopColor: 'white',
                borderRadius: '50%',
                animation: 'spin 0.6s linear infinite',
              }} />
            ) : (
              '创建房间'
            )}
          </button>
        </div>
      </div>

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
