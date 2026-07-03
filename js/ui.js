import { renderCard } from './cards.js';
import { actionLabel } from './gto-engine.js';
import { formatCardLabel } from './outs.js';

const $ = (id) => document.getElementById(id);

export function renderTable(scenario) {
  const streetLabel = scenario.street.charAt(0).toUpperCase() + scenario.street.slice(1);
  $('streetLabel').textContent = streetLabel;
  $('potAmount').textContent = `${scenario.pot} BB`;

  const heroPosLabel = formatPosition(scenario.heroPos, scenario.street);
  const villainPosLabel = formatPosition(scenario.villainPos, scenario.street);
  $('heroLabel').textContent = `You (${heroPosLabel})`;
  $('villainLabel').textContent = `Villain (${villainPosLabel})`;
  $('heroPositionBadge').textContent = heroPosLabel;
  $('heroStack').textContent = `${scenario.stackBB} BB`;
  $('villainStack').textContent = `${scenario.stackBB} BB`;

  const heroCards = $('heroCards');
  heroCards.innerHTML = '';
  scenario.heroCards.forEach((c) => heroCards.appendChild(renderCard(c)));

  const board = $('board');
  board.innerHTML = '';
  if (scenario.board.length === 0) {
    board.innerHTML = '<span style="opacity:0.4;font-size:0.75rem">No board yet</span>';
  } else {
    scenario.board.forEach((c) => board.appendChild(renderCard(c)));
  }

  const villainAction = $('villainAction');
  if (scenario.villainAction) {
    villainAction.hidden = false;
    villainAction.textContent = scenario.villainAction;
  } else {
    villainAction.hidden = true;
  }

  $('scenarioText').textContent = scenario.description;

  const details = $('scenarioDetails');
  details.innerHTML = `
    <dt>Your hand</dt><dd>${scenario.handNotation}</dd>
    <dt>Spot</dt><dd>${formatSpotType(scenario.spotType)}</dd>
    <dt>To call</dt><dd>${scenario.facingBet ? `${scenario.toCall} BB` : '—'}</dd>
    <dt>Effective stack</dt><dd>${scenario.stackBB} BB</dd>
  `;

  updateActionButtons(scenario);
}

function formatPosition(pos, street) {
  if (street === 'preflop') return pos;
  if (pos === 'IP') return 'IP';
  if (pos === 'OOP') return 'OOP';
  return pos;
}

function formatSpotType(type) {
  const map = {
    open: 'Open opportunity',
    vs_raise: 'Facing raise',
    vs_3bet: 'Facing 3-bet',
    bb_defend: 'BB defense',
    facing_bet: 'Facing bet',
    checked_to: 'Checked to you',
    facing_raise: 'Facing raise',
  };
  return map[type] || type;
}

function updateActionButtons(scenario) {
  const foldBtn = document.querySelector('[data-action="fold"]');
  const callBtn = document.querySelector('[data-action="call"]');
  const betBtns = document.querySelectorAll('[data-action^="bet"]');

  if (scenario.facingBet) {
    foldBtn.hidden = false;
    callBtn.hidden = false;
    callBtn.textContent = `Call ${scenario.toCall} BB`;
    betBtns.forEach((btn) => {
      btn.hidden = false;
      const pct = btn.dataset.action.replace('bet', '');
      const amount = scenario.betSizes[`raise${pct}`] || scenario.betSizes[btn.dataset.action];
      btn.textContent = `Raise ${pct === '33' ? '⅓' : pct === '50' ? '½' : pct === '75' ? '¾' : 'Pot'}`;
      btn.title = amount ? `${amount} BB` : '';
    });
  } else {
    foldBtn.hidden = true;
    callBtn.hidden = false;
    callBtn.textContent = 'Check';
    betBtns.forEach((btn) => {
      btn.hidden = false;
      const pct = btn.dataset.action.replace('bet', '');
      btn.textContent = `Bet ${pct === '33' ? '⅓' : pct === '50' ? '½' : pct === '75' ? '¾' : 'Pot'}`;
    });
  }
}

export function showFeedback(userAction, scenario, gto, score) {
  $('actionsSection').hidden = true;
  $('feedbackSection').hidden = false;

  const gradeEl = $('feedbackGrade');
  gradeEl.textContent = score.grade;
  gradeEl.className = `feedback__grade feedback__grade--${score.grade.toLowerCase()}`;

  $('feedbackTitle').textContent = score.title;
  $('feedbackSubtitle').textContent = score.subtitle;
  $('userChoice').textContent = actionLabel(userAction, scenario);

  const mixEl = $('gtoMix');
  mixEl.innerHTML = '';
  for (const entry of gto.mix) {
    const row = document.createElement('div');
    row.className = 'gto-action';
    const actionClass = entry.action.includes('fold') ? 'fold'
      : entry.action.includes('call') || entry.action === 'check' ? 'call'
      : entry.action.includes('100') ? 'raise' : 'bet';
    const displayLabel = entry.label || actionLabel(entry.action, scenario);
    row.innerHTML = `
      <span>${displayLabel}</span>
      <div class="gto-action__bar">
        <div class="gto-action__fill gto-action__fill--${actionClass}" style="width:0%"></div>
      </div>
      <span class="gto-action__pct">${entry.freq}%</span>
    `;
    mixEl.appendChild(row);
    requestAnimationFrame(() => {
      row.querySelector('.gto-action__fill').style.width = `${entry.freq}%`;
    });
  }

  const metricsEl = $('feedbackMetrics');
  metricsEl.innerHTML = '';
  for (const m of gto.metrics) {
    const el = document.createElement('div');
    el.className = 'metric';
    el.innerHTML = `<div class="metric__label">${m.label}</div><div class="metric__value">${m.value}</div>`;
    metricsEl.appendChild(el);
  }

  $('feedbackExplanation').textContent = gto.explanation.replace(/\*\*(.*?)\*\*/g, '$1');
  renderEquityBreakdown(gto.equityAnalysis);
}

function renderEquityBreakdown(analysis) {
  if (!analysis) {
    $('equityBreakdown').hidden = true;
    return;
  }
  $('equityBreakdown').hidden = false;

  const formulaEl = $('equityFormula');
  const compareEl = $('equityCompare');
  const groupsEl = $('outsGroups');
  const noteEl = $('equityNote');

  if (analysis.method === 'preflop-chart') {
    formulaEl.textContent = 'Rule of 4/2 — postflop only';
    compareEl.innerHTML = `
      <div class="equity-compare__item">
        <span class="equity-compare__label">Chart equity</span>
        <span class="equity-compare__value">${Math.round(analysis.simulatedEquity * 100)}%</span>
      </div>
    `;
    groupsEl.innerHTML = '<p class="outs-empty">After the flop, outs will be listed here with the 4-2 rule calculation.</p>';
    noteEl.textContent = analysis.summary;
    return;
  }

  if (analysis.rule?.formula) {
    formulaEl.textContent = analysis.rule.formula;
  } else if (analysis.outs.total === 0) {
    formulaEl.textContent = 'No draw outs — equity from made hand';
  } else {
    formulaEl.textContent = `${analysis.outs.total} outs detected`;
  }

  compareEl.innerHTML = '';
  if (analysis.rule?.drawEquity) {
    compareEl.innerHTML += `
      <div class="equity-compare__item equity-compare__item--rule">
        <span class="equity-compare__label">${analysis.rule.ruleName}</span>
        <span class="equity-compare__value">~${Math.round(analysis.rule.drawEquity * 100)}%</span>
      </div>
    `;
  }
  compareEl.innerHTML += `
    <div class="equity-compare__item">
      <span class="equity-compare__label">Full equity (sim)</span>
      <span class="equity-compare__value">~${Math.round(analysis.simulatedEquity * 100)}%</span>
    </div>
  `;

  groupsEl.innerHTML = '';
  if (analysis.outs.groups.length === 0) {
    groupsEl.innerHTML = '<p class="outs-empty">No countable outs — you likely have a made hand or need to improve via multiple cards.</p>';
  } else {
    for (const group of analysis.outs.groups) {
      const groupEl = document.createElement('div');
      groupEl.className = 'outs-group';
      const chips = group.cards
        .map((c) => `<span class="out-chip out-chip--${c.suit === 'h' || c.suit === 'd' ? 'red' : 'black'}">${formatCardLabel(c)}</span>`)
        .join('');
      groupEl.innerHTML = `
        <div class="outs-group__header">
          <span class="outs-group__reason">${group.reason}</span>
          <span class="outs-group__count">${group.count} out${group.count !== 1 ? 's' : ''}</span>
        </div>
        <div class="outs-group__cards">${chips}</div>
      `;
      groupsEl.appendChild(groupEl);
    }

    const totalEl = document.createElement('div');
    totalEl.className = 'outs-total';
    totalEl.innerHTML = `<strong>${analysis.outs.total} total clean outs</strong>`;
    groupsEl.appendChild(totalEl);
  }

  noteEl.textContent = analysis.summary;
}

export function hideFeedback() {
  $('actionsSection').hidden = false;
  $('feedbackSection').hidden = true;
  $('actionsSection').classList.remove('actions--disabled');
}

export function disableActions() {
  $('actionsSection').classList.add('actions--disabled');
}

export function updateStats(stats) {
  $('statSpots').textContent = stats.spots;
  $('statScore').textContent = stats.spots > 0 ? `${stats.avgScore}%` : '—';
  $('statStreak').textContent = stats.streak;
}
