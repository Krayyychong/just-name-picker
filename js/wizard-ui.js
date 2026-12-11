import {
  createWizard, setSheet, setEligibilityCol, setEligibleValues, setRestrictedValues,
  setNameCol, setStoredCols, setDisplayCols, buildEntries, buildImportMeta,
} from './wizard.js';
import { listSheets, parseSheet, enumerateColumnValues } from './xlsx-io.js';
import { mergeEntries, diffEntries } from './merge.js';
import { debouncedSave } from './state.js';

export function openImportWizard(state, { mode = 'first', onDone, initialFile = null } = {}) {
  const modal = document.getElementById('wizard-modal');
  const card  = document.getElementById('wizard-card');
  modal.hidden = false;

  if (initialFile) {
    handleFile(initialFile);
  } else {
    renderFileStep();
  }

  function renderFileStep() {
    card.innerHTML = `<h2>Import Excel</h2>
      <div id="dropzone" class="dropzone">
        <div class="dz-main">📄 Drop .xlsx / .csv file here</div>
        <div class="dz-sub">or click to browse</div>
      </div>
      <input type="file" id="dz-input" accept=".xlsx,.xls,.csv" hidden />
      <div><button id="wiz-cancel" class="btn-ghost">Cancel</button></div>`;
    const dz = card.querySelector('#dropzone');
    const input = card.querySelector('#dz-input');
    dz.onclick = () => input.click();
    input.onchange = () => { const f = input.files[0]; if (f) handleFile(f); };
    dz.ondragover = e => { e.preventDefault(); dz.classList.add('drag-over'); };
    dz.ondragleave = () => dz.classList.remove('drag-over');
    dz.ondrop = e => {
      e.preventDefault(); dz.classList.remove('drag-over');
      const f = e.dataTransfer.files[0];
      if (f) handleFile(f);
    };
    card.querySelector('#wiz-cancel').onclick = close;
  }

  async function handleFile(file) {
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let sheets;
    try { sheets = listSheets(bytes); }
    catch (e) { alert('Could not read file: ' + e.message); close(); return; }
    startWizard(bytes, sheets);
  }

  function startWizard(bytes, sheets) {
    const w = createWizard({ sheets, mode, prior: state.importMeta });
    if (w.sheet) {
      const parsed = parseSheet(bytes, w.sheet);
      setSheet(w, w.sheet, parsed);
    }
    renderStep();

    function renderStep() {
      switch (w.step) {
        case 'sheet':           renderSheet(); break;
        case 'eligibility-col': renderEligibilityCol(); break;
        case 'eligible-values': renderEligibleValues(); break;
        case 'name-col':        renderNameCol(); break;
        case 'columns':         renderColumns(); break;
        case 'review':          renderReview(); break;
      }
    }

    function renderSheet() {
      card.innerHTML = `<h2>Step 1 — Pick sheet</h2>
        <select id="sheet-sel">${sheets.map(s => `<option>${escapeHtml(s)}</option>`).join('')}</select>
        <div><button id="wiz-next" class="btn-primary">Next →</button>
        <button id="wiz-cancel" class="btn-ghost">Cancel</button></div>`;
      card.querySelector('#wiz-next').onclick = () => {
        const name = card.querySelector('#sheet-sel').value;
        setSheet(w, name, parseSheet(bytes, name));
        renderStep();
      };
      card.querySelector('#wiz-cancel').onclick = close;
    }

    function renderEligibilityCol() {
      card.innerHTML = `<h2>Step 2 — Which column is the check-in column?</h2>
        <p>Choose the column that tells us whether each person is checked in.</p>
        ${w.headers.map(h => `<label><input type="radio" name="col" value="${escapeAttr(h)}" ${w.eligibilityCol===h?'checked':''}> ${escapeHtml(h)}</label>`).join('')}
        <div><button id="wiz-next" class="btn-primary">Next →</button>
        <button id="wiz-cancel" class="btn-ghost">Cancel</button></div>`;
      card.querySelector('#wiz-next').onclick = () => {
        const chosen = card.querySelector('input[name=col]:checked')?.value;
        if (!chosen) return alert('Pick a column');
        setEligibilityCol(w, chosen);
        renderStep();
      };
      card.querySelector('#wiz-cancel').onclick = close;
    }

    function renderEligibleValues() {
      const values = enumerateColumnValues(w.rows, w.eligibilityCol);
      card.innerHTML = `<h2>Step 3 — Which values mean "eligible"?</h2>
        <p>Pick every value that should count as "checked in". Tick <b>Restricted</b> for values that
        should be excluded from prizes you flag as restricted (e.g. "Yes (Except for Grand Prize #1)").</p>
        <table class="wiz-elig-table">
          <tr><th>Value</th><th>Rows</th><th>Eligible</th><th>Restricted</th></tr>
          ${values.map(v => {
            const isElig = w.eligibleValues.includes(v.value);
            const isRestr = w.restrictedValues.includes(v.value);
            return `<tr data-val="${escapeAttr(v.value)}">
              <td><code>${escapeHtml(v.value || '(empty)')}</code></td>
              <td>${v.count}</td>
              <td style="text-align:center"><input type="checkbox" class="wz-elig" value="${escapeAttr(v.value)}" ${isElig?'checked':''}></td>
              <td style="text-align:center"><input type="checkbox" class="wz-restr" value="${escapeAttr(v.value)}" ${isRestr?'checked':''} ${isElig?'':'disabled'}></td>
            </tr>`;
          }).join('')}
        </table>
        <div><button id="wiz-next" class="btn-primary">Next →</button>
        <button id="wiz-cancel" class="btn-ghost">Cancel</button></div>`;

      // Keep restricted checkbox disabled unless the row's eligible is ticked.
      card.querySelectorAll('.wz-elig').forEach(el => {
        el.onchange = () => {
          const row = el.closest('tr');
          const restr = row.querySelector('.wz-restr');
          if (!el.checked) { restr.checked = false; restr.disabled = true; }
          else { restr.disabled = false; }
        };
      });

      card.querySelector('#wiz-next').onclick = () => {
        const chosenElig = [...card.querySelectorAll('.wz-elig:checked')].map(i => i.value);
        if (chosenElig.length === 0) return alert('Pick at least one eligible value');
        const chosenRestr = [...card.querySelectorAll('.wz-restr:checked')].map(i => i.value)
          .filter(v => chosenElig.includes(v));
        setEligibleValues(w, chosenElig);
        setRestrictedValues(w, chosenRestr);
        renderStep();
      };
      card.querySelector('#wiz-cancel').onclick = close;
    }

    function renderNameCol() {
      const opts = w.headers.filter(h => h !== w.eligibilityCol);
      card.innerHTML = `<h2>Step 4 — Which column is the name?</h2>
        ${opts.map(h => `<label><input type="radio" name="nc" value="${escapeAttr(h)}" ${w.nameCol===h?'checked':''}> ${escapeHtml(h)}</label>`).join('')}
        <div><button id="wiz-next" class="btn-primary">Next →</button>
        <button id="wiz-cancel" class="btn-ghost">Cancel</button></div>`;
      card.querySelector('#wiz-next').onclick = () => {
        const chosen = card.querySelector('input[name=nc]:checked')?.value;
        if (!chosen) return alert('Pick a column');
        setNameCol(w, chosen);
        renderStep();
      };
      card.querySelector('#wiz-cancel').onclick = close;
    }

    function renderColumns() {
      const other = w.headers.filter(h => h !== w.eligibilityCol && h !== w.nameCol);
      card.innerHTML = `<h2>Step 5 — Columns to store / display</h2>
        <p><b>Store</b> keeps the column with each entry (for export).
        <b>Display</b> shows it under the name during the draw animation.</p>
        <table><tr><th>Column</th><th>Store</th><th>Display</th></tr>
        ${other.map(h => `<tr><td>${escapeHtml(h)}</td>
          <td style="text-align:center"><input type="checkbox" data-store="${escapeAttr(h)}" ${w.storedCols.includes(h)?'checked':''}></td>
          <td style="text-align:center"><input type="checkbox" data-display="${escapeAttr(h)}" ${w.displayCols.includes(h)?'checked':''}></td>
        </tr>`).join('')}</table>
        <div><button id="wiz-next" class="btn-primary">Next →</button>
        <button id="wiz-cancel" class="btn-ghost">Cancel</button></div>`;
      card.querySelector('#wiz-next').onclick = () => {
        const stored = [...card.querySelectorAll('[data-store]:checked')].map(i => i.dataset.store);
        const display = [...card.querySelectorAll('[data-display]:checked')].map(i => i.dataset.display);
        const invalid = display.filter(d => !stored.includes(d));
        if (invalid.length) return alert('Display columns must also be stored: ' + invalid.join(', '));
        setStoredCols(w, stored);
        setDisplayCols(w, display);
        renderStep();
      };
      card.querySelector('#wiz-cancel').onclick = close;
    }

    function renderReview() {
      const { entries, totalCount, eligibleCount, restrictedCount } = buildEntries(w);
      let diff = null;
      if (mode === 'reimport') diff = diffEntries(state.entries, entries);
      const restrNote = restrictedCount > 0 ? ` (${restrictedCount} restricted)` : '';
      card.innerHTML = `<h2>Step 6 — Review</h2>
        <p><b>${eligibleCount}</b> eligible of <b>${totalCount}</b> total from sheet "${escapeHtml(w.sheet)}"${restrNote}.</p>
        <p>Name column: <code>${escapeHtml(w.nameCol)}</code>. Display: ${w.displayCols.length ? w.displayCols.map(c=>`<code>${escapeHtml(c)}</code>`).join(', ') : '<i>none</i>'}.</p>
        ${diff ? `<p><b>Changes:</b> +${diff.newCount} new eligible, ${diff.lateCheckinCount} late check-ins, ${diff.disappearedCount} disappeared (kept as-is).</p>` : ''}
        <div><button id="wiz-confirm" class="btn-primary">${mode==='reimport'?'Confirm Merge':'Confirm Import'}</button>
        <button id="wiz-cancel" class="btn-ghost">Cancel</button></div>`;
      card.querySelector('#wiz-confirm').onclick = () => {
        if (mode === 'first') {
          state.entries = entries;
        } else {
          state.entries = mergeEntries(state.entries, entries);
        }
        state.importMeta = buildImportMeta(w);
        debouncedSave(state);
        close();
        onDone?.();
      };
      card.querySelector('#wiz-cancel').onclick = close;
    }

  }

  function close() { modal.hidden = true; card.innerHTML = ''; }
}

function escapeHtml(s) { return String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]); }
function escapeAttr(s) { return escapeHtml(s); }
