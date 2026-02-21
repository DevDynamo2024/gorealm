import { useState, useEffect, useCallback } from 'react';
import { useStore } from '../store/gameStore';
import { playUISound, musicEngine } from '../utils/audio';
import { apiListRooms, apiGetOnlinePlayers, apiGetLeaderboard, apiJoinRoom, apiDeleteRoom, apiCreateRoom, apiSendInvite, apiGetInvitations, apiDeleteInvitation, type ApiRoom, type OnlinePlayer, type ApiUser, type Invitation } from '../utils/api';
import ChatPanel from '../components/ChatPanel';
import CreateRoomModal from '../components/CreateRoomModal';

export default function LobbyPage() {
  const {
    currentUser, logout, newGame, sfxEnabled, selectedSize,
    setSelectedSize, showChat, setShowChat, musicEnabled,
    setMusicEnabled, musicVolume, setMusicVolume, boardTheme,
    setBoardTheme, setCurrentPage, setGameMode, enterOnlineGame,
    onlinePlayers, invitations, setOnlinePlayers, setInvitations, removeInvitation, isConnected,
  } = useStore();

  const [activeTab, setActiveTab] = useState<'rooms' | 'players' | 'ranked'>('rooms');
  const [rooms, setRooms] = useState<ApiRoom[]>([]);
  const [leaderboard, setLeaderboard] = useState<ApiUser[]>([]);
  const [showSettings, setShowSettings] = useState(false);
  const [showCreateRoom, setShowCreateRoom] = useState(false);
  const [animateIn, setAnimateIn] = useState(false);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [joiningRoom, setJoiningRoom] = useState<string | null>(null);
  const [invitingPlayer, setInvitingPlayer] = useState<string | null>(null);

  const fetchRooms = useCallback(async () => {
    try {
      setLoadingRooms(true);
      const data = await apiListRooms();
      setRooms(data);
    } catch {
      // silently fail
    } finally {
      setLoadingRooms(false);
    }
  }, []);

  const fetchOnlinePlayers = useCallback(async () => {
    try {
      const data = await apiGetOnlinePlayers();
      setOnlinePlayers(data);
    } catch { /* */ }
  }, [setOnlinePlayers]);

  const fetchLeaderboard = useCallback(async () => {
    try {
      const data = await apiGetLeaderboard();
      setLeaderboard(data);
    } catch { /* */ }
  }, []);

  const fetchInvitations = useCallback(async () => {
    if (!currentUser) return;
    try {
      const data = await apiGetInvitations(currentUser.id);
      setInvitations(data);
    } catch { /* */ }
  }, [currentUser, setInvitations]);

  useEffect(() => {
    setTimeout(() => setAnimateIn(true), 100);
    fetchRooms();
    if (!isConnected) fetchOnlinePlayers();
    fetchLeaderboard();
    if (!isConnected) fetchInvitations();

    // Poll for updates
    const interval = setInterval(() => {
      fetchRooms();
      if (!isConnected) {
        fetchOnlinePlayers();
        fetchInvitations();
      }
    }, 5000);

    return () => clearInterval(interval);
  }, [fetchRooms, fetchOnlinePlayers, fetchLeaderboard, fetchInvitations, isConnected]);

  const handleStartLocal = (size: 9 | 13 | 19) => {
    if (sfxEnabled) playUISound('success');
    setSelectedSize(size);
    setGameMode('local');
    newGame(size);
  };

  const handleJoinRoom = async (room: ApiRoom) => {
    if (!currentUser) return;
    if (room.hostId === currentUser.id) {
      // Host re-entering their own room
      if (sfxEnabled) playUISound('success');
      enterOnlineGame(room.id, room.boardSize, 'black');
      return;
    }
    setJoiningRoom(room.id);
    try {
      await apiJoinRoom(room.id, {
        guestId: currentUser.id,
        guestName: currentUser.username,
        guestRating: currentUser.rating,
      });
      if (sfxEnabled) playUISound('success');
      enterOnlineGame(room.id, room.boardSize, 'white');
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : '加入失败';
      alert(msg);
    } finally {
      setJoiningRoom(null);
    }
  };

  const handleDeleteRoom = async (roomId: string) => {
    try {
      await apiDeleteRoom(roomId);
      fetchRooms();
    } catch { /* */ }
  };

  const handleInvitePlayer = async (player: OnlinePlayer) => {
    if (!currentUser) return;
    if (player.id === currentUser.id) return;
    setInvitingPlayer(player.id);
    try {
      // Create a room for this invitation
      const room = await apiCreateRoom({
        name: `${currentUser.username} vs ${player.username}`,
        boardSize: selectedSize,
        timeControl: 30,
        hostId: currentUser.id,
        hostName: currentUser.username,
        hostRating: currentUser.rating,
      });
      // Send the invitation
      await apiSendInvite({
        fromId: currentUser.id,
        fromName: currentUser.username,
        fromRating: currentUser.rating,
        toId: player.id,
        roomId: room.id,
        roomName: room.name,
        boardSize: selectedSize,
      });
      if (sfxEnabled) playUISound('success');
      // Enter the room as host
      enterOnlineGame(room.id, selectedSize, 'black');
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : '邀请失败';
      alert(msg);
    } finally {
      setInvitingPlayer(null);
    }
  };

  const handleAcceptInvitation = async (inv: Invitation) => {
    if (!currentUser) return;
    try {
      await apiJoinRoom(inv.roomId, {
        guestId: currentUser.id,
        guestName: currentUser.username,
        guestRating: currentUser.rating,
      });
      await apiDeleteInvitation(currentUser.id, inv.id);
      removeInvitation(inv.id);
      if (sfxEnabled) playUISound('success');
      enterOnlineGame(inv.roomId, inv.boardSize as 9 | 13 | 19, 'white');
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : '加入失败';
      alert(msg);
      // Remove stale invitation
      await apiDeleteInvitation(currentUser.id, inv.id).catch(() => {});
      removeInvitation(inv.id);
    }
  };

  const handleDeclineInvitation = async (inv: Invitation) => {
    if (!currentUser) return;
    await apiDeleteInvitation(currentUser.id, inv.id).catch(() => {});
    removeInvitation(inv.id);
  };

  const toggleMusic = () => {
    if (musicEnabled) {
      musicEngine.stop();
      setMusicEnabled(false);
    } else {
      musicEngine.start().catch(() => {});
      setMusicEnabled(true);
    }
  };

  const levelColors: Record<number, string> = {
    1: '#78909C', 2: '#66BB6A', 3: '#42A5F5', 4: '#AB47BC',
    5: '#FF7043', 6: '#FFA726', 7: '#EC407A', 8: '#EF5350', 9: '#FFD700', 10: '#E040FB',
  };

  const formatTime = (ts: number) => {
    const d = Date.now() - ts;
    if (d < 60000) return '刚刚';
    if (d < 3600000) return `${Math.floor(d / 60000)}分钟前`;
    return `${Math.floor(d / 3600000)}小时前`;
  };

  return (
    <div style={{
      position: 'relative',
      zIndex: 1,
      display: 'flex',
      height: '100vh',
      overflow: 'hidden',
    }}>
      {/* Main content */}
      <div style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        padding: '20px 24px',
        overflow: 'hidden',
      }}>
        {/* Header */}
        <header style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '20px',
          opacity: animateIn ? 1 : 0,
          transform: animateIn ? 'translateY(0)' : 'translateY(-20px)',
          transition: 'all 0.5s cubic-bezier(0.16, 1, 0.3, 1)',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <h1 style={{
              fontFamily: 'var(--font-display)',
              fontSize: '24px',
              fontWeight: 900,
              background: 'linear-gradient(135deg, #fff 0%, #a7a9be 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
              letterSpacing: '4px',
            }}>
              弈 境
            </h1>
            <span className="badge badge-jade" style={{ fontSize: '10px' }}>
              {onlinePlayers.length || 1} 在线
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <button className="btn btn-icon btn-secondary" onClick={toggleMusic} title={musicEnabled ? '关闭音乐' : '开启音乐'} style={{ width: '36px', height: '36px' }}>
              {musicEnabled ? (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>
              ) : (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/><line x1="1" y1="1" x2="23" y2="23" stroke="var(--accent-secondary)" strokeWidth="2"/></svg>
              )}
            </button>
            <button className="btn btn-icon btn-secondary" onClick={() => setShowChat(!showChat)} style={{ width: '36px', height: '36px' }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
            </button>
            <button className="btn btn-icon btn-secondary" onClick={() => setShowSettings(!showSettings)} style={{ width: '36px', height: '36px' }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
            </button>
            <div onClick={() => setCurrentPage('profile')} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '4px 12px 4px 4px', borderRadius: '100px', background: 'rgba(255,255,255,0.05)', border: 'var(--border-subtle)', cursor: 'pointer', transition: 'all var(--transition-fast)' }}>
              <img src={currentUser?.avatarUrl} alt="" style={{ width: '28px', height: '28px', borderRadius: '50%' }} />
              <span style={{ fontSize: '13px', fontWeight: 500 }}>{currentUser?.username}</span>
            </div>
          </div>
        </header>

        {/* Quick Play Section */}
        <div style={{ marginBottom: '20px', opacity: animateIn ? 1 : 0, transform: animateIn ? 'translateY(0)' : 'translateY(20px)', transition: 'all 0.6s cubic-bezier(0.16, 1, 0.3, 1) 0.1s' }}>
          <h2 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '12px', color: 'var(--text-secondary)' }}>快速开始（本地对弈）</h2>
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            {[
              { size: 9 as const, label: '9×9', desc: '入门推荐', color: 'var(--gradient-jade)' },
              { size: 13 as const, label: '13×13', desc: '中等棋盘', color: 'var(--gradient-primary)' },
              { size: 19 as const, label: '19×19', desc: '标准棋盘', color: 'var(--gradient-gold)' },
            ].map(({ size, label, desc, color }) => (
              <button key={size} onClick={() => handleStartLocal(size)} className="card" style={{ padding: '20px 28px', cursor: 'pointer', transition: 'all var(--transition-normal)', border: selectedSize === size ? 'var(--border-accent)' : 'var(--border-subtle)', textAlign: 'left', minWidth: '160px', flex: '1' }}
                onMouseEnter={(e) => { (e.currentTarget).style.transform = 'translateY(-4px)'; (e.currentTarget).style.boxShadow = 'var(--shadow-lg)'; }}
                onMouseLeave={(e) => { (e.currentTarget).style.transform = 'translateY(0)'; (e.currentTarget).style.boxShadow = 'var(--shadow-md)'; }}
              >
                <div style={{ fontSize: '24px', fontWeight: 800, fontFamily: 'var(--font-display)', background: color, WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', marginBottom: '4px' }}>{label}</div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>{desc}</div>
                <div style={{ marginTop: '12px', fontSize: '11px', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  本地对弈 <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', gap: '4px', marginBottom: '16px', opacity: animateIn ? 1 : 0, transition: 'opacity 0.5s ease 0.2s' }}>
          {([
            { id: 'rooms' as const, label: '对局房间' },
            { id: 'players' as const, label: '在线棋手' },
            { id: 'ranked' as const, label: '排行榜' },
          ]).map(tab => (
            <button key={tab.id} onClick={() => { setActiveTab(tab.id); if (sfxEnabled) playUISound('click'); if (tab.id === 'rooms') fetchRooms(); if (tab.id === 'players') fetchOnlinePlayers(); if (tab.id === 'ranked') fetchLeaderboard(); }} style={{ padding: '10px 20px', fontSize: '13px', fontWeight: 600, borderRadius: 'var(--radius-md)', border: 'none', cursor: 'pointer', transition: 'all var(--transition-fast)', background: activeTab === tab.id ? 'rgba(229, 49, 112, 0.15)' : 'transparent', color: activeTab === tab.id ? 'var(--text-primary)' : 'var(--text-muted)', borderBottom: activeTab === tab.id ? '2px solid var(--accent-primary)' : '2px solid transparent' }}>
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab content */}
        <div style={{ flex: 1, overflow: 'auto', opacity: animateIn ? 1 : 0, transition: 'opacity 0.5s ease 0.3s' }}>
          {activeTab === 'rooms' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {/* Create room button */}
              <button className="card" onClick={() => setShowCreateRoom(true)} style={{ padding: '16px 20px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '12px', border: '1px dashed rgba(229, 49, 112, 0.3)', transition: 'all var(--transition-normal)' }}
                onMouseEnter={(e) => { (e.currentTarget).style.borderColor = 'rgba(229, 49, 112, 0.6)'; }}
                onMouseLeave={(e) => { (e.currentTarget).style.borderColor = 'rgba(229, 49, 112, 0.3)'; }}>
                <div style={{ width: '40px', height: '40px', borderRadius: '50%', background: 'var(--gradient-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                </div>
                <div>
                  <div style={{ fontSize: '14px', fontWeight: 600 }}>创建房间</div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>创建在线对局，邀请棋手加入</div>
                </div>
              </button>

              {/* Refresh */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 0' }}>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                  {rooms.length} 个房间
                </span>
                <button className="btn btn-secondary btn-sm" onClick={fetchRooms} disabled={loadingRooms} style={{ padding: '4px 12px', fontSize: '11px' }}>
                  {loadingRooms ? '刷新中...' : '刷新'}
                </button>
              </div>

              {/* Room list */}
              {rooms.length === 0 && !loadingRooms && (
                <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)', fontSize: '13px' }}>
                  <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" style={{ margin: '0 auto 12px', display: 'block', opacity: 0.3 }}>
                    <rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/>
                  </svg>
                  暂无房间，点击上方创建第一个房间
                </div>
              )}

              {rooms.map(room => (
                <div key={room.id} className="card" style={{ padding: '14px 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', transition: 'all var(--transition-fast)' }}
                  onMouseEnter={(e) => { (e.currentTarget).style.transform = 'translateX(4px)'; }}
                  onMouseLeave={(e) => { (e.currentTarget).style.transform = 'translateX(0)'; }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div style={{ width: '10px', height: '10px', borderRadius: '50%', background: room.status === 'waiting' ? '#4ecdc4' : '#ffd700', boxShadow: room.status === 'waiting' ? '0 0 8px rgba(78,205,196,0.5)' : '0 0 8px rgba(255,215,0,0.5)' }} />
                    <div>
                      <div style={{ fontSize: '14px', fontWeight: 600 }}>{room.name}</div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'flex', gap: '8px' }}>
                        <span>{room.boardSize}×{room.boardSize}</span>
                        <span>·</span>
                        <span>{room.timeControl}分钟</span>
                        <span>·</span>
                        <span>{room.hostName} ({room.hostRating})</span>
                        {room.guestName && <><span>·</span><span>vs {room.guestName}</span></>}
                        <span>·</span>
                        <span>{formatTime(room.createdAt)}</span>
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span className={`badge ${room.status === 'waiting' ? 'badge-jade' : 'badge-gold'}`}>
                      {room.status === 'waiting' ? '等待中' : '对局中'}
                    </span>
                    {room.status === 'waiting' && room.hostId !== currentUser?.id && (
                      <button className="btn btn-primary btn-sm" disabled={joiningRoom === room.id} onClick={(e) => { e.stopPropagation(); handleJoinRoom(room); }}>
                        {joiningRoom === room.id ? '加入中...' : '加入'}
                      </button>
                    )}
                    {room.hostId === currentUser?.id && (
                      <button className="btn btn-danger btn-sm" onClick={(e) => { e.stopPropagation(); handleDeleteRoom(room.id); }} style={{ padding: '4px 10px', fontSize: '11px' }}>
                        删除
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'players' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {onlinePlayers.length === 0 && (
                <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)', fontSize: '13px' }}>
                  暂无其他在线棋手
                </div>
              )}
              {onlinePlayers.map(player => (
                <div key={player.id} className="card" style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', transition: 'all var(--transition-fast)' }}
                  onMouseEnter={(e) => { (e.currentTarget).style.background = 'rgba(255,255,255,0.05)'; }}
                  onMouseLeave={(e) => { (e.currentTarget).style.background = ''; }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div style={{ width: '36px', height: '36px', borderRadius: '50%', background: `linear-gradient(135deg, ${levelColors[player.level] || '#78909C'}, ${levelColors[player.level] || '#78909C'}88)`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '14px', fontWeight: 700 }}>
                      {player.username[0]}
                    </div>
                    <div>
                      <div style={{ fontSize: '13px', fontWeight: 600 }}>
                        {player.username}
                        <span style={{ fontSize: '10px', marginLeft: '6px', padding: '2px 6px', borderRadius: '4px', background: `${levelColors[player.level] || '#78909C'}22`, color: levelColors[player.level] || '#78909C' }}>
                          {player.title}
                        </span>
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                        Rating: {player.rating}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    {player.id !== currentUser?.id && (
                      <button className="btn btn-primary btn-sm" disabled={invitingPlayer === player.id}
                        onClick={() => handleInvitePlayer(player)}>
                        {invitingPlayer === player.id ? '邀请中...' : '邀请对弈'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'ranked' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              {leaderboard.length === 0 && (
                <div style={{ textAlign: 'center', padding: '40px', color: 'var(--text-muted)', fontSize: '13px' }}>
                  暂无排行数据，成为第一个上榜的棋手！
                </div>
              )}
              {leaderboard.map((player, i) => (
                <div key={player.id} className="card" style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div style={{ width: '28px', height: '28px', borderRadius: '50%', background: i < 3 ? ['var(--gradient-gold)', 'linear-gradient(135deg, #C0C0C0, #A0A0A0)', 'linear-gradient(135deg, #CD7F32, #A0522D)'][i] : 'rgba(255,255,255,0.05)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '12px', fontWeight: 700, color: i < 3 ? '#1a1a2e' : 'var(--text-muted)' }}>
                    {i + 1}
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: '13px', fontWeight: 600 }}>{player.username}</div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                      {player.title} · {player.wins}胜 {player.losses}负
                    </div>
                  </div>
                  <div style={{ fontSize: '16px', fontWeight: 700, fontFamily: 'var(--font-display)', color: i < 3 ? 'var(--accent-gold)' : 'var(--text-secondary)' }}>
                    {player.rating}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Chat panel */}
      {showChat && <ChatPanel />}

      {/* Create Room Modal */}
      {showCreateRoom && (
        <CreateRoomModal
          onClose={() => setShowCreateRoom(false)}
          onCreated={() => {
            setShowCreateRoom(false);
            fetchRooms();
          }}
        />
      )}

      {/* Invitation notification */}
      {invitations.length > 0 && (
        <div style={{
          position: 'fixed', top: '20px', right: '20px', zIndex: 200,
          display: 'flex', flexDirection: 'column', gap: '10px',
          maxWidth: '360px', width: '100%',
        }}>
          {invitations.map(inv => (
            <div key={inv.id} className="card animate-fade-in-scale" style={{
              padding: '16px', border: '1px solid rgba(229, 49, 112, 0.4)',
              boxShadow: '0 8px 32px rgba(229, 49, 112, 0.15)',
              animation: 'fadeInScale 0.3s ease-out',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
                <div style={{
                  width: '36px', height: '36px', borderRadius: '50%',
                  background: 'var(--gradient-primary)', display: 'flex',
                  alignItems: 'center', justifyContent: 'center', fontSize: '14px', fontWeight: 700,
                }}>
                  {inv.fromName[0]}
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: '14px', fontWeight: 600 }}>
                    {inv.fromName} 邀请你对弈
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                    {inv.boardSize}×{inv.boardSize} · Rating {inv.fromRating}
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button className="btn btn-primary btn-sm" style={{ flex: 1 }}
                  onClick={() => handleAcceptInvitation(inv)}>
                  接受
                </button>
                <button className="btn btn-secondary btn-sm" style={{ flex: 1 }}
                  onClick={() => handleDeclineInvitation(inv)}>
                  拒绝
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Settings modal */}
      {showSettings && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', backdropFilter: 'blur(8px)' }} onClick={() => setShowSettings(false)}>
          <div className="card animate-fade-in-scale" style={{ padding: '28px', width: '380px', maxWidth: '90vw' }} onClick={e => e.stopPropagation()}>
            <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '18px', fontWeight: 700, marginBottom: '20px' }}>设置</h3>
            <div style={{ marginBottom: '16px' }}>
              <label style={{ fontSize: '13px', fontWeight: 500, marginBottom: '6px', display: 'block' }}>背景音乐 {musicEnabled ? '开启' : '关闭'}</label>
              <input type="range" min="0" max="100" value={musicVolume * 100} onChange={(e) => { const vol = parseInt(e.target.value) / 100; setMusicVolume(vol); musicEngine.setVolume(vol); }} style={{ width: '100%', accentColor: 'var(--accent-primary)' }} />
            </div>
            <div style={{ marginBottom: '16px' }}>
              <label style={{ fontSize: '13px', fontWeight: 500, marginBottom: '8px', display: 'block' }}>棋盘主题</label>
              <div style={{ display: 'flex', gap: '8px' }}>
                {([
                  { id: 'wood' as const, label: '木纹', bg: '#DEB887' },
                  { id: 'dark' as const, label: '暗夜', bg: '#2d2d3d' },
                  { id: 'jade' as const, label: '翡翠', bg: '#5a8a6a' },
                ]).map(theme => (
                  <button key={theme.id} onClick={() => setBoardTheme(theme.id)} style={{ flex: 1, padding: '10px', borderRadius: 'var(--radius-md)', border: boardTheme === theme.id ? '2px solid var(--accent-primary)' : '2px solid transparent', background: theme.bg, color: theme.id === 'dark' ? '#fff' : '#000', cursor: 'pointer', fontSize: '12px', fontWeight: 600, transition: 'all var(--transition-fast)' }}>
                    {theme.label}
                  </button>
                ))}
              </div>
            </div>
            <button className="btn btn-danger btn-sm" onClick={() => { logout(); setShowSettings(false); }} style={{ width: '100%', marginTop: '8px' }}>退出登录</button>
          </div>
        </div>
      )}
    </div>
  );
}
