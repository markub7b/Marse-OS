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
 * Uses edge-overlap alignment (like Android Leanback / Projectivy) so moving
 * vertically or horizontally between buttons of different widths (e.g. wide cards
 * and compact edit/delete buttons) stays predictable and never traps focus.
 */
export function findNextSpatialFocus(
  currentId: string | null,
  candidates: SpatialRect[],
  direction: DpadDirection
): string | null {
  const visible = candidates.filter((c) => c.width > 0 && c.height > 0);
  if (visible.length === 0) return null;
  if (!currentId) return visible[0].id;

  const current = visible.find((c) => c.id === currentId);
  if (!current) return visible[0].id;

  const cLeft = current.left;
  const cRight = current.left + current.width;
  const cTop = current.top;
  const cBottom = current.top + current.height;
  const cx = cLeft + current.width / 2;
  const cy = cTop + current.height / 2;

  let bestId: string | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const item of visible) {
    if (item.id === current.id) continue;

    const iLeft = item.left;
    const iRight = item.left + item.width;
    const iTop = item.top;
    const iBottom = item.top + item.height;
    const ix = iLeft + item.width / 2;
    const iy = iTop + item.height / 2;

    const dx = ix - cx;
    const dy = iy - cy;

    let primary = 0;
    let secondary = 0;

    if (direction === 'ArrowRight') {
      if (dx <= 4) continue;
      primary = Math.max(0, iLeft - cRight) + dx * 0.25;
      const vOverlap = Math.min(cBottom, iBottom) - Math.max(cTop, iTop);
      const vGap = Math.max(0, Math.max(iTop - cBottom, cTop - iBottom));
      secondary = vOverlap > 0 ? Math.abs(dy) * 0.25 : vGap * 2.8 + Math.abs(dy) * 0.6;
    } else if (direction === 'ArrowLeft') {
      if (dx >= -4) continue;
      primary = Math.max(0, cLeft - iRight) + -dx * 0.25;
      const vOverlap = Math.min(cBottom, iBottom) - Math.max(cTop, iTop);
      const vGap = Math.max(0, Math.max(iTop - cBottom, cTop - iBottom));
      secondary = vOverlap > 0 ? Math.abs(dy) * 0.25 : vGap * 2.8 + Math.abs(dy) * 0.6;
    } else if (direction === 'ArrowDown') {
      if (dy <= 4) continue;
      primary = Math.max(0, iTop - cBottom) + dy * 0.25;
      const hOverlap = Math.min(cRight, iRight) - Math.max(cLeft, iLeft);
      const hGap = Math.max(0, Math.max(iLeft - cRight, cLeft - iRight));
      secondary = hOverlap > 0 ? Math.abs(dx) * 0.2 : hGap * 2.4 + Math.abs(dx) * 0.5;
    } else if (direction === 'ArrowUp') {
      if (dy >= -4) continue;
      primary = Math.max(0, cTop - iBottom) + -dy * 0.25;
      const hOverlap = Math.min(cRight, iRight) - Math.max(cLeft, iLeft);
      const hGap = Math.max(0, Math.max(iLeft - cRight, cLeft - iRight));
      secondary = hOverlap > 0 ? Math.abs(dx) * 0.2 : hGap * 2.4 + Math.abs(dx) * 0.5;
    }

    const score = primary + secondary;
    if (score < bestScore) {
      bestScore = score;
      bestId = item.id;
    }
  }

  return bestId ?? current.id;
}
