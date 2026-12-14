export function freshPair(created, entry) {
  return Number.isFinite(created) && created > 0 && entry >= created && entry - created < 3600000;
}
