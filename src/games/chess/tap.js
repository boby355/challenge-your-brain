// What one touch on the board means. No snapping: a doubtful touch chooses nothing.
export const EDGE_PX = 4;       // closer than this to a line is doubtful

// hit: the point on the board in squares (x, y from 0 to 8, y from the far side),
// or null. size: that square's width and height on screen in CSS pixels.
// pieceSquare: the square of the nearest piece the finger's ray touches.
export function readTap(hit, size, pieceSquare) {
  const inside = hit && hit.x >= 0 && hit.x < 8 && hit.y >= 0 && hit.y < 8;
  const square = inside ? squareName(Math.floor(hit.x), Math.floor(hit.y)) : null;
  // A tall piece drawn over another square: either could have been meant.
  if (pieceSquare && pieceSquare !== square) return { square: null, unclear: 'piece' };
  if (!square) return { square: null, unclear: null };     // outside the board
  const dx = Math.min(hit.x % 1, 1 - (hit.x % 1)) * size(square).width;
  const dy = Math.min(hit.y % 1, 1 - (hit.y % 1)) * size(square).height;
  if (Math.min(dx, dy) < EDGE_PX && !pieceSquare) return { square: null, unclear: 'line' };
  return { square, unclear: null };
}

export const squareName = (col, row) => 'abcdefgh'[col] + (8 - row);
