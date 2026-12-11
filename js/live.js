import {
  eligiblePool, remainingForPrize, drawnCountForPrize, commitDraw,
  isEventComplete, debouncedSave, addPrize, retirePrize, removePrize, canReducePrizeQuantity,
} from './state.js';
import { renderSlotPicker, renderFlashGrid, burstConfetti, formatDisplayFields } from './picker.js';
import { openImportWizard } from './wizard-ui.js';
import { buildWinnersCsv, downloadTextFile, safeFilename } from './io.js';

const BATCH_SIZES = [1, 2, 3, 4, 5, 10, 20];

export function initLiveView(state, { onBackToSetup }) {
  const $ = id => document.getElementById(id);

  let activePrizeId = state.live?.currentPrizeId ?? null;
  let pendingDraw = null;
  const batchSizeByPrize = new Map(); // remembers last chosen batch size per prize for this session

  function renderPrizeDropdown() {
    const showDrawn = $('show-drawn-toggle').checked;
    const list = state.prizes.filter(p => !p.retired && (showDrawn || remainingForPrize(state, p.id) > 0));
    const trigger = $('prize-dd-trigger');
    const menu = $('prize-dd-menu');
    const active = state.prizes.find(p => p.id === activePrizeId);
    trigger.textContent = active
      ? `${active.name} — ${drawnCountForPrize(state, active.id)}/${active.quantity} drawn  ▾`
      : '— Select prize —  ▾';
    menu.innerHTML = list.length
      ? list.map(p => {
          const drawn = drawnCountForPrize(state, p.id);
          const isActive = activePrizeId === p.id;
          return `<div class="prize-dd-item ${isActive ? 'active' : ''}" data-pid="${p.id}">${escapeHtml(p.name)} — ${drawn}/${p.quantity} drawn</div>`;
        }).join('')
      : '<div class="prize-dd-item empty">No prizes available</div>';
    menu.querySelectorAll('.prize-dd-item[data-pid]').forEach(el => {
      el.onclick = () => {
        activePrizeId = el.dataset.pid;
        state.live.currentPrizeId = activePrizeId;
        pendingDraw = null;
        debouncedSave(state);
        menu.hidden = true;
        renderPrizeDropdown();
        renderStage();
      };
    });
  }

  function renderStage() {
    const sc = $('stage-content');
    sc.classList.remove('slot-stage');
    if (!activePrizeId) {
      sc.innerHTML = `<div class="idle-placeholder">Select a prize to begin</div>`;
      return;
    }
    const prize = state.prizes.find(p => p.id === activePrizeId);
    if (!prize) { activePrizeId = null; renderStage(); return; }
    const remaining = remainingForPrize(state, prize.id);
    if (remaining <= 0) {
      sc.innerHTML = `<div class="idle-placeholder">Fully drawn</div>`;
      return;
    }
    const poolSize = eligiblePool(state, prize).length;
    const restrHint = prize.excludeRestricted ? ' <span class="pool-hint">(restricted excluded)</span>' : '';
    sc.innerHTML = `
      <div class="pool-info">${poolSize} in pool${restrHint}</div>
      <div class="batch-picker" id="batch-picker"></div>
      <button id="draw-btn" class="btn-primary big">DRAW</button>
    `;
    const picker = $('batch-picker');
    // Remember the last-chosen batch size for this prize; clamp to remaining.
    const prevChoice = batchSizeByPrize.get(prize.id) ?? 1;
    let chosen = Math.min(prevChoice, remaining);
    BATCH_SIZES.forEach(n => {
      const b = document.createElement('button');
      b.className = 'batch-pill' + (n > remaining ? ' disabled' : '') + (n === chosen ? ' active' : '');
      b.textContent = String(n);
      if (n > remaining) b.disabled = true;
      b.onclick = () => {
        chosen = n;
        batchSizeByPrize.set(prize.id, n);
        picker.querySelectorAll('.batch-pill').forEach(x => x.classList.toggle('active', x === b));
      };
      picker.appendChild(b);
    });
    $('draw-btn').onclick = () => { batchSizeByPrize.set(prize.id, chosen); runDraw(prize, chosen); };
  }

  async function runDraw(prize, batchSize) {
    const pool = eligiblePool(state, prize);
    if (pool.length < batchSize) return alert(`Only ${pool.length} eligible entries in the pool`);
    const shuffled = fisherYates(pool.slice());
    const winners = shuffled.slice(0, batchSize);
    pendingDraw = { prize, winners };

    const sc = $('stage-content');
    sc.innerHTML = '';
    const innerEl = document.createElement('div');
    innerEl.className = 'picker-inner';
    sc.appendChild(innerEl);

    const displayCols = state.importMeta?.displayCols ?? [];
    const winnersForPicker = winners.map(w => ({
      displayName: w.name,
      displayExtra: formatDisplayFields(w.fields, displayCols),
    }));
    const poolForPicker = pool.map(e => ({
      displayName: e.name,
      displayExtra: formatDisplayFields(e.fields, displayCols),
    }));
    state.live.phase = 'animating';

    if (batchSize === 1) {
      await renderSlotPicker(innerEl, poolForPicker, winnersForPicker[0]);
      // After suspense, replace the scrolling strip with just the winner.
      innerEl.classList.remove('slot-stage');
      innerEl.innerHTML = '';
      const card = document.createElement('div');
      card.className = 'winner-solo';
      const nm = document.createElement('div');
      nm.className = 'winner-name';
      nm.textContent = winnersForPicker[0].displayName;
      card.appendChild(nm);
      if (winnersForPicker[0].displayExtra) {
        const ex = document.createElement('div');
        ex.className = 'winner-extra';
        ex.textContent = winnersForPicker[0].displayExtra;
        card.appendChild(ex);
      }
      innerEl.appendChild(card);
    } else {
      await renderFlashGrid(innerEl, poolForPicker, winnersForPicker);
    }
    state.live.phase = 'revealed';
    burstConfetti($('live-stage'), 100);
    renderPostDrawControls();
  }

  function renderPostDrawControls() {
    const sc = $('stage-content');
    const bar = document.createElement('div');
    bar.className = 'post-draw-bar';
    bar.innerHTML = `
      <button id="redraw-btn" class="btn-ghost">↺ Re-draw</button>
      <button id="confirm-btn" class="btn-primary">Confirm & Next →</button>
    `;
    sc.appendChild(bar);
    bar.querySelector('#redraw-btn').onclick = () => {
      pendingDraw = null;
      state.live.phase = 'idle';
      renderStage();
    };
    bar.querySelector('#confirm-btn').onclick = () => {
      if (!pendingDraw) return;
      commitDraw(state, pendingDraw.prize.id, pendingDraw.winners);
      pendingDraw = null;
      state.live.phase = 'idle';
      debouncedSave(state);
      renderPrizeDropdown();
      if (isEventComplete(state)) {
        $('eoe-overlay').hidden = false;
      } else {
        renderStage();
      }
    };
  }

  function renderManageList() {
    const container = $('manage-prize-list');
    container.innerHTML = state.prizes.map(p => {
      const drawn = drawnCountForPrize(state, p.id);
      const canRemove = drawn === 0;
      return `<div class="manage-row" data-pid="${p.id}">
        <input class="mp-name" value="${escapeAttr(p.name)}">
        <input class="mp-qty" type="number" value="${p.quantity}" min="${Math.max(1, drawn)}">
        <label class="mp-excl-restr" title="Entries flagged 'restricted' at import time are excluded from this prize">
          <input type="checkbox" class="mp-excl-restr-cb" ${p.excludeRestricted?'checked':''}> exclude restricted
        </label>
        <span class="mp-drawn">${drawn} drawn</span>
        ${drawn > 0 ? '<button class="mp-export" title="Export winners for this prize">📥</button>' : ''}
        ${p.retired ? '<span class="tag">retired</span>' :
          canRemove ? '<button class="mp-remove">Remove</button>' : '<button class="mp-retire">Retire</button>'}
      </div>`;
    }).join('');
    container.querySelectorAll('.manage-row').forEach(row => {
      const pid = row.dataset.pid;
      const prize = state.prizes.find(p => p.id === pid);
      row.querySelector('.mp-name').oninput = e => {
        prize.name = e.target.value; debouncedSave(state); renderPrizeDropdown();
      };
      row.querySelector('.mp-qty').oninput = e => {
        const newQty = Math.max(1, Number(e.target.value));
        if (!canReducePrizeQuantity(state, pid, newQty)) {
          alert('Cannot go below drawn count');
          e.target.value = prize.quantity;
          return;
        }
        prize.quantity = newQty; debouncedSave(state); renderPrizeDropdown();
      };
      row.querySelector('.mp-excl-restr-cb').onchange = e => {
        prize.excludeRestricted = e.target.checked;
        debouncedSave(state);
        renderStage();
      };
      row.querySelector('.mp-export')?.addEventListener('click', () => {
        const csv = buildWinnersCsv(state, { prizeId: pid });
        downloadTextFile(`winners-${safeFilename(prize.name)}.csv`, csv, 'text/csv');
      });
      row.querySelector('.mp-remove')?.addEventListener('click', () => {
        if (!confirm('Remove this prize?')) return;
        try { removePrize(state, pid); debouncedSave(state); renderManageList(); renderPrizeDropdown(); }
        catch (err) { alert(err.message); }
      });
      row.querySelector('.mp-retire')?.addEventListener('click', () => {
        if (!confirm('Retire this prize? It will be hidden from the dropdown but kept in history.')) return;
        retirePrize(state, pid); debouncedSave(state); renderManageList(); renderPrizeDropdown();
      });
    });
  }

  $('prize-dd-trigger').onclick = e => {
    e.stopPropagation();
    const menu = $('prize-dd-menu');
    menu.hidden = !menu.hidden;
  };
  document.addEventListener('click', e => {
    const dd = $('prize-dd');
    if (dd && !dd.contains(e.target)) $('prize-dd-menu').hidden = true;
  });
  $('show-drawn-toggle').onchange = renderPrizeDropdown;
  $('back-to-setup-btn').onclick = onBackToSetup;
  $('eoe-export-btn').onclick = () => downloadTextFile('winners.csv', buildWinnersCsv(state), 'text/csv');
  $('eoe-setup-btn').onclick = () => { $('eoe-overlay').hidden = true; onBackToSetup(); };

  $('manage-prizes-btn').onclick = () => { $('manage-panel').hidden = false; renderManageList(); };
  $('close-manage-btn').onclick = () => $('manage-panel').hidden = true;

  $('manage-add-prize-btn').onclick = () => {
    const name = prompt('Prize name?'); if (!name) return;
    const qty = Math.max(1, Number(prompt('Quantity?') || 1));
    addPrize(state, name, qty); debouncedSave(state); renderManageList(); renderPrizeDropdown();
  };

  $('reimport-btn').onclick = () => {
    openImportWizard(state, {
      mode: 'reimport',
      onDone: () => { renderPrizeDropdown(); renderManageList(); renderStage(); },
    });
  };

  renderPrizeDropdown();
  renderStage();
}

function fisherYates(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function escapeHtml(s) { return String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]); }
function escapeAttr(s) { return escapeHtml(s); }
