import { generateScenario } from './scenarios.js';
import { computeGTO, scoreAction } from './gto-engine.js';
import { renderTable, showFeedback, hideFeedback, disableActions, updateStats } from './ui.js';

let currentScenario = null;
let currentGTO = null;
const stats = { spots: 0, totalScore: 0, avgScore: 0, streak: 0 };

function init() {
  document.querySelectorAll('[data-action]').forEach((btn) => {
    btn.addEventListener('click', () => handleAction(btn.dataset.action));
  });
  document.getElementById('nextHandBtn').addEventListener('click', startNewHand);
  startNewHand();
}

function startNewHand() {
  hideFeedback();
  currentScenario = generateScenario();
  currentGTO = computeGTO(currentScenario);
  renderTable(currentScenario);
}

function handleAction(action) {
  if (!currentScenario || !currentGTO) return;

  // Map call to check when not facing a bet
  const resolvedAction = action === 'call' && !currentScenario.facingBet ? 'check' : action;

  disableActions();
  const result = scoreAction(resolvedAction, currentGTO, currentScenario);
  updateStatsAfterPlay(result.score);

  showFeedback(resolvedAction, currentScenario, currentGTO, result);
}

function updateStatsAfterPlay(score) {
  stats.spots++;
  stats.totalScore += score;
  stats.avgScore = Math.round(stats.totalScore / stats.spots);
  if (score >= 50) {
    stats.streak++;
  } else {
    stats.streak = 0;
  }
  updateStats(stats);
}

init();
