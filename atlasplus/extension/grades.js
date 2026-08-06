// Shared letter-grade <-> rank mapping, used for sorting/filtering by median grade.
// Rank 0 = lowest (E), higher = better grade.
export const GRADE_ORDER = [
  "E", "D-", "D", "D+", "C-", "C", "C+", "B-", "B", "B+", "A-", "A", "A+"
];

export function gradeToRank(letter) {
  if (!letter) return null;
  const clean = String(letter).trim().toUpperCase();
  const idx = GRADE_ORDER.indexOf(clean);
  return idx === -1 ? null : idx;
}

export function rankToGrade(rank) {
  if (rank === null || rank === undefined) return null;
  return GRADE_ORDER[rank] ?? null;
}
