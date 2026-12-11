export function mergeEntries(existing, incoming) {
  const existingById = new Map(existing.map(e => [e.id, e]));
  const incomingIds = new Set(incoming.map(e => e.id));
  const merged = [];

  for (const inc of incoming) {
    const prev = existingById.get(inc.id);
    if (prev) {
      merged.push({ ...prev, eligible: inc.eligible, restricted: inc.restricted, name: inc.name, fields: inc.fields });
    } else {
      merged.push({ ...inc });
    }
  }
  for (const prev of existing) {
    if (!incomingIds.has(prev.id)) merged.push(prev);
  }
  return merged;
}

export function diffEntries(existing, incoming) {
  const existingById = new Map(existing.map(e => [e.id, e]));
  const incomingIds = new Set(incoming.map(e => e.id));
  let newCount = 0, lateCheckinCount = 0;
  for (const inc of incoming) {
    const prev = existingById.get(inc.id);
    if (!prev) {
      if (inc.eligible) newCount += 1;
    } else if (!prev.eligible && inc.eligible) {
      lateCheckinCount += 1;
    }
  }
  const disappearedCount = existing.filter(e => !incomingIds.has(e.id)).length;
  return { newCount, lateCheckinCount, disappearedCount };
}
