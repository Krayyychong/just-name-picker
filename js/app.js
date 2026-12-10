import { loadState, saveState, isEventComplete } from './state.js';
import { initSetupView } from './setup.js';
import { initLiveView } from './live.js';
import { applyWallpaperToStage } from './wallpaper.js';

const state = loadState();

function setView(view) {
  document.body.classList.remove('view-setup', 'view-live');
  document.body.classList.add(`view-${view}`);
  if (view === 'live') {
    const stage = document.getElementById('live-stage');
    applyWallpaperToStage(stage, state.wallpaperDataUrl);
  }
  saveState(state);
}

function hasInProgressEvent() {
  return state.draws.length > 0 && !isEventComplete(state);
}

function showResumeDialog() {
  const modal = document.getElementById('resume-modal');
  const summary = document.getElementById('resume-summary');
  summary.textContent = `${state.draws.length} draw(s) recorded. Resume where you left off?`;
  modal.hidden = false;
  document.getElementById('resume-yes').onclick = () => { modal.hidden = true; setView('live'); };
  document.getElementById('resume-no').onclick = () => { modal.hidden = true; setView('setup'); };
}

initSetupView(state, { onStartLive: () => setView('live') });
initLiveView(state, { onBackToSetup: () => setView('setup') });

if (hasInProgressEvent()) {
  showResumeDialog();
} else {
  setView('setup');
}
