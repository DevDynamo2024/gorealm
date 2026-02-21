import { useStore } from '../store/gameStore';
import { playUISound } from '../utils/audio';

export default function ProfilePage() {
  const { currentUser, setCurrentPage, sfxEnabled, friends, removeFriend } = useStore();

  if (!currentUser) return null;

  const winRate = currentUser.wins + currentUser.losses > 0
    ? ((currentUser.wins / (currentUser.wins + currentUser.losses)) * 100).toFixed(1)
    : '0.0';

  const levelProgress = ((currentUser.rating % 200) / 200) * 100;

  const levelColors = [
    '', '#78909C', '#66BB6A', '#42A5F5', '#AB47BC',
    '#FF7043', '#FFA726', '#EC407A', '#EF5350', '#FFD700', '#E040FB',
  ];
  const lvlColor = levelColors[currentUser.level] || '#78909C';

  return (
    <div style={{
      position: 'relative',
      zIndex: 1,
      display: 'flex',
      flexDirection: 'column',
      height: '100vh',
      overflow: 'auto',
      padding: '20px 24px',
    }}>
      {/* Back button */}
      <button
        className="btn btn-secondary btn-sm"
        onClick={() => {
          if (sfxEnabled) playUISound('click');
          setCurrentPage('lobby');
        }}
        style={{ alignSelf: 'flex-start', marginBottom: '20px' }}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M19 12H5M12 19l-7-7 7-7" />
        </svg>
        返回大厅
      </button>

      <div style={{
        display: 'flex',
        gap: '24px',
        maxWidth: '900px',
        margin: '0 auto',
        width: '100%',
        flexWrap: 'wrap',
      }}>
        {/* Profile card */}
        <div
          className="card animate-fade-in-up"
          style={{
            padding: '32px',
            flex: '1',
            minWidth: '300px',
            textAlign: 'center',
          }}
        >
          {/* Avatar */}
          <div style={{
            width: '100px',
            height: '100px',
            borderRadius: '50%',
            margin: '0 auto 16px',
            overflow: 'hidden',
            border: `3px solid ${lvlColor}`,
            boxShadow: `0 0 20px ${lvlColor}44`,
          }}>
            <img src={currentUser.avatarUrl} alt="" style={{ width: '100%', height: '100%' }} />
          </div>

          <h2 style={{
            fontFamily: 'var(--font-display)',
            fontSize: '22px',
            fontWeight: 700,
            marginBottom: '4px',
          }}>
            {currentUser.username}
          </h2>

          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '4px 14px',
            borderRadius: '100px',
            background: `${lvlColor}22`,
            color: lvlColor,
            fontSize: '12px',
            fontWeight: 600,
            marginBottom: '20px',
          }}>
            Lv.{currentUser.level} {currentUser.title}
          </div>

          {/* Rating */}
          <div style={{
            fontSize: '36px',
            fontWeight: 800,
            fontFamily: 'var(--font-display)',
            background: 'var(--gradient-gold)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            marginBottom: '4px',
          }}>
            {currentUser.rating}
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '20px' }}>
            Rating 分数
          </div>

          {/* Level progress */}
          <div style={{ marginBottom: '24px' }}>
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: '11px',
              color: 'var(--text-muted)',
              marginBottom: '6px',
            }}>
              <span>段位进度</span>
              <span>{levelProgress.toFixed(0)}%</span>
            </div>
            <div style={{
              height: '6px',
              borderRadius: '3px',
              background: 'rgba(255,255,255,0.05)',
              overflow: 'hidden',
            }}>
              <div style={{
                height: '100%',
                width: `${levelProgress}%`,
                borderRadius: '3px',
                background: `linear-gradient(90deg, ${lvlColor}, ${lvlColor}88)`,
                transition: 'width 1s ease',
              }} />
            </div>
          </div>

          {/* Stats */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: '12px',
          }}>
            <div style={{
              padding: '14px',
              borderRadius: 'var(--radius-md)',
              background: 'rgba(78, 205, 196, 0.08)',
              border: '1px solid rgba(78, 205, 196, 0.15)',
            }}>
              <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--accent-jade)' }}>
                {currentUser.wins}
              </div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>胜</div>
            </div>
            <div style={{
              padding: '14px',
              borderRadius: 'var(--radius-md)',
              background: 'rgba(229, 49, 112, 0.08)',
              border: '1px solid rgba(229, 49, 112, 0.15)',
            }}>
              <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--accent-primary)' }}>
                {currentUser.losses}
              </div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>负</div>
            </div>
            <div style={{
              padding: '14px',
              borderRadius: 'var(--radius-md)',
              background: 'rgba(255, 215, 0, 0.08)',
              border: '1px solid rgba(255, 215, 0, 0.15)',
            }}>
              <div style={{ fontSize: '20px', fontWeight: 700, color: 'var(--accent-gold)' }}>
                {winRate}%
              </div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>胜率</div>
            </div>
          </div>
        </div>

        {/* Friends list */}
        <div
          className="card animate-fade-in-up"
          style={{
            padding: '24px',
            flex: '1',
            minWidth: '300px',
            animationDelay: '0.1s',
          }}
        >
          <h3 style={{
            fontFamily: 'var(--font-display)',
            fontSize: '16px',
            fontWeight: 700,
            marginBottom: '16px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
              <path d="M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
            好友列表
            <span className="badge badge-jade" style={{ fontSize: '10px' }}>
              {friends.length}
            </span>
          </h3>

          {friends.length === 0 ? (
            <div style={{
              textAlign: 'center',
              padding: '40px 20px',
              color: 'var(--text-muted)',
              fontSize: '13px',
            }}>
              <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" style={{ margin: '0 auto 12px', display: 'block', opacity: 0.3 }}>
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <line x1="23" y1="11" x2="17" y2="11" />
              </svg>
              暂无好友，去大厅添加好友吧
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {friends.map(friend => (
                <div
                  key={friend.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-md)',
                    background: 'rgba(255,255,255,0.03)',
                    border: 'var(--border-subtle)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <div style={{
                      width: '32px',
                      height: '32px',
                      borderRadius: '50%',
                      background: 'var(--gradient-primary)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '13px',
                      fontWeight: 700,
                    }}>
                      {friend.username[0]}
                    </div>
                    <div>
                      <div style={{ fontSize: '13px', fontWeight: 600 }}>{friend.username}</div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                        Rating: {friend.rating}
                      </div>
                    </div>
                  </div>
                  <button
                    className="btn btn-secondary btn-sm"
                    onClick={() => removeFriend(friend.id)}
                    style={{ padding: '4px 10px', fontSize: '11px' }}
                  >
                    移除
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Achievements */}
        <div
          className="card animate-fade-in-up"
          style={{
            padding: '24px',
            width: '100%',
            animationDelay: '0.2s',
          }}
        >
          <h3 style={{
            fontFamily: 'var(--font-display)',
            fontSize: '16px',
            fontWeight: 700,
            marginBottom: '16px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="8" r="7" />
              <polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88" />
            </svg>
            成就
          </h3>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))',
            gap: '10px',
          }}>
            {[
              { name: '初出茅庐', desc: '完成第一局对弈', icon: '🎯', unlocked: true },
              { name: '百战勇士', desc: '完成100局对弈', icon: '⚔️', unlocked: false },
              { name: '连胜之王', desc: '连续获胜5局', icon: '👑', unlocked: false },
              { name: '围棋大师', desc: '达到业余五段', icon: '🏆', unlocked: false },
              { name: '社交达人', desc: '添加10位好友', icon: '🤝', unlocked: false },
              { name: '弈境传说', desc: '达到职业级别', icon: '⭐', unlocked: false },
            ].map(achievement => (
              <div
                key={achievement.name}
                style={{
                  padding: '14px',
                  borderRadius: 'var(--radius-md)',
                  background: achievement.unlocked
                    ? 'rgba(255, 215, 0, 0.08)'
                    : 'rgba(255,255,255,0.02)',
                  border: achievement.unlocked
                    ? '1px solid rgba(255, 215, 0, 0.2)'
                    : 'var(--border-subtle)',
                  opacity: achievement.unlocked ? 1 : 0.5,
                  textAlign: 'center',
                }}
              >
                <div style={{ fontSize: '24px', marginBottom: '6px' }}>
                  {achievement.icon}
                </div>
                <div style={{ fontSize: '12px', fontWeight: 600, marginBottom: '2px' }}>
                  {achievement.name}
                </div>
                <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                  {achievement.desc}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
