export function exportStateJson(state, { includeWallpaper = true } = {}) {
  const copy = JSON.parse(JSON.stringify(state));
  if (!includeWallpaper) copy.wallpaperDataUrl = null;
  return JSON.stringify(copy, null, 2);
}

export function importStateJson(jsonStr) {
  const parsed = JSON.parse(jsonStr);
  if (parsed?.schemaVersion !== 2) {
    throw new Error('Incompatible schema (expected v2)');
  }
  return parsed;
}

function csvEscape(v) {
  const s = String(v ?? '');
  if (/[",\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

export function buildWinnersCsv(state, { prizeId = null } = {}) {
  const storedCols = state.importMeta?.storedCols ?? [];
  const header = ['timestamp', 'prize_name', 'winner_name', ...storedCols].map(csvEscape).join(',');
  const lines = [header];
  const prizeById = new Map(state.prizes.map(p => [p.id, p]));
  const entryById = new Map(state.entries.map(e => [e.id, e]));
  const draws = prizeId ? state.draws.filter(d => d.prizeId === prizeId) : state.draws;
  for (const d of draws) {
    const prize = prizeById.get(d.prizeId);
    for (const wid of d.winnerIds) {
      const e = entryById.get(wid);
      const row = [
        d.timestamp,
        prize?.name ?? '',
        e?.name ?? '',
        ...storedCols.map(c => e?.fields?.[c] ?? ''),
      ].map(csvEscape).join(',');
      lines.push(row);
    }
  }
  return lines.join('\n') + '\n';
}

export function safeFilename(name) {
  return (name || '').replace(/[^\w\-]+/g, '_').slice(0, 60) || 'prize';
}

export function downloadTextFile(filename, content, mime = 'text/plain') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
