import { rankValue } from './cards.js';
import { evaluateHand, estimateEquity } from './hand-evaluator.js';
import { analyzeEquity } from './outs.js';
import { boardTexture } from './scenarios.js';

const PREFLOP_OPEN = new Set([
  'AA', 'KK', 'QQ', 'JJ', 'TT', '99', '88', '77', '66', '55', '44', '33', '22',
  'AKs', 'AQs', 'AJs', 'ATs', 'A9s', 'A8s', 'A7s', 'A6s', 'A5s', 'A4s', 'A3s', 'A2s',
  'KQs', 'KJs', 'KTs', 'K9s', 'QJs', 'QTs', 'Q9s', 'JTs', 'J9s', 'T9s', 'T8s',
  '98s', '97s', '87s', '86s', '76s', '75s', '65s', '64s', '54s',
  'AKo', 'AQo', 'AJo', 'ATo', 'A9o', 'KQo', 'KJo', 'KTo', 'QJo', 'QTo', 'JTo',
]);

const PREFLOP_3BET = new Set([
  'AA', 'KK', 'QQ', 'JJ', 'TT', 'AKs', 'AQs', 'AJs', 'ATs', 'A5s', 'A4s',
  'KQs', 'KJs', 'AKo', 'AQo',
]);

const PREFLOP_CALL = new Set([
  '99', '88', '77', '66', '55', '44', '33', '22',
  'AJs', 'ATs', 'A9s', 'A8s', 'A7s', 'A6s', 'A5s', 'A4s', 'A3s', 'A2s',
  'KQs', 'KJs', 'KTs', 'QJs', 'QTs', 'JTs', 'T9s', '98s', '87s', '76s', '65s', '54s',
  'AQo', 'AJo', 'ATo', 'KQo', 'KJo',
]);

const ACTION_LABELS = {
  fold: 'Fold',
  call: 'Call',
  check: 'Check',
  bet33: 'Bet ⅓ Pot',
  bet50: 'Bet ½ Pot',
  bet75: 'Bet ¾ Pot',
  bet100: 'Bet Pot',
};

export function computeGTO(scenario) {
  if (scenario.street === 'preflop') {
    return computePreflopGTO(scenario);
  }
  return computePostflopGTO(scenario);
}

function computePreflopGTO(s) {
  const { handNotation, spotType, toCall, pot, stackBB } = s;
  const equity = estimateEquity(s.heroCards, []);
  const potOdds = s.facingBet ? toCall / (pot + toCall) : 0;
  const mix = [];

  if (spotType === 'open') {
    if (PREFLOP_OPEN.has(handNotation)) {
      const raiseFreq = premiumFreq(handNotation, 85, 100);
      mix.push({ action: 'bet50', freq: raiseFreq, label: 'Raise 2.5x' });
      mix.push({ action: 'fold', freq: 100 - raiseFreq, label: 'Fold' });
    } else if (isPlayableTrash(handNotation)) {
      mix.push({ action: 'bet50', freq: 35, label: 'Raise 2.5x' });
      mix.push({ action: 'fold', freq: 65, label: 'Fold' });
    } else {
      mix.push({ action: 'fold', freq: 92, label: 'Fold' });
      mix.push({ action: 'bet50', freq: 8, label: 'Raise (bluff)' });
    }
  } else if (spotType === 'vs_raise') {
    if (PREFLOP_3BET.has(handNotation)) {
      mix.push({ action: 'bet75', freq: 55, label: '3-Bet' });
      mix.push({ action: 'call', freq: 40, label: 'Call' });
      mix.push({ action: 'fold', freq: 5, label: 'Fold' });
    } else if (PREFLOP_CALL.has(handNotation)) {
      mix.push({ action: 'call', freq: 70, label: 'Call' });
      mix.push({ action: 'fold', freq: 25, label: 'Fold' });
      mix.push({ action: 'bet75', freq: 5, label: '3-Bet (bluff)' });
    } else if (equity > potOdds + 0.05) {
      mix.push({ action: 'call', freq: 45, label: 'Call' });
      mix.push({ action: 'fold', freq: 55, label: 'Fold' });
    } else {
      mix.push({ action: 'fold', freq: 85, label: 'Fold' });
      mix.push({ action: 'call', freq: 15, label: 'Call' });
    }
  } else if (spotType === 'vs_3bet') {
    if (['AA', 'KK', 'QQ', 'AKs', 'AKo'].includes(handNotation)) {
      mix.push({ action: 'bet100', freq: 60, label: '4-Bet' });
      mix.push({ action: 'call', freq: 40, label: 'Call' });
    } else if (PREFLOP_CALL.has(handNotation)) {
      mix.push({ action: 'call', freq: 55, label: 'Call' });
      mix.push({ action: 'fold', freq: 40, label: 'Fold' });
      mix.push({ action: 'bet100', freq: 5, label: '4-Bet bluff' });
    } else {
      mix.push({ action: 'fold', freq: 80, label: 'Fold' });
      mix.push({ action: 'call', freq: 20, label: 'Call' });
    }
  } else if (spotType === 'bb_defend') {
    if (equity > potOdds + 0.08 || PREFLOP_CALL.has(handNotation)) {
      mix.push({ action: 'call', freq: 75, label: 'Defend' });
      mix.push({ action: 'bet75', freq: 10, label: '3-Bet' });
      mix.push({ action: 'fold', freq: 15, label: 'Fold' });
    } else {
      mix.push({ action: 'fold', freq: 70, label: 'Fold' });
      mix.push({ action: 'call', freq: 30, label: 'Defend' });
    }
  }

  normalizeMix(mix);
  return buildResult(s, mix, equity, potOdds, explainPreflop(s, mix, equity, potOdds));
}

function computePostflopGTO(s) {
  const equity = estimateEquity(s.heroCards, s.board);
  const evalResult = evaluateHand(s.heroCards, s.board);
  const texture = boardTexture(s.board);
  const potOdds = s.facingBet ? s.toCall / (s.pot + s.toCall) : 0;
  const spr = s.stackBB / s.pot;
  const mix = [];

  if (s.spotType === 'checked_to') {
    if (evalResult.category === 'nuts' || evalResult.category === 'strong') {
      const size = texture === 'wet' ? 'bet75' : 'bet50';
      mix.push({ action: size, freq: 75, label: ACTION_LABELS[size] });
      mix.push({ action: 'bet33', freq: 15, label: 'Bet small' });
      mix.push({ action: 'check', freq: 10, label: 'Check (trap)' });
    } else if (evalResult.category === 'medium') {
      mix.push({ action: 'bet50', freq: 55, label: 'Bet ½ Pot' });
      mix.push({ action: 'check', freq: 45, label: 'Check' });
    } else if (hasDrawPotential(s)) {
      mix.push({ action: 'bet50', freq: 45, label: 'Semi-bluff' });
      mix.push({ action: 'check', freq: 55, label: 'Check' });
    } else {
      mix.push({ action: 'check', freq: 70, label: 'Check' });
      mix.push({ action: 'bet33', freq: 30, label: 'Bluff' });
    }
  } else if (s.facingBet) {
    const callProfitable = equity > potOdds;

    if (evalResult.category === 'nuts' || evalResult.category === 'strong') {
      mix.push({ action: 'bet100', freq: 40, label: 'Raise' });
      mix.push({ action: 'call', freq: 55, label: 'Call' });
      mix.push({ action: 'fold', freq: 5, label: 'Fold' });
    } else if (evalResult.category === 'medium' && callProfitable) {
      mix.push({ action: 'call', freq: 65, label: 'Call' });
      mix.push({ action: 'fold', freq: 25, label: 'Fold' });
      mix.push({ action: 'bet75', freq: 10, label: 'Raise' });
    } else if (hasDrawPotential(s) && equity > potOdds - 0.08) {
      mix.push({ action: 'call', freq: 50, label: 'Call (draw)' });
      mix.push({ action: 'bet75', freq: 25, label: 'Semi-bluff raise' });
      mix.push({ action: 'fold', freq: 25, label: 'Fold' });
    } else if (callProfitable) {
      mix.push({ action: 'call', freq: 40, label: 'Call' });
      mix.push({ action: 'fold', freq: 60, label: 'Fold' });
    } else {
      mix.push({ action: 'fold', freq: 75, label: 'Fold' });
      mix.push({ action: 'call', freq: 15, label: 'Call' });
      mix.push({ action: 'bet75', freq: 10, label: 'Bluff raise' });
    }
  }

  normalizeMix(mix);
  return buildResult(
    s,
    mix,
    equity,
    potOdds,
    explainPostflop(s, mix, equity, potOdds, evalResult, texture, spr),
    evalResult,
  );
}

function buildResult(scenario, mix, equity, potOdds, explanation, evalResult = null) {
  const equityAnalysis = analyzeEquity(scenario.heroCards, scenario.board, equity);

  const metrics = [
    { label: 'Equity', value: `${Math.round(equity * 100)}%` },
    { label: 'Pot Odds', value: scenario.facingBet ? `${Math.round(potOdds * 100)}%` : '—' },
    { label: 'SPR', value: (scenario.stackBB / scenario.pot).toFixed(1) },
    { label: 'Hand', value: evalResult?.name || scenario.handNotation },
  ];

  if (equityAnalysis.rule?.formula) {
    metrics.splice(1, 0, {
      label: equityAnalysis.rule.ruleName,
      value: `${Math.round(equityAnalysis.rule.drawEquity * 100)}%`,
    });
    metrics.splice(2, 0, {
      label: 'Outs',
      value: `${equityAnalysis.outs.total}`,
    });
  }

  return {
    mix: mix.sort((a, b) => b.freq - a.freq),
    equity,
    potOdds,
    explanation,
    equityAnalysis,
    handStrength: evalResult?.name || 'Preflop',
    category: evalResult?.category || 'preflop',
    metrics,
  };
}

export function scoreAction(userAction, gto, scenario) {
  let lookupAction = userAction;

  if (scenario.facingBet && userAction.startsWith('bet')) {
    const raiseEntries = gto.mix.filter((m) => m.action.startsWith('bet'));
    if (raiseEntries.length > 0) {
      const direct = gto.mix.find((m) => m.action === userAction);
      lookupAction = direct ? userAction : raiseEntries[0].action;
    }
  }

  if (userAction === 'check') {
    const checkEntry = gto.mix.find((m) => m.action === 'check');
    const callEntry = gto.mix.find((m) => m.action === 'call');
    if (checkEntry) lookupAction = 'check';
    else if (callEntry && !scenario.facingBet) lookupAction = 'call';
  }

  const entry = gto.mix.find((m) => m.action === lookupAction);
  const freq = entry ? entry.freq : 0;

  let grade, title, subtitle;
  if (freq >= 50) {
    grade = 'A';
    title = 'Excellent!';
    subtitle = 'This is a primary GTO line';
  } else if (freq >= 25) {
    grade = 'B';
    title = 'Good mix';
    subtitle = 'This action is in your strategy at meaningful frequency';
  } else if (freq >= 10) {
    grade = 'C';
    title = 'Mixed spot';
    subtitle = 'Solver mixes here — your play is sometimes used';
  } else if (freq >= 3) {
    grade = 'D';
    title = 'Low frequency';
    subtitle = 'This line exists but is rarely optimal';
  } else {
    grade = 'F';
    title = 'Leak detected';
    subtitle = 'This action is a clear mistake in this spot';
  }

  const best = gto.mix[0];
  const score = Math.round(freq);

  return { grade, title, subtitle, freq, score, bestAction: best };
}

export function actionLabel(action, scenario) {
  if (action === 'call' && !scenario.facingBet) return 'Check';
  if (action === 'call') return `Call ${scenario.toCall} BB`;
  if (action === 'fold') return 'Fold';
  if (action.startsWith('bet')) {
    const pct = { bet33: 33, bet50: 50, bet75: 75, bet100: 100 }[action];
    const sizes = scenario.betSizes;
  const amount = sizes?.[action] ?? roundBB(scenario.pot * (pct / 100));
    const verb = scenario.facingBet ? 'Raise' : 'Bet';
    return `${verb} ${amount} BB (${pct}% pot)`;
  }
  return ACTION_LABELS[action] || action;
}

function roundBB(n) {
  return Math.round(n * 2) / 2;
}

function normalizeMix(mix) {
  const total = mix.reduce((s, m) => s + m.freq, 0);
  if (total === 0) return;
  for (const m of mix) m.freq = Math.round((m.freq / total) * 100);
  const diff = 100 - mix.reduce((s, m) => s + m.freq, 0);
  if (diff !== 0) mix[0].freq += diff;
}

function premiumFreq(notation, min, max) {
  const high = notation[0] === 'A' || notation.includes('K');
  return high ? max : min + 10;
}

function isPlayableTrash(notation) {
  return notation.endsWith('s') && rankValue(notation[0]) >= rankValue('T');
}

function hasDrawPotential(s) {
  if (s.board.length < 3) return false;
  const suits = [...s.heroCards, ...s.board].map((c) => c.suit);
  const suitCounts = {};
  for (const su of suits) suitCounts[su] = (suitCounts[su] || 0) + 1;
  return Math.max(...Object.values(suitCounts)) >= 4;
}

function explainPreflop(s, mix, equity, potOdds) {
  const best = mix[0];
  const lines = [
    `With ${s.handNotation} ${s.spotType === 'open' ? 'facing an open pot' : `facing ${s.toCall} BB`}, GTO primarily plays **${best.label}** (${best.freq}%).`,
    `Your estimated equity is ~${Math.round(equity * 100)}%.`,
  ];
  if (s.facingBet) {
    lines.push(`You need ~${Math.round(potOdds * 100)}% equity to call profitably (pot odds).`);
  }
  if (mix.some((m) => m.freq > 20 && m.freq < 80)) {
    lines.push('This is a mixed strategy spot — solvers randomize between actions to stay unexploitable.');
  }
  return lines.join(' ');
}

function explainPostflop(s, mix, equity, potOdds, evalResult, texture, spr) {
  const best = mix[0];
  return [
    `On this ${texture} ${s.street} you have **${evalResult.name}** (~${Math.round(equity * 100)}% equity).`,
    `GTO leads with **${best.label}** at ${best.freq}%.`,
    s.facingBet
      ? `Pot odds require ~${Math.round(potOdds * 100)}% equity to call.`
      : `Checked to you with SPR ${spr.toFixed(1)} — balance value bets and bluffs.`,
    texture === 'wet'
      ? 'Wet boards favor larger sizing with strong hands and more check-raises.'
      : 'Dry boards allow smaller bets and wider bluffing frequencies.',
  ].join(' ');
}
