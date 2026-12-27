export type DpadDirection = 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight';

export interface SpatialRect {
  id: string;
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Row-aware 2D spatial focus navigation tailored for Android TV remotes (D-Pad).
 * - Vertical moves (Up/Down) naturally land on directly aligned items first, while
 *   never skipping an immediate adjacent row when items are offset horizontally
 *   (e.g., shorter grid rows or left/right alternating settings controls).
 * - Horizontal moves (Left/Right) stay locked to the current visual row when peers
 *   exist, preventing accidental diagonal jumps across sections.
 */
export function findNextSpatialFocus(
  currentId: string | null,
  candidates: SpatialRect[],
  direction: DpadDirection,
  fallbackOrigin?: SpatialRect | null
): string | null {
  const visible = candidates.filter((c) => c.width > 0 && c.height > 0);
  if (visible.length === 0) return null;

  const matchedCurrent = currentId ? visible.find((c) => c.id === currentId) : undefined;
  const current = matchedCurrent ?? (fallbackOrigin && fallbackOrigin.width > 0 && fallbackOrigin.height > 0 ? fallbackOrigin : undefined);
  if (!current) return visible[0].id;

  const cLeft = current.left;
  const cRight = current.left + current.width;
  const cTop = current.top;
  const cBottom = current.top + current.height;
  const cx = cLeft + current.width / 2;
  const cy = cTop + current.height / 2;

  const isVertical = direction === 'ArrowDown' || direction === 'ArrowUp';

  if (isVertical) {
    const strictlyDirectional = visible.filter((item) => {
      if (item.id === current.id) return false;
      const iTop = item.top;
      const iBottom = item.top + item.height;
      return direction === 'ArrowDown' ? iTop >= cBottom - 8 : iBottom <= cTop + 8;
    });

    const pool =
      strictlyDirectional.length > 0
        ? strictlyDirectional
        : visible.filter((item) => {
            if (item.id === current.id) return false;
            const iy = item.top + item.height / 2;
            return direction === 'ArrowDown' ? iy > cy + 6 : iy < cy - 6;
          });

    if (pool.length === 0) {
      return matchedCurrent ? matchedCurrent.id : visible[0].id;
    }

    let bestId: string | null = null;
    let bestScore = Number.POSITIVE_INFINITY;

    for (const item of pool) {
      const iLeft = item.left;
      const iRight = item.left + item.width;
      const iTop = item.top;
      const iBottom = item.top + item.height;
      const ix = iLeft + item.width / 2;

      const vGap =
        direction === 'ArrowDown'
          ? Math.max(0, iTop - cBottom)
          : Math.max(0, cTop - iBottom);
      const dx = Math.abs(ix - cx);

      const hOverlap = Math.min(cRight, iRight) - Math.max(cLeft, iLeft);
      const hGap = Math.max(0, Math.max(iLeft - cRight, cLeft - iRight));

      let score = 0;
      if (hOverlap > 0) {
        // Directly aligned in the column: prefer centered items without skipping closer rows
        score = vGap * 1.45 + Math.min(dx, 200) * 0.12;
      } else {
        // Horizontally offset: gentle penalty so the immediately adjacent upper/lower row is never vaulted over
        score =
          vGap * 1.6 +
          Math.min(hGap, 240) * 0.72 +
          Math.max(0, hGap - 240) * 0.25;
      }

      if (score < bestScore) {
        bestScore = score;
        bestId = item.id;
      }
    }

    return bestId ?? (matchedCurrent ? matchedCurrent.id : visible[0].id);
  }

  // Horizontal navigation (ArrowLeft / ArrowRight)
  const directional = visible.filter((item) => {
    if (item.id === current.id) return false;
    const ix = item.left + item.width / 2;
    return direction === 'ArrowRight' ? ix > cx + 4 : ix < cx - 4;
  });

  if (directional.length === 0) return current.id;

  // Prefer peers on the same visual row first
  const sameRow = directional.filter((item) => {
    const iTop = item.top;
    const iBottom = item.top + item.height;
    const vOverlap = Math.min(cBottom, iBottom) - Math.max(cTop, iTop);
    const vGap = Math.max(0, Math.max(iTop - cBottom, cTop - iBottom));
    return vOverlap > 0 || vGap <= 36;
  });

  const pool = sameRow.length > 0 ? sameRow : directional;

  let bestId: string | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const item of pool) {
    const iLeft = item.left;
    const iRight = item.left + item.width;
    const iTop = item.top;
    const iBottom = item.top + item.height;
    const ix = iLeft + item.width / 2;
    const iy = iTop + item.height / 2;

    const hGap =
      direction === 'ArrowRight'
        ? Math.max(0, iLeft - cRight)
        : Math.max(0, cLeft - iRight);
    const dx = Math.abs(ix - cx);
    const dy = Math.abs(iy - cy);

    const vOverlap = Math.min(cBottom, iBottom) - Math.max(cTop, iTop);
    const vGap = Math.max(0, Math.max(iTop - cBottom, cTop - iBottom));

    const primary = hGap * 1.25 + dx * 0.2;
    const secondary = vOverlap > 0 ? dy * 0.25 : vGap * 3.8 + dy * 0.6;

    const score = primary + secondary;
    if (score < bestScore) {
      bestScore = score;
      bestId = item.id;
    }
  }

  return bestId ?? current.id;
}

export type ModalListNavResult =
  | { kind: 'index'; index: number }
  | { kind: 'exit-top' }
  | { kind: 'exit-bottom' }
  | { kind: 'stay' };

/**
 * Deterministic D-pad navigation inside scrollable modal grids/lists.
 * Guarantees users can scroll through every installed app on Android TV
 * without spatial geometry jumping prematurely to sticky modal footers.
 */
export function findNextModalListIndex(
  currentIndex: number,
  totalItems: number,
  columns: number,
  direction: DpadDirection
): ModalListNavResult {
  if (totalItems <= 0 || currentIndex < 0 || currentIndex >= totalItems) {
    return { kind: 'stay' };
  }
  const cols = Math.max(1, Math.floor(columns));

  if (direction === 'ArrowRight') {
    if (currentIndex + 1 < totalItems && (currentIndex + 1) % cols !== 0) {
      return { kind: 'index', index: currentIndex + 1 };
    }
    return { kind: 'stay' };
  }

  if (direction === 'ArrowLeft') {
    if (currentIndex > 0 && currentIndex % cols !== 0) {
      return { kind: 'index', index: currentIndex - 1 };
    }
    return { kind: 'stay' };
  }

  if (direction === 'ArrowDown') {
    const nextRowSameCol = currentIndex + cols;
    if (nextRowSameCol < totalItems) {
      return { kind: 'index', index: nextRowSameCol };
    }
    const currentRow = Math.floor(currentIndex / cols);
    const lastRow = Math.floor((totalItems - 1) / cols);
    if (currentRow < lastRow) {
      // Last row has fewer columns (e.g. odd item count): snap to last item in that row
      return { kind: 'index', index: totalItems - 1 };
    }
    return { kind: 'exit-bottom' };
  }

  // ArrowUp
  const prevRowSameCol = currentIndex - cols;
  if (prevRowSameCol >= 0) {
    return { kind: 'index', index: prevRowSameCol };
  }
  return { kind: 'exit-top' };
}

