import { debouncedSave, addPrize, removePrize } from './state.js';
import { exportStateJson, importStateJson, downloadTextFile } from './io.js';
import { fileToCompressedDataUrl, isTooLarge } from './wallpaper.js';
import { openImportWizard } from './wizard-ui.js';

export function initSetupView(state, { onStartLive }) {
  const $ = id => document.getElementById(id);

  function renderEntries() {
    const q = ($('entries-search').value || '').trim().toLowerCase();
    const list = $('entries-list');
    const filtered = state.entries.filter(e => !q || e.name.toLowerCase().includes(q));
    list.innerHTML = filtered.map(e => {
      const badge = e.drawnFor ? '★ drawn' : e.eligible ? '✓ eligible' : '✗ not checked in';
      const badgeClass = e.drawnFor ? 'badge-drawn' : e.eligible ? 'badge-eligible' : 'badge-ineligible';
      const restrTag = e.restricted ? '<span class="badge badge-restricted">⚠ restricted</span>' : '';
      const extra = (state.importMeta?.displayCols ?? [])
        .map(c => e.fields?.[c]).filter(Boolean).join(' · ');
      return `<div class="entry-row"><span class="nm">${escapeHtml(e.name)}</span>
        ${extra ? `<span class="extra">${escapeHtml(extra)}</span>` : ''}
        <span class="badge ${badgeClass}">${badge}</span>${restrTag}</div>`;
    }).join('');
    const total = state.entries.length;
    const elig = state.entries.filter(e => e.eligible).length;
    const restr = state.entries.filter(e => e.restricted).length;
    const restrNote = restr > 0 ? ` (${restr} restricted)` : '';
    $('import-summary').textContent = total
      ? `${elig} eligible / ${total} total${restrNote}${state.importMeta?.sheetName ? ` — sheet "${state.importMeta.sheetName}"` : ''}`
      : '';
    refreshStartEnabled();
  }

  function renderPrizes() {
    const list = $('prize-list');
    list.innerHTML = state.prizes.map(p => `
      <div class="prize-row" data-pid="${p.id}">
        <input class="p-name" type="text" value="${escapeAttr(p.name)}" placeholder="Prize name" />
        <input class="p-qty" type="number" min="1" value="${p.quantity}" />
        <label class="p-excl-restr" title="Entries flagged 'restricted' at import time are excluded from this prize">
          <input type="checkbox" class="p-excl-restr-cb" ${p.excludeRestricted?'checked':''}> exclude restricted
        </label>
        <button class="p-del" title="Remove">✕</button>
      </div>
    `).join('');
    list.querySelectorAll('.prize-row').forEach(row => {
      const pid = row.dataset.pid;
      row.querySelector('.p-name').oninput = e => {
        const pr = state.prizes.find(x => x.id === pid);
        if (pr) { pr.name = e.target.value; debouncedSave(state); refreshStartEnabled(); }
      };
      row.querySelector('.p-qty').oninput = e => {
        const pr = state.prizes.find(x => x.id === pid);
        if (pr) { pr.quantity = Math.max(1, Number(e.target.value) || 1); debouncedSave(state); refreshStartEnabled(); }
      };
      row.querySelector('.p-excl-restr-cb').onchange = e => {
        const pr = state.prizes.find(x => x.id === pid);
        if (pr) { pr.excludeRestricted = e.target.checked; debouncedSave(state); }
      };
      row.querySelector('.p-del').onclick = () => {
        try { removePrize(state, pid); renderPrizes(); refreshStartEnabled(); debouncedSave(state); }
        catch (err) { alert(err.message); }
      };
    });
  }

  function refreshStartEnabled() {
    const canStart = state.entries.some(e => e.eligible) && state.prizes.length > 0 &&
      state.prizes.every(p => p.name.trim() && p.quantity >= 1);
    $('start-live-btn').disabled = !canStart;
  }

  function updateWallpaperUI() {
    $('remove-wallpaper-btn').hidden = !state.wallpaperDataUrl;
  }

  $('import-excel-btn').onclick = () => openImportWizard(state, {
    mode: 'first',
    onDone: () => renderEntries(),
  });

  // Page-wide drag-and-drop: drop an .xlsx/.csv anywhere on the Setup view
  // to open the wizard pre-loaded with that file.
  const setupMain = document.querySelector('.setup-view');
  let dragCounter = 0;
  setupMain.addEventListener('dragenter', e => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
    dragCounter++;
    setupMain.classList.add('drag-active');
  });
  setupMain.addEventListener('dragover', e => {
    if (!e.dataTransfer?.types?.includes('Files')) return;
    e.preventDefault();
  });
  setupMain.addEventListener('dragleave', e => {
    dragCounter = Math.max(0, dragCounter - 1);
    if (dragCounter === 0) setupMain.classList.remove('drag-active');
  });
  setupMain.addEventListener('drop', e => {
    e.preventDefault();
    dragCounter = 0;
    setupMain.classList.remove('drag-active');
    const file = e.dataTransfer?.files?.[0];
    if (!file) return;
    if (!/\.(xlsx|xls|csv)$/i.test(file.name)) {
      alert('Only .xlsx, .xls, or .csv files are supported.');
      return;
    }
    openImportWizard(state, { mode: 'first', initialFile: file, onDone: () => renderEntries() });
  });
  $('add-prize-btn').onclick = () => { addPrize(state, '', 1); renderPrizes(); debouncedSave(state); };
  $('entries-search').oninput = renderEntries;

  $('export-json-btn').onclick = () => {
    const includeWallpaper = state.wallpaperDataUrl
      ? confirm('Include wallpaper in export? (Larger file)')
      : false;
    downloadTextFile(
      'just-name-picker-state.json',
      exportStateJson(state, { includeWallpaper }),
      'application/json',
    );
  };
  $('import-json-btn').onclick = () => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = '.json';
    input.onchange = async () => {
      const text = await input.files[0].text();
      try {
        const restored = importStateJson(text);
        Object.keys(state).forEach(k => delete state[k]);
        Object.assign(state, restored);
        renderEntries(); renderPrizes(); updateWallpaperUI();
        debouncedSave(state);
      } catch (e) { alert(e.message); }
    };
    input.click();
  };

  $('wallpaper-input').onchange = async e => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const url = await fileToCompressedDataUrl(file);
      if (isTooLarge(url)) {
        if (!confirm('Wallpaper is large and may fail to save. Continue?')) return;
      }
      state.wallpaperDataUrl = url;
      updateWallpaperUI();
      debouncedSave(state);
    } catch (err) { alert('Upload failed: ' + err.message); }
  };
  $('remove-wallpaper-btn').onclick = () => {
    state.wallpaperDataUrl = null;
    updateWallpaperUI();
    debouncedSave(state);
  };

  $('clear-draws-btn').onclick = () => {
    if (state.draws.length === 0) return alert('No draws to clear.');
    if (!confirm(`Clear ${state.draws.length} draw(s)? All winners return to the pool. Prizes and entries are kept.`)) return;
    state.draws = [];
    state.entries.forEach(e => { e.drawnFor = null; });
    state.live = { currentPrizeId: null, phase: 'idle' };
    renderEntries(); renderPrizes();
    debouncedSave(state);
  };

  $('clear-entries-btn').onclick = () => {
    if (state.entries.length === 0) return alert('No entries to clear.');
    const warn = state.draws.length > 0
      ? 'Clear all entries AND the drawn-winners history? Prizes and wallpaper are kept.'
      : 'Clear all entries and the import mapping? Prizes and wallpaper are kept.';
    if (!confirm(warn)) return;
    state.entries = [];
    state.importMeta = null;
    state.draws = [];
    state.live = { currentPrizeId: null, phase: 'idle' };
    renderEntries(); renderPrizes();
    debouncedSave(state);
  };

  $('clear-prizes-btn').onclick = () => {
    if (state.prizes.length === 0) return alert('No prizes to clear.');
    const warn = state.draws.length > 0
      ? 'Clear all prizes AND the drawn-winners history? Entries and wallpaper are kept (winners re-enter the pool).'
      : 'Clear all prizes? Entries and wallpaper are kept.';
    if (!confirm(warn)) return;
    state.prizes = [];
    state.draws = [];
    state.entries.forEach(e => { e.drawnFor = null; });
    state.live = { currentPrizeId: null, phase: 'idle' };
    renderEntries(); renderPrizes();
    debouncedSave(state);
  };

  $('clear-all-btn').onclick = () => {
    if (!confirm('Clear ALL data including wallpaper? This cannot be undone.')) return;
    localStorage.clear();
    location.reload();
  };

  $('start-live-btn').onclick = onStartLive;

  renderEntries(); renderPrizes(); updateWallpaperUI();
}

function escapeHtml(s) { return String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]); }
function escapeAttr(s) { return escapeHtml(s); }
