import { rankValue, RANKS } from './cards.js';
import { evaluateHand } from './hand-evaluator.js';

const SUITS = ['h', 'd', 'c', 's'];
const SUIT_SYMBOLS = { h: '♥', d: '♦', c: '♣', s: '♠' };

export function analyzeEquity(holeCards, board, simulatedEquity) {
  if (board.length === 0) {
    return buildPreflopBreakdown(simulatedEquity);
  }

  const outs = detectDrawOuts(holeCards, board);
  const cardsToCome = 5 - board.length;
  const rule = applyRuleOf42(outs.clean.length, cardsToCome);
  const currentEval = evaluateHand(holeCards, board);

  return {
    method: cardsToCome === 2 ? 'rule-of-4' : cardsToCome === 1 ? 'rule-of-2' : 'made-hand',
    cardsToCome,
    outs,
    rule,
    simulatedEquity,
    currentHand: currentEval.name,
    summary: buildSummary(outs, rule, cardsToCome, simulatedEquity, currentEval),
  };
}

function buildPreflopBreakdown(simulatedEquity) {
  return {
    method: 'preflop-chart',
    cardsToCome: 5,
    outs: { groups: [], clean: [], total: 0 },
    rule: null,
    simulatedEquity,
    currentHand: 'Preflop',
    summary: `Preflop equity (~${Math.round(simulatedEquity * 100)}%) comes from hand strength charts vs a random hand — the Rule of 4/2 applies after the flop when you count outs.`,
  };
}

function applyRuleOf42(outCount, cardsToCome) {
  if (outCount === 0 || cardsToCome === 0) {
    return { outCount: 0, multiplier: 0, drawEquity: 0, formula: null };
  }

  const multiplier = cardsToCome === 2 ? 4 : 2;
  const ruleName = cardsToCome === 2 ? 'Rule of 4' : 'Rule of 2';
  const drawEquity = Math.min(outCount * multiplier, 100) / 100;
  const formula = `${outCount} outs × ${multiplier} = ${outCount * multiplier}% (${ruleName} — ${cardsToCome} card${cardsToCome > 1 ? 's' : ''} to come)`;

  return { outCount, multiplier, drawEquity, formula, ruleName };
}

/**
 * Detect draw outs only — the cards the 4-2 rule is meant for.
 * Each card is counted once with a single primary reason.
 */
function detectDrawOuts(holeCards, board) {
  if (board.length >= 5) {
    return { groups: [], clean: [], total: 0 };
  }

  const used = new Set([...holeCards, ...board].map((c) => c.id));
  const currentEval = evaluateHand(holeCards, board);
  const outMap = new Map();

  // Skip draw detection for very strong made hands (trips+)
  if (currentEval.rank >= 3) {
    return { groups: [], clean: [], total: 0 };
  }

  addFlushDrawOuts(holeCards, board, used, outMap);
  addStraightDrawOuts(holeCards, board, used, outMap);
  addSetDrawOuts(holeCards, used, outMap);
  addOvercardOuts(holeCards, board, used, outMap);

  const groups = groupOutsByReason(outMap);
  const clean = [...outMap.values()];

  return { groups, clean, total: clean.length };
}

function addFlushDrawOuts(holeCards, board, used, outMap) {
  const all = [...holeCards, ...board];
  for (const suit of SUITS) {
    const suited = all.filter((c) => c.suit === suit);
    const heroSuited = holeCards.filter((c) => c.suit === suit);
    if (suited.length === 4 && heroSuited.length >= 1) {
      for (const rank of RANKS) {
        const id = `${rank}${suit}`;
        if (!used.has(id)) {
          outMap.set(id, { card: { rank, suit, id }, reason: 'Flush draw' });
        }
      }
    }
  }
}

function addStraightDrawOuts(holeCards, board, used, outMap) {
  const all = [...holeCards, ...board];
  const values = [...new Set(all.map((c) => rankValue(c.rank)))];
  if (values.includes(14)) values.push(1);

  // Open-ended: 4 consecutive ranks
  const sorted = [...new Set(values)].sort((a, b) => a - b);
  for (let i = 0; i <= sorted.length - 4; i++) {
    const slice = sorted.slice(i, i + 4);
    if (slice[3] - slice[0] === 3) {
      const low = slice[0] - 1;
      const high = slice[3] + 1;
      if (low >= 1) addStraightOut(outMap, low, used, 'Open-ended straight');
      if (high <= 14) addStraightOut(outMap, high, used, 'Open-ended straight');
    }
  }

  // Gutshot & wheel draws: 4 of 5 in a straight sequence
  const sequences = [];
  for (let high = 14; high >= 5; high--) {
    sequences.push([high, high - 1, high - 2, high - 3, high - 4]);
  }
  sequences.push([5, 4, 3, 2, 1]);

  for (const seq of sequences) {
    const have = seq.filter((v) => values.includes(v));
    const missing = seq.filter((v) => !values.includes(v));
    if (have.length === 4 && missing.length === 1) {
      const missVal = missing[0];
      const isOpen = seq.indexOf(missVal) === 0 || seq.indexOf(missVal) === 4;
      const reason = isOpen ? 'Open-ended straight' : 'Gutshot straight';
      addStraightOut(outMap, missVal, used, reason);
    }
  }
}

function addStraightOut(outMap, value, used, reason) {
  const rank = valueToRank(value);
  for (const suit of SUITS) {
    const id = `${rank}${suit}`;
    if (!used.has(id) && !outMap.has(id)) {
      outMap.set(id, { card: { rank, suit, id }, reason });
    } else if (outMap.has(id) && reason === 'Open-ended straight') {
      outMap.get(id).reason = 'Open-ended straight';
    }
  }
}

function addSetDrawOuts(holeCards, used, outMap) {
  if (holeCards[0].rank !== holeCards[1].rank) return;
  const rank = holeCards[0].rank;
  for (const suit of SUITS) {
    const id = `${rank}${suit}`;
    if (!used.has(id) && !outMap.has(id)) {
      outMap.set(id, { card: { rank, suit, id }, reason: 'Set draw' });
    }
  }
}

function addOvercardOuts(holeCards, board, used, outMap) {
  if (board.length === 0) return;
  const boardHigh = Math.max(...board.map((c) => rankValue(c.rank)));
  const currentEval = evaluateHand(holeCards, board);

  // Only count overcards when we don't already have a pair+
  if (currentEval.rank >= 1) return;

  for (const hc of holeCards) {
    if (rankValue(hc.rank) > boardHigh) {
      for (const suit of SUITS) {
        const id = `${hc.rank}${suit}`;
        if (!used.has(id) && !outMap.has(id)) {
          outMap.set(id, { card: { rank: hc.rank, suit, id }, reason: `Overcard (${hc.rank})` });
        }
      }
    }
  }
}

function valueToRank(v) {
  if (v === 1) return 'A';
  if (v === 11) return 'J';
  if (v === 12) return 'Q';
  if (v === 13) return 'K';
  if (v === 10) return 'T';
  return String(v);
}

function groupOutsByReason(outMap) {
  const groups = {};
  for (const { card, reason } of outMap.values()) {
    const key = reason;
    if (!groups[key]) groups[key] = [];
    groups[key].push(card);
  }
  return Object.entries(groups)
    .map(([reason, cards]) => ({ reason, cards, count: cards.length }))
    .sort((a, b) => b.count - a.count);
}

function buildSummary(outs, rule, cardsToCome, simulatedEquity, currentEval) {
  const lines = [];
  lines.push(`Current hand: ${currentEval.name}.`);

  if (outs.total === 0) {
    lines.push(`No draw outs — ${Math.round(simulatedEquity * 100)}% equity comes from made-hand strength (simulated vs random hand).`);
    return lines.join(' ');
  }

  if (rule?.formula) {
    lines.push(`${rule.formula}.`);
    lines.push(
      `Draw equity estimates how often you hit your draw. Full equity (~${Math.round(simulatedEquity * 100)}%) also includes made-hand value, overcards, and redraws.`,
    );
  }

  return lines.join(' ');
}

export function formatCardLabel(card) {
  return `${card.rank}${SUIT_SYMBOLS[card.suit]}`;
}
