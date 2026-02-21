// Go Game Engine - Complete implementation with rules enforcement
export const Stone = {
  Empty: 0,
  Black: 1,
  White: 2,
} as const;

export type Stone = (typeof Stone)[keyof typeof Stone];

export interface Position {
  row: number;
  col: number;
}

export interface Move {
  position: Position | null; // null = pass
  stone: Stone;
  captured: Position[];
  timestamp: number;
}

export interface Territory {
  black: number;
  white: number;
  blackTerritory: Set<string>;
  whiteTerritory: Set<string>;
}

export interface GameState {
  board: Stone[][];
  size: number;
  currentPlayer: Stone;
  moves: Move[];
  capturedByBlack: number;
  capturedByWhite: number;
  koPoint: Position | null;
  consecutivePasses: number;
  isGameOver: boolean;
  winner: Stone | null;
  territory: Territory | null;
}

export class GoGame {
  private board: Stone[][];
  private size: number;
  private currentPlayer: Stone;
  private moves: Move[];
  private capturedByBlack: number;
  private capturedByWhite: number;
  private koPoint: Position | null;
  private consecutivePasses: number;
  private isGameOver: boolean;
  private winner: Stone | null;
  private komi: number;

  constructor(size: number = 19, komi: number = 6.5) {
    this.size = size;
    this.komi = komi;
    this.board = Array.from({ length: size }, () => Array(size).fill(Stone.Empty));
    this.currentPlayer = Stone.Black;
    this.moves = [];
    this.capturedByBlack = 0;
    this.capturedByWhite = 0;
    this.koPoint = null;
    this.consecutivePasses = 0;
    this.isGameOver = false;
    this.winner = null;
  }

  getState(): GameState {
    return {
      board: this.board.map(row => [...row]),
      size: this.size,
      currentPlayer: this.currentPlayer,
      moves: [...this.moves],
      capturedByBlack: this.capturedByBlack,
      capturedByWhite: this.capturedByWhite,
      koPoint: this.koPoint,
      consecutivePasses: this.consecutivePasses,
      isGameOver: this.isGameOver,
      winner: this.winner,
      territory: this.isGameOver ? this.calculateTerritory() : null,
    };
  }

  isValidMove(row: number, col: number): boolean {
    if (this.isGameOver) return false;
    if (row < 0 || row >= this.size || col < 0 || col >= this.size) return false;
    if (this.board[row][col] !== Stone.Empty) return false;

    // Ko rule
    if (this.koPoint && this.koPoint.row === row && this.koPoint.col === col) {
      return false;
    }

    // Check if move is suicidal
    const testBoard = this.board.map(r => [...r]);
    testBoard[row][col] = this.currentPlayer;

    // First check if this move captures any opponent stones
    const opponent = this.currentPlayer === Stone.Black ? Stone.White : Stone.Black;
    const neighbors = this.getNeighbors(row, col);
    let captures = false;

    for (const n of neighbors) {
      if (testBoard[n.row][n.col] === opponent) {
        const group = this.getGroup(n.row, n.col, testBoard);
        if (this.getLiberties(group, testBoard).length === 0) {
          captures = true;
          break;
        }
      }
    }

    if (captures) return true;

    // If no captures, check if the stone itself has liberties
    const ownGroup = this.getGroup(row, col, testBoard);
    return this.getLiberties(ownGroup, testBoard).length > 0;
  }

  placeStone(row: number, col: number): Move | null {
    if (!this.isValidMove(row, col)) return null;

    this.board[row][col] = this.currentPlayer;

    // Capture opponent stones
    const opponent = this.currentPlayer === Stone.Black ? Stone.White : Stone.Black;
    const captured: Position[] = [];
    const neighbors = this.getNeighbors(row, col);

    for (const n of neighbors) {
      if (this.board[n.row][n.col] === opponent) {
        const group = this.getGroup(n.row, n.col, this.board);
        if (this.getLiberties(group, this.board).length === 0) {
          for (const pos of group) {
            this.board[pos.row][pos.col] = Stone.Empty;
            captured.push(pos);
          }
        }
      }
    }

    // Update captures count
    if (this.currentPlayer === Stone.Black) {
      this.capturedByBlack += captured.length;
    } else {
      this.capturedByWhite += captured.length;
    }

    // Ko detection
    this.koPoint = null;
    if (captured.length === 1) {
      const newGroup = this.getGroup(row, col, this.board);
      if (newGroup.length === 1 && this.getLiberties(newGroup, this.board).length === 1) {
        this.koPoint = captured[0];
      }
    }

    const move: Move = {
      position: { row, col },
      stone: this.currentPlayer,
      captured,
      timestamp: Date.now(),
    };

    this.moves.push(move);
    this.currentPlayer = opponent;
    this.consecutivePasses = 0;

    return move;
  }

  pass(): Move {
    const move: Move = {
      position: null,
      stone: this.currentPlayer,
      captured: [],
      timestamp: Date.now(),
    };

    this.moves.push(move);
    this.consecutivePasses++;
    this.koPoint = null;

    if (this.consecutivePasses >= 2) {
      this.endGame();
    } else {
      this.currentPlayer = this.currentPlayer === Stone.Black ? Stone.White : Stone.Black;
    }

    return move;
  }

  resign(): void {
    this.isGameOver = true;
    this.winner = this.currentPlayer === Stone.Black ? Stone.White : Stone.Black;
  }

  private endGame(): void {
    this.isGameOver = true;
    const territory = this.calculateTerritory();
    const blackScore = territory.black + this.capturedByBlack;
    const whiteScore = territory.white + this.capturedByWhite + this.komi;

    if (blackScore > whiteScore) {
      this.winner = Stone.Black;
    } else if (whiteScore > blackScore) {
      this.winner = Stone.White;
    } else {
      this.winner = Stone.White; // White wins ties due to komi
    }
  }

  calculateTerritory(): Territory {
    const visited = new Set<string>();
    const blackTerritory = new Set<string>();
    const whiteTerritory = new Set<string>();

    for (let row = 0; row < this.size; row++) {
      for (let col = 0; col < this.size; col++) {
        const key = `${row},${col}`;
        if (this.board[row][col] !== Stone.Empty || visited.has(key)) continue;

        const region: Position[] = [];
        const borders = new Set<Stone>();
        this.floodFill(row, col, visited, region, borders);

        if (borders.size === 1) {
          const owner = borders.values().next().value;
          for (const pos of region) {
            const posKey = `${pos.row},${pos.col}`;
            if (owner === Stone.Black) {
              blackTerritory.add(posKey);
            } else if (owner === Stone.White) {
              whiteTerritory.add(posKey);
            }
          }
        }
      }
    }

    return {
      black: blackTerritory.size,
      white: whiteTerritory.size,
      blackTerritory,
      whiteTerritory,
    };
  }

  private floodFill(
    row: number,
    col: number,
    visited: Set<string>,
    region: Position[],
    borders: Set<Stone>
  ): void {
    const key = `${row},${col}`;
    if (visited.has(key)) return;
    if (row < 0 || row >= this.size || col < 0 || col >= this.size) return;

    if (this.board[row][col] !== Stone.Empty) {
      borders.add(this.board[row][col]);
      return;
    }

    visited.add(key);
    region.push({ row, col });

    this.floodFill(row - 1, col, visited, region, borders);
    this.floodFill(row + 1, col, visited, region, borders);
    this.floodFill(row, col - 1, visited, region, borders);
    this.floodFill(row, col + 1, visited, region, borders);
  }

  private getNeighbors(row: number, col: number): Position[] {
    const neighbors: Position[] = [];
    if (row > 0) neighbors.push({ row: row - 1, col });
    if (row < this.size - 1) neighbors.push({ row: row + 1, col });
    if (col > 0) neighbors.push({ row, col: col - 1 });
    if (col < this.size - 1) neighbors.push({ row, col: col + 1 });
    return neighbors;
  }

  private getGroup(row: number, col: number, board: Stone[][]): Position[] {
    const color = board[row][col];
    if (color === Stone.Empty) return [];

    const group: Position[] = [];
    const visited = new Set<string>();
    const stack: Position[] = [{ row, col }];

    while (stack.length > 0) {
      const pos = stack.pop()!;
      const key = `${pos.row},${pos.col}`;
      if (visited.has(key)) continue;
      if (board[pos.row][pos.col] !== color) continue;

      visited.add(key);
      group.push(pos);

      for (const n of this.getNeighbors(pos.row, pos.col)) {
        const nKey = `${n.row},${n.col}`;
        if (!visited.has(nKey)) {
          stack.push(n);
        }
      }
    }

    return group;
  }

  private getLiberties(group: Position[], board: Stone[][]): Position[] {
    const liberties: Position[] = [];
    const seen = new Set<string>();

    for (const pos of group) {
      for (const n of this.getNeighbors(pos.row, pos.col)) {
        const key = `${n.row},${n.col}`;
        if (!seen.has(key) && board[n.row][n.col] === Stone.Empty) {
          seen.add(key);
          liberties.push(n);
        }
      }
    }

    return liberties;
  }

  // Serialization for network play
  serialize(): string {
    return JSON.stringify({
      board: this.board,
      size: this.size,
      currentPlayer: this.currentPlayer,
      moves: this.moves,
      capturedByBlack: this.capturedByBlack,
      capturedByWhite: this.capturedByWhite,
      koPoint: this.koPoint,
      consecutivePasses: this.consecutivePasses,
      isGameOver: this.isGameOver,
      winner: this.winner,
      komi: this.komi,
    });
  }

  static deserialize(data: string): GoGame {
    const parsed = JSON.parse(data);
    const game = new GoGame(parsed.size, parsed.komi);
    game.board = parsed.board;
    game.currentPlayer = parsed.currentPlayer;
    game.moves = parsed.moves;
    game.capturedByBlack = parsed.capturedByBlack;
    game.capturedByWhite = parsed.capturedByWhite;
    game.koPoint = parsed.koPoint;
    game.consecutivePasses = parsed.consecutivePasses;
    game.isGameOver = parsed.isGameOver;
    game.winner = parsed.winner;
    return game;
  }
}
