/**
 * Curated Khun Phaen (Klotski / Huarong Dao) starting layouts.
 * Every layout and its optimal move count (par) is verified by solver.js.
 */

function makePiece(id, type, x, y, name = '') {
  const dims = {
    K: { w: 2, h: 2 },
    V: { w: 1, h: 2 },
    H: { w: 2, h: 1 },
    S: { w: 1, h: 1 },
  };
  const { w, h } = dims[type];
  return { id, type, x, y, w, h, name };
}

export const LEVELS = [
  {
    id: 'cellblock-warmup',
    name: 'Cellblock Warmup',
    subtitle: 'Learn how to weave past the prison guards',
    difficulty: 'Beginner',
    par: 15,
    pieces: [
      makePiece('K', 'K', 1, 0, 'Khun Phaen'),
      makePiece('V1', 'V', 0, 0),
      makePiece('V2', 'V', 3, 0),
      makePiece('H1', 'H', 1, 2),
      makePiece('S1', 'S', 0, 2),
      makePiece('S2', 'S', 3, 2),
      makePiece('V3', 'V', 0, 3),
      makePiece('V4', 'V', 3, 3),
    ],
  },
  {
    id: 'courtyard-guards',
    name: 'Courtyard Guards',
    subtitle: 'Six nimble sentries surround the inner courtyard',
    difficulty: 'Easy',
    par: 28,
    pieces: [
      makePiece('K', 'K', 1, 0, 'Khun Phaen'),
      makePiece('V1', 'V', 0, 0),
      makePiece('V2', 'V', 3, 0),
      makePiece('V3', 'V', 0, 2),
      makePiece('V4', 'V', 3, 2),
      makePiece('S1', 'S', 1, 2),
      makePiece('S2', 'S', 2, 2),
      makePiece('S3', 'S', 1, 3),
      makePiece('S4', 'S', 2, 3),
      makePiece('S5', 'S', 0, 4),
      makePiece('S6', 'S', 3, 4),
    ],
  },
  {
    id: 'watchtower',
    name: 'Watchtower',
    subtitle: 'An asymmetric blockade with tight corridors',
    difficulty: 'Medium',
    par: 52,
    pieces: [
      makePiece('K', 'K', 1, 0, 'Khun Phaen'),
      makePiece('V1', 'V', 0, 0),
      makePiece('S1', 'S', 3, 0),
      makePiece('S2', 'S', 3, 1),
      makePiece('V2', 'V', 0, 2),
      makePiece('V3', 'V', 1, 2),
      makePiece('H1', 'H', 2, 2),
      makePiece('V4', 'V', 3, 3),
      makePiece('S3', 'S', 0, 4),
      makePiece('S4', 'S', 1, 4),
    ],
  },
  {
    id: 'classic-khun-phaen',
    name: 'Khun Phaen Classic',
    subtitle: 'The legendary 81-move Thai prison escape',
    difficulty: 'Classic',
    par: 81,
    pieces: [
      makePiece('K', 'K', 1, 0, 'Khun Phaen'),
      makePiece('V1', 'V', 0, 0),
      makePiece('V2', 'V', 3, 0),
      makePiece('V3', 'V', 0, 2),
      makePiece('V4', 'V', 3, 2),
      makePiece('H1', 'H', 1, 2),
      makePiece('S1', 'S', 1, 3),
      makePiece('S2', 'S', 2, 3),
      makePiece('S3', 'S', 0, 4),
      makePiece('S4', 'S', 3, 4),
    ],
  },
  {
    id: 'iron-citadel',
    name: 'Iron Citadel',
    subtitle: 'Three locked crossbars test true puzzle mastery',
    difficulty: 'Master',
    par: 103,
    pieces: [
      makePiece('K', 'K', 1, 0, 'Khun Phaen'),
      makePiece('V1', 'V', 0, 0),
      makePiece('V2', 'V', 3, 0),
      makePiece('H1', 'H', 0, 2),
      makePiece('H2', 'H', 2, 2),
      makePiece('H3', 'H', 1, 3),
      makePiece('S1', 'S', 0, 3),
      makePiece('S2', 'S', 3, 3),
      makePiece('S3', 'S', 0, 4),
      makePiece('S4', 'S', 3, 4),
    ],
  },
];

export const DEFAULT_LEVEL_ID = 'classic-khun-phaen';

export function clonePieces(pieces) {
  return pieces.map((p) => ({ ...p }));
}
