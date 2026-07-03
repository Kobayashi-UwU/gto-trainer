import { rankValue, RANKS } from './cards.js';

const RANK_INDEX = Object.fromEntries(RANKS.map((r, i) => [r, i]));

function sortByRank(cards) {
  return [...cards].sort((a, b) => rankValue(b.rank) - rankValue(a.rank));
}

function groupByRank(cards) {
  const groups = {};
  for (const c of cards) {
    groups[c.rank] = (groups[c.rank] || 0) + 1;
  }
  return groups;
}

function isFlush(cards) {
  const suit = cards[0].suit;
  return cards.every((c) => c.suit === suit);
}

function isStraight(values) {
  const sorted = [...new Set(values)].sort((a, b) => b - a);
  if (sorted.length < 5) return { straight: false, high: 0 };

  for (let i = 0; i <= sorted.length - 5; i++) {
    let ok = true;
    for (let j = 0; j < 4; j++) {
      if (sorted[i + j] - sorted[i + j + 1] !== 1) {
        ok = false;
        break;
      }
    }
    if (ok) return { straight: true, high: sorted[i] };
  }

  // Wheel: A-2-3-4-5
  if (sorted.includes(14) && sorted.includes(5) && sorted.includes(4) &&
      sorted.includes(3) && sorted.includes(2)) {
    return { straight: true, high: 5 };
  }
  return { straight: false, high: 0 };
}

function evaluate5(cards) {
  const sorted = sortByRank(cards);
  const values = sorted.map((c) => rankValue(c.rank));
  const groups = groupByRank(cards);
  const counts = Object.values(groups).sort((a, b) => b - a);
  const flush = isFlush(cards);
  const { straight, high: straightHigh } = isStraight(values);

  if (flush && straight) {
    return { rank: 8, name: straightHigh === 14 ? 'Royal Flush' : 'Straight Flush', high: straightHigh };
  }
  if (counts[0] === 4) {
    const quadRank = Object.entries(groups).find(([, v]) => v === 4)[0];
    const kicker = Math.max(...values.filter((v) => v !== rankValue(quadRank)));
    return { rank: 7, name: 'Four of a Kind', high: rankValue(quadRank) * 100 + kicker };
  }
  if (counts[0] === 3 && counts[1] === 2) {
    const tripRank = Object.entries(groups).find(([, v]) => v === 3)[0];
    return { rank: 6, name: 'Full House', high: rankValue(tripRank) };
  }
  if (flush) {
    return { rank: 5, name: 'Flush', high: values[0] * 1e8 + values[1] * 1e6 + values[2] * 1e4 + values[3] * 100 + values[4] };
  }
  if (straight) {
    return { rank: 4, name: 'Straight', high: straightHigh };
  }
  if (counts[0] === 3) {
    const tripRank = Object.entries(groups).find(([, v]) => v === 3)[0];
    const kickers = values.filter((v) => v !== rankValue(tripRank)).slice(0, 2);
    return { rank: 3, name: 'Three of a Kind', high: rankValue(tripRank) * 10000 + kickers[0] * 100 + (kickers[1] || 0) };
  }
  if (counts[0] === 2 && counts[1] === 2) {
    const pairs = Object.entries(groups).filter(([, v]) => v === 2).map(([r]) => rankValue(r)).sort((a, b) => b - a);
    const kicker = values.find((v) => !pairs.includes(v));
    return { rank: 2, name: 'Two Pair', high: pairs[0] * 10000 + pairs[1] * 100 + kicker };
  }
  if (counts[0] === 2) {
    const pairRank = Object.entries(groups).find(([, v]) => v === 2)[0];
    const kickers = values.filter((v) => v !== rankValue(pairRank)).slice(0, 3);
    return { rank: 1, name: 'Pair', high: rankValue(pairRank) * 1e6 + kickers[0] * 1e4 + kickers[1] * 100 + (kickers[2] || 0) };
  }
  return { rank: 0, name: 'High Card', high: values[0] * 1e8 + values[1] * 1e6 + values[2] * 1e4 + values[3] * 100 + values[4] };
}

export function evaluateHand(holeCards, board) {
  const all = [...holeCards, ...board];
  if (all.length < 5) return { rank: -1, name: 'Incomplete', high: 0, category: 'draw' };

  let best = { rank: -1, high: 0, name: 'High Card' };
  const combos = combinations(all, 5);
  for (const combo of combos) {
    const result = evaluate5(combo);
    if (result.rank > best.rank || (result.rank === best.rank && result.high > best.high)) {
      best = result;
    }
  }
  return { ...best, category: handCategory(best, holeCards, board) };
}

function combinations(arr, k) {
  const result = [];
  function helper(start, combo) {
    if (combo.length === k) {
      result.push([...combo]);
      return;
    }
    for (let i = start; i < arr.length; i++) {
      combo.push(arr[i]);
      helper(i + 1, combo);
      combo.pop();
    }
  }
  helper(0, []);
  return result;
}

function handCategory(evalResult, hole, board) {
  if (evalResult.rank >= 6) return 'nuts';
  if (evalResult.rank >= 4) return 'strong';
  if (evalResult.rank >= 2) return 'medium';
  if (evalResult.rank === 1) return 'weak';
  return 'air';
}

export function estimateEquity(holeCards, board, iterations = 400) {
  if (board.length === 0) return estimatePreflopEquity(holeCards);

  const used = new Set([...holeCards, ...board].map((c) => c.id));
  let wins = 0;
  let ties = 0;

  for (let i = 0; i < iterations; i++) {
    const deck = [];
    for (const suit of ['h', 'd', 'c', 's']) {
      for (const rank of RANKS) {
        const id = `${rank}${suit}`;
        if (!used.has(id)) deck.push({ rank, suit, id });
      }
    }
    shuffleInPlace(deck);

    const villainHole = [deck.pop(), deck.pop()];
    const needed = 5 - board.length;
    const runout = [...board];
    for (let j = 0; j < needed; j++) runout.push(deck.pop());

    const heroEval = evaluateHand(holeCards, runout);
    const villainEval = evaluateHand(villainHole, runout);

    if (heroEval.rank > villainEval.rank || (heroEval.rank === villainEval.rank && heroEval.high > villainEval.high)) {
      wins++;
    } else if (heroEval.rank === villainEval.rank && heroEval.high === villainEval.high) {
      ties++;
    }
  }
  return (wins + ties * 0.5) / iterations;
}

function shuffleInPlace(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
}

function estimatePreflopEquity(holeCards) {
  const notation = parseNotation(holeCards);
  const chart = PREFLOP_EQUITY[notation];
  if (chart) return chart;
  const [a, b] = holeCards;
  const high = Math.max(rankValue(a.rank), rankValue(b.rank));
  const low = Math.min(rankValue(a.rank), rankValue(b.rank));
  const suited = a.suit === b.suit;
  const gap = high - low;
  let eq = 0.35 + (high - 2) * 0.025 + (suited ? 0.04 : 0) - gap * 0.01;
  if (a.rank === b.rank) eq += 0.12;
  return Math.min(0.88, Math.max(0.28, eq));
}

function parseNotation(cards) {
  const vals = cards.map((c) => ({ r: c.rank, v: rankValue(c.rank) }));
  vals.sort((a, b) => b.v - a.v);
  const suited = cards[0].suit === cards[1].suit;
  if (vals[0].r === vals[1].r) return `${vals[0].r}${vals[1].r}`;
  return `${vals[0].r}${vals[1].r}${suited ? 's' : 'o'}`;
}

const PREFLOP_EQUITY = {
  AA: 0.85, KK: 0.82, QQ: 0.80, JJ: 0.77, TT: 0.75,
  '99': 0.72, '88': 0.69, '77': 0.66, '66': 0.63, '55': 0.60,
  '44': 0.57, '33': 0.54, '22': 0.51,
  AKs: 0.67, AQs: 0.66, AJs: 0.65, ATs: 0.64, A9s: 0.61,
  A8s: 0.60, A7s: 0.59, A6s: 0.58, A5s: 0.59, A4s: 0.58, A3s: 0.57, A2s: 0.56,
  KQs: 0.63, KJs: 0.62, KTs: 0.61, QJs: 0.60, QTs: 0.59, JTs: 0.58, T9s: 0.56,
  '98s': 0.55, '87s': 0.54, '76s': 0.53, '65s': 0.52, '54s': 0.51,
  AKo: 0.65, AQo: 0.64, AJo: 0.63, ATo: 0.61, KQo: 0.61, KJo: 0.60,
};

export { RANKS, RANK_INDEX };
