import { useEffect } from 'react';
import { useStore } from './store/gameStore';
import { musicEngine } from './utils/audio';
import Background from './components/Background';
import LobbyRealtime from './components/LobbyRealtime';
import LoginPage from './pages/LoginPage';
import LobbyPage from './pages/LobbyPage';
import GamePage from './pages/GamePage';
import OnlineGamePage from './pages/OnlineGamePage';
import ProfilePage from './pages/ProfilePage';

export default function App() {
  const { currentPage, isLoggedIn, musicEnabled, musicVolume } = useStore();

  useEffect(() => {
    if (musicEnabled && isLoggedIn) {
      musicEngine.setVolume(musicVolume);
    }
  }, [musicEnabled, musicVolume, isLoggedIn]);

  // Prevent pull-to-refresh on mobile
  useEffect(() => {
    document.body.style.overscrollBehavior = 'none';
    // Prevent double-tap zoom
    let lastTouchEnd = 0;
    const handler = (e: TouchEvent) => {
      const now = Date.now();
      if (now - lastTouchEnd <= 300) e.preventDefault();
      lastTouchEnd = now;
    };
    document.addEventListener('touchend', handler, { passive: false });
    return () => document.removeEventListener('touchend', handler);
  }, []);

  const renderPage = () => {
    if (!isLoggedIn) return <LoginPage />;

    switch (currentPage) {
      case 'login': return <LobbyPage />;
      case 'lobby': return <LobbyPage />;
      case 'game': return <GamePage />;
      case 'onlineGame': return <OnlineGamePage />;
      case 'profile': return <ProfilePage />;
      default: return <LobbyPage />;
    }
  };

  return (
    <>
      <Background />
      {isLoggedIn && <LobbyRealtime />}
      {renderPage()}
    </>
  );
}
