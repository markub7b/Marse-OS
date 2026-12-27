export type DpadDirection = 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight';

export interface SpatialRect {
  id: string;
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Pure spatial 2D focus navigation for Android TV D-Pad (Arrow keys).
 * Finds the visually nearest candidate in the requested cardinal direction,
 * heavily favoring alignment along the movement axis so row/column travel feels natural.
 */
export function findNextSpatialFocus(
  currentId: string | null,
  candidates: SpatialRect[],
  direction: DpadDirection
): string | null {
  if (candidates.length === 0) return null;
  if (!currentId) return candidates[0].id;

  const current = candidates.find((c) => c.id === currentId);
  if (!current) return candidates[0].id;

  const cx = current.left + current.width / 2;
  const cy = current.top + current.height / 2;

  let bestId: string | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const item of candidates) {
    if (item.id === current.id) continue;

    const ix = item.left + item.width / 2;
    const iy = item.top + item.height / 2;
    const dx = ix - cx;
    const dy = iy - cy;

    let primary = 0;
    let secondary = 0;

    if (direction === 'ArrowRight') {
      if (dx <= 6) continue;
      primary = dx;
      secondary = Math.abs(dy);
    } else if (direction === 'ArrowLeft') {
      if (dx >= -6) continue;
      primary = -dx;
      secondary = Math.abs(dy);
    } else if (direction === 'ArrowDown') {
      if (dy <= 6) continue;
      primary = dy;
      secondary = Math.abs(dx);
    } else if (direction === 'ArrowUp') {
      if (dy >= -6) continue;
      primary = -dy;
      secondary = Math.abs(dx);
    }

    // Weight off-axis misalignment so D-pad stays on the current horizontal row or vertical column when possible
    const score = primary + secondary * 2.4;
    if (score < bestScore) {
      bestScore = score;
      bestId = item.id;
    }
  }

  return bestId ?? current.id;
}
