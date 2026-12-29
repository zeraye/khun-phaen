/**
 * Khun Phaen (Klotski / Huarong Dao) Optimal BFS Solver
 *
 * Uses a 20-character canonical grid key (piece types 'K','V','H','S','.')
 * which is lossless for 4x5 Klotski boards and collapses identical piece permutations.
 * Counts consecutive slides of a single piece (including 2-cell slides and L-turns) as 1 move.
 */

export const BOARD_COLS = 4;
export const BOARD_ROWS = 5;

const DIRS = [
  [0, -1],
  [0, 1],
  [-1, 0],
  [1, 0],
];

/**
 * Build a 20-cell occupancy array (-1 = empty, >= 0 = piece index).
 */
export function buildGrid(pieces) {
  const grid = new Int8Array(BOARD_COLS * BOARD_ROWS).fill(-1);
  for (let i = 0; i < pieces.length; i++) {
    const p = pieces[i];
    for (let dy = 0; dy < p.h; dy++) {
      for (let dx = 0; dx < p.w; dx++) {
        grid[(p.y + dy) * BOARD_COLS + (p.x + dx)] = i;
      }
    }
  }
  return grid;
}

/**
 * Check if piece at index `pieceIdx` can occupy `(nx, ny)` given `grid`.
 */
export function canPlace(grid, pieceIdx, nx, ny, w, h) {
  if (nx < 0 || ny < 0 || nx + w > BOARD_COLS || ny + h > BOARD_ROWS) {
    return false;
  }
  for (let dy = 0; dy < h; dy++) {
    const rowOffset = (ny + dy) * BOARD_COLS;
    for (let dx = 0; dx < w; dx++) {
      const occ = grid[rowOffset + nx + dx];
      if (occ !== -1 && occ !== pieceIdx) {
        return false;
      }
    }
  }
  return true;
}

/**
 * Compute all valid destinations `{ x, y, path }` reachable by moving `pieceIdx`
 * continuously in one turn (without moving any other piece).
 * `path` is an array of intermediate `{ x, y }` steps excluding the start.
 */
export function getReachableDestinations(pieces, pieceIdx, prebuiltGrid = null) {
  const grid = prebuiltGrid || buildGrid(pieces);
  const p = pieces[pieceIdx];
  const visited = new Uint8Array(BOARD_COLS * BOARD_ROWS);
  const startKey = p.y * BOARD_COLS + p.x;
  visited[startKey] = 1;

  const queue = [{ x: p.x, y: p.y, path: [] }];
  const results = [];

  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    for (let d = 0; d < 4; d++) {
      const nx = cur.x + DIRS[d][0];
      const ny = cur.y + DIRS[d][1];
      if (nx < 0 || ny < 0 || nx + p.w > BOARD_COLS || ny + p.h > BOARD_ROWS) {
        continue;
      }
      const key = ny * BOARD_COLS + nx;
      if (visited[key]) continue;
      if (!canPlace(grid, pieceIdx, nx, ny, p.w, p.h)) continue;

      visited[key] = 1;
      const nextPath = [...cur.path, { x: nx, y: ny }];
      const node = { x: nx, y: ny, path: nextPath };
      queue.push(node);
      results.push(node);
    }
  }

  return results;
}

/**
 * Canonical 20-char string key of a board state by piece type.
 */
function encodeState(pieces) {
  const chars = new Array(BOARD_COLS * BOARD_ROWS).fill('.');
  for (let i = 0; i < pieces.length; i++) {
    const p = pieces[i];
    const ch = p.type;
    for (let dy = 0; dy < p.h; dy++) {
      const rowOffset = (p.y + dy) * BOARD_COLS;
      for (let dx = 0; dx < p.w; dx++) {
        chars[rowOffset + p.x + dx] = ch;
      }
    }
  }
  return chars.join('');
}

/**
 * Check if Khun Phaen ('K') is positioned at the exit threshold (x=1, y=3).
 */
export function isSolved(pieces) {
  for (let i = 0; i < pieces.length; i++) {
    if (pieces[i].type === 'K') {
      return pieces[i].x === 1 && pieces[i].y === 3;
    }
  }
  return false;
}

/**
 * Solve the current board state optimally (minimum single-piece moves).
 *
 * Returns:
 *   {
 *     solvable: boolean,
 *     moves: Array<{ pieceId: string, fromX: number, fromY: number, toX: number, toY: number, path: Array<{x,y}> }>,
 *     statesExplored: number,
 *     elapsedMs: number
 *   }
 */
export function solveBoard(initialPieces, maxStates = 120000) {
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();

  const startPieces = initialPieces.map((p) => ({ ...p }));
  if (isSolved(startPieces)) {
    return {
      solvable: true,
      moves: [],
      statesExplored: 1,
      elapsedMs: 0,
    };
  }

  const startKey = encodeState(startPieces);
  const visited = new Set([startKey]);

  // Store lightweight nodes in arrays for low GC overhead
  const states = [startPieces];
  const parentIdx = [-1];
  const moveTaken = [null];

  let solvedIdx = -1;

  for (let head = 0; head < states.length; head++) {
    if (states.length > maxStates) break;

    const curPieces = states[head];
    const grid = buildGrid(curPieces);

    for (let i = 0; i < curPieces.length; i++) {
      const p = curPieces[i];
      const dests = getReachableDestinations(curPieces, i, grid);
      for (let j = 0; j < dests.length; j++) {
        const dest = dests[j];

        // Create next pieces array sharing unchanged piece objects
        const nextPieces = curPieces.slice();
        nextPieces[i] = { ...p, x: dest.x, y: dest.y };

        const key = encodeState(nextPieces);
        if (visited.has(key)) continue;
        visited.add(key);

        const nextIdx = states.length;
        states.push(nextPieces);
        parentIdx.push(head);
        moveTaken.push({
          pieceId: p.id,
          fromX: p.x,
          fromY: p.y,
          toX: dest.x,
          toY: dest.y,
          path: dest.path,
        });

        if (p.type === 'K' && dest.x === 1 && dest.y === 3) {
          solvedIdx = nextIdx;
          break;
        }
      }
      if (solvedIdx !== -1) break;
    }
    if (solvedIdx !== -1) break;
  }

  const elapsedMs = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;

  if (solvedIdx === -1) {
    return {
      solvable: false,
      moves: [],
      statesExplored: states.length,
      elapsedMs,
    };
  }

  const moves = [];
  let cur = solvedIdx;
  while (parentIdx[cur] !== -1) {
    moves.push(moveTaken[cur]);
    cur = parentIdx[cur];
  }
  moves.reverse();

  return {
    solvable: true,
    moves,
    statesExplored: states.length,
    elapsedMs,
  };
}
