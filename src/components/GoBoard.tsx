import { useCallback, useRef, useState, useEffect } from 'react';
import { Stone } from '../engine/GoGame';
import { useStore } from '../store/gameStore';
import { playStoneSound } from '../utils/audio';

const STAR_POINTS: Record<number, [number, number][]> = {
  9: [[2, 2], [2, 6], [4, 4], [6, 2], [6, 6]],
  13: [[3, 3], [3, 9], [6, 6], [9, 3], [9, 9]],
  19: [
    [3, 3], [3, 9], [3, 15],
    [9, 3], [9, 9], [9, 15],
    [15, 3], [15, 9], [15, 15],
  ],
};

interface GoBoardProps {
  // For online mode: external handler instead of local store
  onPlaceStone?: (row: number, col: number) => void;
  disabled?: boolean;
}

export default function GoBoard({ onPlaceStone, disabled }: GoBoardProps) {
  const { gameState, placeStone, lastMovePosition, sfxEnabled, boardTheme } = useStore();
  const [hoverPos, setHoverPos] = useState<{ row: number; col: number } | null>(null);
  // Mobile: tap-to-select then confirm
  const [selectedPos, setSelectedPos] = useState<{ row: number; col: number } | null>(null);
  const [captureAnimations, setCaptureAnimations] = useState<Array<{ row: number; col: number; id: number }>>([]);
  const [dropAnimations, setDropAnimations] = useState<Array<{ row: number; col: number; id: number }>>([]);
  const [boardPx, setBoardPx] = useState(600);
  const boardRef = useRef<HTMLDivElement>(null);
  const animIdRef = useRef(0);
  const isMobile = typeof window !== 'undefined' && ('ontouchstart' in window || window.innerWidth < 768);

  // Responsive board sizing
  useEffect(() => {
    const calculateSize = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      if (vw < 768) {
        // Mobile: board takes full width minus small padding
        setBoardPx(Math.min(vw - 16, vh - 180));
      } else {
        // Desktop
        setBoardPx(Math.min(vw - 380, vh - 160, 680));
      }
    };
    calculateSize();
    window.addEventListener('resize', calculateSize);
    return () => window.removeEventListener('resize', calculateSize);
  }, []);

  if (!gameState) return null;

  const size = gameState.size;
  const padding = boardPx < 400 ? 16 : 28;
  const cellSize = (boardPx - padding * 2) / (size - 1);

  const boardColors = {
    wood: {
      bg: 'linear-gradient(135deg, #DEB887 0%, #D2A86E 30%, #C49A5C 60%, #DEB887 100%)',
      line: '#2C1810',
      starPoint: '#2C1810',
    },
    dark: {
      bg: 'linear-gradient(135deg, #2d2d3d 0%, #1e1e2e 30%, #252538 60%, #2d2d3d 100%)',
      line: 'rgba(255,255,255,0.25)',
      starPoint: 'rgba(255,255,255,0.3)',
    },
    jade: {
      bg: 'linear-gradient(135deg, #5a8a6a 0%, #4a7a5a 30%, #3d6d4d 60%, #5a8a6a 100%)',
      line: '#1a3a2a',
      starPoint: '#1a3a2a',
    },
  };
  const colors = boardColors[boardTheme];

  const doPlaceStone = useCallback((row: number, col: number) => {
    if (!gameState || gameState.isGameOver || disabled) return;
    if (gameState.board[row][col] !== Stone.Empty) return;

    let move;
    if (onPlaceStone) {
      // Online mode - delegate to parent
      onPlaceStone(row, col);
      // Animations are triggered when gameState updates
      return;
    } else {
      move = placeStone(row, col);
    }

    if (move) {
      if (sfxEnabled) playStoneSound(move.captured.length > 0);
      const dropId = ++animIdRef.current;
      setDropAnimations(prev => [...prev, { row, col, id: dropId }]);
      setTimeout(() => setDropAnimations(prev => prev.filter(a => a.id !== dropId)), 400);
      if (move.captured.length > 0) {
        const captureId = ++animIdRef.current;
        const captures = move.captured.map(pos => ({ row: pos.row, col: pos.col, id: captureId + pos.row * 100 + pos.col }));
        setCaptureAnimations(prev => [...prev, ...captures]);
        setTimeout(() => setCaptureAnimations(prev => prev.filter(a => !captures.find(c => c.id === a.id))), 500);
      }
    }
  }, [gameState, placeStone, onPlaceStone, sfxEnabled, disabled]);

  // Play sound on external game state changes (online mode)
  const prevMovesLen = useRef(gameState.moves.length);
  useEffect(() => {
    if (onPlaceStone && gameState.moves.length > prevMovesLen.current) {
      if (sfxEnabled) playStoneSound(false);
      const lastMove = gameState.moves[gameState.moves.length - 1];
      if (lastMove?.position) {
        const dropId = ++animIdRef.current;
        setDropAnimations(prev => [...prev, { row: lastMove.position!.row, col: lastMove.position!.col, id: dropId }]);
        setTimeout(() => setDropAnimations(prev => prev.filter(a => a.id !== dropId)), 400);
      }
    }
    prevMovesLen.current = gameState.moves.length;
  }, [gameState.moves.length, onPlaceStone, sfxEnabled]);

  const handleInteraction = useCallback((row: number, col: number) => {
    if (!gameState || gameState.isGameOver || disabled) return;
    if (gameState.board[row][col] !== Stone.Empty) return;

    if (isMobile) {
      // Mobile: first tap selects, second tap on same pos confirms
      if (selectedPos && selectedPos.row === row && selectedPos.col === col) {
        doPlaceStone(row, col);
        setSelectedPos(null);
      } else {
        setSelectedPos({ row, col });
      }
    } else {
      doPlaceStone(row, col);
    }
  }, [gameState, disabled, isMobile, selectedPos, doPlaceStone]);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (isMobile || !boardRef.current || !gameState || gameState.isGameOver || disabled) return;
    const rect = boardRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left - padding;
    const y = e.clientY - rect.top - padding;
    const col = Math.round(x / cellSize);
    const row = Math.round(y / cellSize);
    if (row >= 0 && row < size && col >= 0 && col < size) {
      setHoverPos({ row, col });
    } else {
      setHoverPos(null);
    }
  }, [gameState, size, cellSize, isMobile, disabled, padding]);

  // Touch handler: find nearest intersection
  const handleTouch = useCallback((e: React.TouchEvent) => {
    if (!boardRef.current || !gameState || gameState.isGameOver || disabled) return;
    e.preventDefault();
    const touch = e.touches[0] || e.changedTouches[0];
    const rect = boardRef.current.getBoundingClientRect();
    const x = touch.clientX - rect.left - padding;
    const y = touch.clientY - rect.top - padding;
    const col = Math.round(x / cellSize);
    const row = Math.round(y / cellSize);
    if (row >= 0 && row < size && col >= 0 && col < size) {
      handleInteraction(row, col);
    }
  }, [gameState, size, cellSize, disabled, handleInteraction, padding]);

  const territory = gameState.territory;
  const showCoords = boardPx >= 350;
  const stoneSize = cellSize * 0.92;
  const ghostPos = isMobile ? selectedPos : hoverPos;

  return (
    <div style={{ position: 'relative', display: 'inline-block', touchAction: 'none' }}>
      {/* Shadow */}
      <div style={{
        position: 'absolute', top: 6, left: 6, right: -6, bottom: -6,
        borderRadius: '8px', background: 'rgba(0,0,0,0.35)', filter: 'blur(12px)',
      }} />

      <div
        ref={boardRef}
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHoverPos(null)}
        onTouchStart={handleTouch}
        style={{
          position: 'relative',
          width: boardPx,
          height: boardPx,
          background: colors.bg,
          borderRadius: '8px',
          cursor: gameState.isGameOver || disabled ? 'default' : 'pointer',
          boxShadow: '0 4px 30px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.15)',
          border: '2px solid rgba(0,0,0,0.2)',
          touchAction: 'none',
          userSelect: 'none',
          WebkitUserSelect: 'none',
        }}
      >
        {/* Wood grain */}
        {boardTheme === 'wood' && (
          <div style={{
            position: 'absolute', inset: 0, borderRadius: '6px', pointerEvents: 'none',
            background: 'repeating-linear-gradient(90deg, transparent, transparent 2px, rgba(139,90,43,0.05) 2px, rgba(139,90,43,0.05) 4px)',
          }} />
        )}

        {/* SVG grid */}
        <svg style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
          viewBox={`0 0 ${boardPx} ${boardPx}`}>
          {Array.from({ length: size }).map((_, i) => (
            <g key={i}>
              <line x1={padding} y1={padding + i * cellSize} x2={padding + (size - 1) * cellSize} y2={padding + i * cellSize}
                stroke={colors.line} strokeWidth={i === 0 || i === size - 1 ? 1.2 : 0.7} opacity={0.8} />
              <line x1={padding + i * cellSize} y1={padding} x2={padding + i * cellSize} y2={padding + (size - 1) * cellSize}
                stroke={colors.line} strokeWidth={i === 0 || i === size - 1 ? 1.2 : 0.7} opacity={0.8} />
            </g>
          ))}
          {(STAR_POINTS[size] || []).map(([r, c], i) => (
            <circle key={`star-${i}`} cx={padding + c * cellSize} cy={padding + r * cellSize}
              r={cellSize > 25 ? 3.5 : 2} fill={colors.starPoint} opacity={0.8} />
          ))}
          {showCoords && Array.from({ length: size }).map((_, i) => {
            const letter = String.fromCharCode(65 + (i >= 8 ? i + 1 : i));
            const fs = boardPx < 500 ? 7 : 9;
            return (
              <g key={`coord-${i}`}>
                <text x={padding + i * cellSize} y={padding < 20 ? 8 : 12} textAnchor="middle" fontSize={fs} fill={colors.line} opacity={0.5} fontFamily="var(--font-body)">{letter}</text>
                <text x={padding + i * cellSize} y={boardPx - (padding < 20 ? 2 : 4)} textAnchor="middle" fontSize={fs} fill={colors.line} opacity={0.5} fontFamily="var(--font-body)">{letter}</text>
                <text x={padding < 20 ? 6 : 8} y={padding + i * cellSize + 3} textAnchor="middle" fontSize={fs} fill={colors.line} opacity={0.5} fontFamily="var(--font-body)">{size - i}</text>
                <text x={boardPx - (padding < 20 ? 6 : 8)} y={padding + i * cellSize + 3} textAnchor="middle" fontSize={fs} fill={colors.line} opacity={0.5} fontFamily="var(--font-body)">{size - i}</text>
              </g>
            );
          })}
        </svg>

        {/* Territory markers */}
        {territory && Array.from(territory.blackTerritory).map(key => {
          const [r, c] = key.split(',').map(Number);
          return <div key={`tb-${key}`} style={{ position: 'absolute', left: padding + c * cellSize - 4, top: padding + r * cellSize - 4, width: 8, height: 8, borderRadius: '50%', background: 'rgba(0,0,0,0.5)', border: '1px solid rgba(0,0,0,0.8)' }} />;
        })}
        {territory && Array.from(territory.whiteTerritory).map(key => {
          const [r, c] = key.split(',').map(Number);
          return <div key={`tw-${key}`} style={{ position: 'absolute', left: padding + c * cellSize - 4, top: padding + r * cellSize - 4, width: 8, height: 8, borderRadius: '50%', background: 'rgba(255,255,255,0.5)', border: '1px solid rgba(255,255,255,0.8)' }} />;
        })}

        {/* Stones */}
        {gameState.board.map((row, r) =>
          row.map((stone, c) => {
            if (stone === Stone.Empty) return null;
            const isLastMove = lastMovePosition?.row === r && lastMovePosition?.col === c;
            const isDrop = dropAnimations.some(a => a.row === r && a.col === c);
            return (
              <div key={`stone-${r}-${c}`} className={isDrop ? 'animate-stone-drop' : ''}
                style={{
                  position: 'absolute',
                  left: padding + c * cellSize - stoneSize / 2,
                  top: padding + r * cellSize - stoneSize / 2,
                  width: stoneSize, height: stoneSize, borderRadius: '50%',
                  background: stone === Stone.Black
                    ? 'radial-gradient(circle at 35% 30%, #555 0%, #222 40%, #111 100%)'
                    : 'radial-gradient(circle at 35% 30%, #fff 0%, #f0f0ea 40%, #d8d8d0 100%)',
                  boxShadow: stone === Stone.Black
                    ? '2px 2px 4px rgba(0,0,0,0.5), inset -1px -1px 2px rgba(255,255,255,0.1)'
                    : '2px 2px 4px rgba(0,0,0,0.3), inset -1px -1px 2px rgba(0,0,0,0.05)',
                  zIndex: 2,
                  transition: isDrop ? 'none' : 'all 0.15s ease',
                }}>
                {isLastMove && (
                  <div style={{
                    position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)',
                    width: stoneSize * 0.3, height: stoneSize * 0.3, borderRadius: '50%',
                    background: '#e53170', boxShadow: '0 0 6px rgba(229, 49, 112, 0.6)',
                  }} />
                )}
              </div>
            );
          })
        )}

        {/* Capture anims */}
        {captureAnimations.map(a => (
          <div key={`capture-${a.id}`} className="animate-stone-capture"
            style={{ position: 'absolute', left: padding + a.col * cellSize - stoneSize / 2, top: padding + a.row * cellSize - stoneSize / 2, width: stoneSize, height: stoneSize, borderRadius: '50%', background: 'rgba(229, 49, 112, 0.6)', zIndex: 3, pointerEvents: 'none' }} />
        ))}

        {/* Ghost stone (hover on desktop, selected on mobile) */}
        {ghostPos && !gameState.isGameOver && !disabled && gameState.board[ghostPos.row][ghostPos.col] === Stone.Empty && (
          <div style={{
            position: 'absolute',
            left: padding + ghostPos.col * cellSize - stoneSize / 2,
            top: padding + ghostPos.row * cellSize - stoneSize / 2,
            width: stoneSize, height: stoneSize, borderRadius: '50%',
            background: gameState.currentPlayer === Stone.Black
              ? 'radial-gradient(circle at 35% 30%, rgba(85,85,85,0.5) 0%, rgba(34,34,34,0.5) 100%)'
              : 'radial-gradient(circle at 35% 30%, rgba(255,255,255,0.5) 0%, rgba(216,216,208,0.5) 100%)',
            zIndex: 5,
            border: isMobile && selectedPos ? '2px solid var(--accent-primary)' : 'none',
            boxShadow: isMobile && selectedPos ? '0 0 12px rgba(229, 49, 112, 0.5)' : 'none',
            animation: isMobile && selectedPos ? 'glowPulse 1.2s ease-in-out infinite' : 'none',
            pointerEvents: 'none',
          }} />
        )}

        {/* Mobile: confirm button floating near selected position */}
        {isMobile && selectedPos && !gameState.isGameOver && !disabled && gameState.board[selectedPos.row][selectedPos.col] === Stone.Empty && (
          <div style={{
            position: 'absolute',
            left: Math.min(Math.max(padding + selectedPos.col * cellSize - 30, 4), boardPx - 64),
            top: padding + selectedPos.row * cellSize + stoneSize / 2 + 8,
            zIndex: 10,
            display: 'flex',
            gap: '6px',
          }}>
            <button
              onClick={(e) => { e.stopPropagation(); doPlaceStone(selectedPos.row, selectedPos.col); setSelectedPos(null); }}
              style={{
                padding: '6px 14px', borderRadius: '20px', border: 'none', fontSize: '12px', fontWeight: 700,
                background: 'var(--gradient-primary)', color: 'white', cursor: 'pointer',
                boxShadow: '0 2px 10px rgba(229,49,112,0.4)',
              }}>
              确认
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); setSelectedPos(null); }}
              style={{
                padding: '6px 10px', borderRadius: '20px', border: '1px solid rgba(255,255,255,0.2)', fontSize: '12px',
                background: 'rgba(0,0,0,0.6)', color: 'white', cursor: 'pointer',
              }}>
              取消
            </button>
          </div>
        )}

        {/* Click/Tap areas */}
        {!isMobile && Array.from({ length: size }).map((_, r) =>
          Array.from({ length: size }).map((_, c) => (
            <div key={`click-${r}-${c}`} onClick={() => handleInteraction(r, c)}
              style={{
                position: 'absolute', left: padding + c * cellSize - cellSize / 2, top: padding + r * cellSize - cellSize / 2,
                width: cellSize, height: cellSize, zIndex: 4,
                cursor: gameState.isGameOver || disabled ? 'default' : 'pointer',
              }} />
          ))
        )}
      </div>
    </div>
  );
}
