function getXLSX() {
  if (typeof globalThis.XLSX !== 'undefined') return globalThis.XLSX;
  throw new Error('XLSX library not loaded');
}

export function listSheets(bytes) {
  const XLSX = getXLSX();
  const wb = XLSX.read(bytes, { type: 'array' });
  return wb.SheetNames.slice();
}

function detectHeaderRow(aoa) {
  for (let i = 0; i < Math.min(20, aoa.length); i++) {
    const nonEmpty = aoa[i].filter(c => String(c ?? '').trim() !== '');
    if (nonEmpty.length >= 2) return i;
  }
  return 0;
}

export function parseSheet(bytes, sheetName, headerRowOverride = null) {
  const XLSX = getXLSX();
  const wb = XLSX.read(bytes, { type: 'array' });
  const sheet = wb.Sheets[sheetName];
  if (!sheet) throw new Error(`Sheet not found: ${sheetName}`);
  const aoa = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
  if (aoa.length === 0) return { headers: [], rows: [] };

  const headerIdx = headerRowOverride ?? detectHeaderRow(aoa);
  const headers = (aoa[headerIdx] || []).map(h => String(h ?? '').trim()).filter(h => h !== '');
  const rows = aoa.slice(headerIdx + 1)
    .filter(row => row.some(c => String(c ?? '').trim() !== ''))
    .map(row => {
      const obj = {};
      headers.forEach((h, i) => { obj[h] = row[i] ?? ''; });
      return obj;
    });
  return { headers, rows };
}

export function enumerateColumnValues(rows, column) {
  const counts = new Map();
  for (const r of rows) {
    const v = String(r[column] ?? '').trim();
    counts.set(v, (counts.get(v) || 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([value, count]) => ({ value, count }));
}

export function buildEntryHash(row) {
  const keys = Object.keys(row).sort();
  const serialized = keys.map(k => `${k}=${String(row[k] ?? '').trim()}`).join('|');
  let hash = 0;
  for (let i = 0; i < serialized.length; i++) {
    hash = ((hash << 5) - hash + serialized.charCodeAt(i)) | 0;
  }
  return 'e_' + (hash >>> 0).toString(36);
}
