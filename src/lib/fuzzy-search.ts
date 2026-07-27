/**
 * Fuzzy subsequence matcher (fzf/VS Code style). Case-insensitive.
 * Returns a score (higher = better match) or null if `query`'s characters
 * don't all appear in `text`, in order.
 */
export function fuzzyMatchScore(query: string, text: string): number | null {
  if (!query) return 0;
  const q = query.toLowerCase();
  const t = text.toLowerCase();

  // Exact substring match scores highest, with a bonus for matching at the start.
  const idx = t.indexOf(q);
  if (idx !== -1) {
    return 1000 - idx + (idx === 0 ? 500 : 0);
  }

  // Fall back to subsequence match: every character of q must appear in order in t.
  let score = 0;
  let tIndex = 0;
  let consecutive = 0;
  let firstMatchIndex = -1;

  for (let qIndex = 0; qIndex < q.length; qIndex++) {
    const foundAt = t.indexOf(q[qIndex], tIndex);
    if (foundAt === -1) return null;

    if (firstMatchIndex === -1) firstMatchIndex = foundAt;

    if (foundAt === tIndex) {
      consecutive++;
      score += 10 + consecutive * 2;
    } else {
      consecutive = 0;
      score += 1;
    }

    // Bonus for matching right after a word boundary.
    if (foundAt > 0 && /[\s\-_]/.test(t[foundAt - 1])) {
      score += 5;
    }

    tIndex = foundAt + 1;
  }

  score -= firstMatchIndex * 0.5;
  score -= (tIndex - firstMatchIndex - q.length) * 0.2;

  return score;
}

export function fuzzyMatch(query: string, text: string): boolean {
  return fuzzyMatchScore(query, text) !== null;
}

/**
 * Filters and ranks `items` by fuzzy-matching `query` against one or more text
 * fields per item. Items with no matching field are excluded. Matches are
 * sorted by their best-matching field's score, descending; ties keep the
 * original relative order (stable sort).
 */
export function fuzzySearch<T>(
  items: T[],
  query: string,
  getFields: (item: T) => string[]
): T[] {
  const trimmed = query.trim();
  if (!trimmed) return items;

  const scored: { item: T; score: number }[] = [];
  for (const item of items) {
    let best: number | null = null;
    for (const field of getFields(item)) {
      const s = fuzzyMatchScore(trimmed, field);
      if (s !== null && (best === null || s > best)) best = s;
    }
    if (best !== null) scored.push({ item, score: best });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.map((s) => s.item);
}
