import { useState, useEffect } from 'react';
import { useStore } from '../store/gameStore';
import { generateAvatar } from '../utils/avatars';
import { playUISound, musicEngine } from '../utils/audio';

export default function LoginPage() {
  const { login, sfxEnabled, musicEnabled } = useStore();
  const [username, setUsername] = useState('');
  const [previewAvatar, setPreviewAvatar] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showTitle, setShowTitle] = useState(false);
  const [showForm, setShowForm] = useState(false);

  useEffect(() => {
    const t1 = setTimeout(() => setShowTitle(true), 300);
    const t2 = setTimeout(() => setShowForm(true), 800);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, []);

  useEffect(() => {
    if (username.trim()) {
      setPreviewAvatar(generateAvatar(username));
    } else {
      setPreviewAvatar('');
    }
  }, [username]);

  const handleLogin = async () => {
    if (!username.trim()) return;
    if (sfxEnabled) playUISound('success');

    setIsLoading(true);

    // Start music on first user interaction
    if (musicEnabled) {
      musicEngine.start().catch(() => {});
    }

    try {
      await login(username.trim());
    } catch {
      // login handles fallback internally
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleLogin();
  };

  const quickNames = ['棋圣', '围棋大师', '星位猎手', '天元之子'];

  return (
    <div style={{
      position: 'relative',
      zIndex: 1,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: '100vh',
      padding: '20px',
    }}>
      <div style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        maxWidth: '440px',
        width: '100%',
      }}>
        {/* Logo & Title */}
        <div style={{
          textAlign: 'center',
          marginBottom: '48px',
          opacity: showTitle ? 1 : 0,
          transform: showTitle ? 'translateY(0)' : 'translateY(30px)',
          transition: 'all 0.8s cubic-bezier(0.16, 1, 0.3, 1)',
        }}>
          {/* Go stone logo */}
          <div style={{
            display: 'flex',
            justifyContent: 'center',
            gap: '8px',
            marginBottom: '24px',
          }}>
            <div style={{
              width: '56px',
              height: '56px',
              borderRadius: '50%',
              background: 'radial-gradient(circle at 35% 30%, #555 0%, #111 100%)',
              boxShadow: '3px 3px 10px rgba(0,0,0,0.5), inset -1px -1px 3px rgba(255,255,255,0.1)',
              animation: 'float 4s ease-in-out infinite',
            }} />
            <div style={{
              width: '56px',
              height: '56px',
              borderRadius: '50%',
              background: 'radial-gradient(circle at 35% 30%, #fff 0%, #d8d8d0 100%)',
              boxShadow: '3px 3px 10px rgba(0,0,0,0.3), inset -1px -1px 3px rgba(0,0,0,0.05)',
              animation: 'float 4s ease-in-out infinite 1s',
              marginTop: '16px',
            }} />
          </div>

          <h1 style={{
            fontFamily: 'var(--font-display)',
            fontSize: '42px',
            fontWeight: 900,
            letterSpacing: '8px',
            marginBottom: '12px',
            background: 'linear-gradient(135deg, #fff 0%, #a7a9be 100%)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
          }}>
            弈 境
          </h1>
          <p style={{
            fontSize: '14px',
            color: 'var(--text-muted)',
            letterSpacing: '4px',
          }}>
            GO MASTER ONLINE
          </p>
          <div style={{
            width: '60px',
            height: '2px',
            background: 'var(--gradient-primary)',
            margin: '16px auto 0',
            borderRadius: '1px',
          }} />
        </div>

        {/* Login form */}
        <div
          className="card"
          style={{
            width: '100%',
            padding: '36px',
            opacity: showForm ? 1 : 0,
            transform: showForm ? 'translateY(0)' : 'translateY(30px)',
            transition: 'all 0.8s cubic-bezier(0.16, 1, 0.3, 1)',
          }}
        >
          {/* Avatar preview */}
          <div style={{
            display: 'flex',
            justifyContent: 'center',
            marginBottom: '28px',
          }}>
            <div style={{
              width: '88px',
              height: '88px',
              borderRadius: '50%',
              border: '3px solid rgba(229, 49, 112, 0.3)',
              overflow: 'hidden',
              background: 'rgba(255,255,255,0.05)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              transition: 'all var(--transition-normal)',
              boxShadow: previewAvatar ? 'var(--shadow-glow)' : 'none',
            }}>
              {previewAvatar ? (
                <img src={previewAvatar} alt="avatar" style={{ width: '100%', height: '100%' }} />
              ) : (
                <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="1.5">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
              )}
            </div>
          </div>

          <div style={{ marginBottom: '16px' }}>
            <label style={{
              display: 'block',
              fontSize: '12px',
              fontWeight: 600,
              color: 'var(--text-secondary)',
              marginBottom: '8px',
              letterSpacing: '1px',
              textTransform: 'uppercase',
            }}>
              棋手名称
            </label>
            <input
              className="input"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="请输入您的棋手名..."
              maxLength={20}
              autoFocus
              style={{ fontSize: '16px', textAlign: 'center' }}
            />
          </div>

          {/* Quick name suggestions */}
          <div style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '8px',
            justifyContent: 'center',
            marginBottom: '24px',
          }}>
            {quickNames.map(name => (
              <button
                key={name}
                onClick={() => {
                  setUsername(name);
                  if (sfxEnabled) playUISound('click');
                }}
                style={{
                  padding: '5px 12px',
                  fontSize: '12px',
                  borderRadius: '100px',
                  border: '1px solid rgba(255,255,255,0.1)',
                  background: 'rgba(255,255,255,0.03)',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  transition: 'all var(--transition-fast)',
                }}
                onMouseEnter={(e) => {
                  (e.target as HTMLElement).style.borderColor = 'rgba(229, 49, 112, 0.3)';
                  (e.target as HTMLElement).style.color = 'var(--text-primary)';
                }}
                onMouseLeave={(e) => {
                  (e.target as HTMLElement).style.borderColor = 'rgba(255,255,255,0.1)';
                  (e.target as HTMLElement).style.color = 'var(--text-muted)';
                }}
              >
                {name}
              </button>
            ))}
          </div>

          <button
            className="btn btn-primary btn-lg"
            onClick={handleLogin}
            disabled={!username.trim() || isLoading}
            style={{
              width: '100%',
              opacity: username.trim() ? 1 : 0.5,
              position: 'relative',
            }}
          >
            {isLoading ? (
              <div style={{
                width: '20px',
                height: '20px',
                border: '2px solid rgba(255,255,255,0.3)',
                borderTopColor: 'white',
                borderRadius: '50%',
                animation: 'spin 0.6s linear infinite',
              }} />
            ) : (
              <>
                进入弈境
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M5 12h14M12 5l7 7-7 7" />
                </svg>
              </>
            )}
          </button>
        </div>

        {/* Footer */}
        <p style={{
          marginTop: '24px',
          fontSize: '11px',
          color: 'var(--text-muted)',
          opacity: showForm ? 0.6 : 0,
          transition: 'opacity 1s ease',
        }}>
          随机头像将根据您的棋手名自动生成
        </p>
      </div>

      <style>{`
        @keyframes spin {
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}
