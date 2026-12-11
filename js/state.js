export const STORAGE_KEY = 'jnp.state';

export function createEmptyState() {
  return {
    schemaVersion: 2,
    wallpaperDataUrl: null,
    importMeta: null,
    entries: [],
    prizes: [],
    draws: [],
    live: { currentPrizeId: null, phase: 'idle' },
  };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyState();
    const parsed = JSON.parse(raw);
    if (parsed?.schemaVersion !== 2) return createEmptyState();
    return parsed;
  } catch {
    return createEmptyState();
  }
}

export function saveState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

export function eligiblePool(state, prize = null) {
  const excludeRestricted = !!(prize && prize.excludeRestricted);
  return state.entries.filter(e =>
    e.eligible && e.drawnFor === null && !(excludeRestricted && e.restricted)
  );
}

export function drawnCountForPrize(state, prizeId) {
  return state.draws
    .filter(d => d.prizeId === prizeId)
    .reduce((sum, d) => sum + d.winnerIds.length, 0);
}

export function remainingForPrize(state, prizeId) {
  const prize = state.prizes.find(p => p.id === prizeId);
  if (!prize) return 0;
  return prize.quantity - drawnCountForPrize(state, prizeId);
}

function randId(prefix) {
  return prefix + '_' + Math.random().toString(36).slice(2, 10);
}

export function commitDraw(state, prizeId, winnerEntries) {
  const remaining = remainingForPrize(state, prizeId);
  if (winnerEntries.length > remaining) {
    throw new Error(`Draw size ${winnerEntries.length} exceeds remaining ${remaining} for prize ${prizeId}`);
  }
  const draw = {
    drawId: randId('d'),
    prizeId,
    timestamp: new Date().toISOString(),
    winnerIds: winnerEntries.map(w => w.id),
  };
  state.draws.push(draw);
  for (const w of winnerEntries) {
    const e = state.entries.find(x => x.id === w.id);
    if (e) e.drawnFor = prizeId;
  }
  return draw;
}

export function undoLastDraw(state) {
  const last = state.draws.pop();
  if (!last) return;
  for (const id of last.winnerIds) {
    const e = state.entries.find(x => x.id === id);
    if (e) e.drawnFor = null;
  }
}

export function canReducePrizeQuantity(state, prizeId, newQty) {
  return newQty >= drawnCountForPrize(state, prizeId);
}

export function retirePrize(state, prizeId) {
  const prize = state.prizes.find(p => p.id === prizeId);
  if (prize) prize.retired = true;
}

export function removePrize(state, prizeId) {
  if (drawnCountForPrize(state, prizeId) > 0) {
    throw new Error('Cannot remove prize with drawn winners — retire it instead');
  }
  state.prizes = state.prizes.filter(p => p.id !== prizeId);
}

export function isEventComplete(state) {
  const active = state.prizes.filter(p => !p.retired);
  if (active.length === 0) return false;
  return active.every(p => remainingForPrize(state, p.id) === 0);
}

export function addPrize(state, name, quantity) {
  const prize = { id: randId('p'), name, quantity, retired: false, excludeRestricted: false };
  state.prizes.push(prize);
  return prize;
}

let _saveTimer = null, _pending = null;
export function debouncedSave(state, delay = 300) {
  _pending = state;
  if (_saveTimer) clearTimeout(_saveTimer);
  _saveTimer = setTimeout(() => { saveState(_pending); _saveTimer = null; _pending = null; }, delay);
}
