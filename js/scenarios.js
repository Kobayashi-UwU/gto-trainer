import { dealCards, parseHandNotation } from './cards.js';

const POSITIONS = ['UTG', 'MP', 'CO', 'BTN', 'SB', 'BB'];

const PREFLOP_SPOTS = [
  { type: 'open', weight: 3 },
  { type: 'vs_raise', weight: 4 },
  { type: 'vs_3bet', weight: 2 },
  { type: 'bb_defend', weight: 3 },
];

const POSTFLOP_SPOTS = [
  { type: 'facing_bet', weight: 4 },
  { type: 'checked_to', weight: 3 },
  { type: 'facing_raise', weight: 2 },
];

export function generateScenario() {
  const isPreflop = Math.random() < 0.35;
  const used = new Set();
  const heroCards = dealCards(2, used);
  heroCards.forEach((c) => used.add(c.id));

  if (isPreflop) {
    return generatePreflop(heroCards, used);
  }
  return generatePostflop(heroCards, used);
}

function generatePreflop(heroCards, used) {
  const spot = weightedPick(PREFLOP_SPOTS);
  const heroPos = pick(['UTG', 'MP', 'CO', 'BTN', 'SB', 'BB']);
  const villainPos = pickPositionNot(heroPos);
  const stackBB = pick([50, 75, 100, 150, 200]);
  const handNotation = parseHandNotation(heroCards);

  let pot = 1.5;
  let toCall = 0;
  let villainAction = '';
  let facingBet = false;
  let description = '';

  switch (spot.type) {
    case 'open':
      pot = 1.5;
      toCall = 1;
      facingBet = false;
      description = `You're in ${heroPos} with ${handNotation}. Action folds to you.`;
      villainAction = 'Folds to you';
      break;
    case 'vs_raise':
      pot = pick([4.5, 5, 6, 7]);
      toCall = pick([2.5, 3, 3.5]);
      facingBet = true;
      description = `${villainPos} opens to ${toCall} BB. You're in ${heroPos} with ${handNotation}.`;
      villainAction = `Raises to ${toCall} BB`;
      break;
    case 'vs_3bet':
      pot = pick([12, 15, 18, 22]);
      toCall = pick([8, 9, 10, 11]);
      facingBet = true;
      description = `You opened, ${villainPos} 3-bets to ${toCall} BB. You hold ${handNotation}.`;
      villainAction = `3-bets to ${toCall} BB`;
      break;
    case 'bb_defend':
      pot = pick([4.5, 5, 5.5]);
      toCall = pick([2, 2.5, 3]) - 1;
      facingBet = true;
      description = `${villainPos} raises, you're in BB with ${handNotation}.`;
      villainAction = `Raises to ${toCall + 1} BB`;
      break;
  }

  return {
    street: 'preflop',
    heroCards,
    board: [],
    heroPos,
    villainPos,
    stackBB,
    pot,
    toCall,
    facingBet,
    spotType: spot.type,
    handNotation,
    villainAction,
    description,
    betSizes: buildBetSizes(pot, toCall, facingBet),
  };
}

function generatePostflop(heroCards, used) {
  const boardCount = pick([3, 4, 5]);
  const board = dealCards(boardCount, used);
  board.forEach((c) => used.add(c.id));

  const street = { 3: 'flop', 4: 'turn', 5: 'river' }[boardCount];
  const spot = weightedPick(POSTFLOP_SPOTS);
  const heroPos = pick(['IP', 'OOP']);
  const villainPos = heroPos === 'IP' ? 'OOP' : 'IP';
  const stackBB = pick([40, 60, 80, 100]);
  const handNotation = parseHandNotation(heroCards);
  const pot = pick([6, 10, 14, 18, 24, 30]);

  let toCall = 0;
  let facingBet = false;
  let villainAction = '';
  let description = '';

  switch (spot.type) {
    case 'facing_bet':
      toCall = roundBB(pot * pick([0.33, 0.5, 0.66, 0.75]));
      facingBet = true;
      villainAction = `Bets ${toCall} BB (${Math.round((toCall / pot) * 100)}% pot)`;
      description = `${street.charAt(0).toUpperCase() + street.slice(1)} — ${heroPos === 'IP' ? 'in position' : 'out of position'} with ${handNotation}. Villain bets.`;
      break;
    case 'checked_to':
      toCall = 0;
      facingBet = false;
      villainAction = 'Checks';
      description = `${street.charAt(0).toUpperCase() + street.slice(1)} — checked to you ${heroPos === 'IP' ? 'in position' : 'out of position'} with ${handNotation}.`;
      break;
    case 'facing_raise':
      toCall = roundBB(pot * pick([0.5, 0.75, 1.0]));
      facingBet = true;
      villainAction = `Raises to ${toCall} BB`;
      description = `You bet, villain raises. ${street} with ${handNotation}.`;
      break;
  }

  return {
    street,
    heroCards,
    board,
    heroPos,
    villainPos,
    stackBB,
    pot,
    toCall,
    facingBet,
    spotType: spot.type,
    handNotation,
    villainAction,
    description,
    betSizes: buildBetSizes(pot, toCall, facingBet),
  };
}

function buildBetSizes(pot, toCall, facingBet) {
  if (facingBet) {
    return {
      fold: true,
      call: toCall,
      bet33: null,
      bet50: null,
      bet75: null,
      bet100: null,
      raise33: roundBB(pot * 0.33 + toCall),
      raise50: roundBB(pot * 0.5 + toCall),
      raise75: roundBB(pot * 0.75 + toCall),
      raise100: roundBB(pot + toCall),
    };
  }
  return {
    fold: false,
    call: false,
    bet33: roundBB(pot * 0.33),
    bet50: roundBB(pot * 0.5),
    bet75: roundBB(pot * 0.75),
    bet100: roundBB(pot),
    check: true,
  };
}

function roundBB(n) {
  return Math.round(n * 2) / 2;
}

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function weightedPick(items) {
  const total = items.reduce((s, i) => s + i.weight, 0);
  let r = Math.random() * total;
  for (const item of items) {
    r -= item.weight;
    if (r <= 0) return item;
  }
  return items[items.length - 1];
}

function pickPositionNot(pos) {
  const others = POSITIONS.filter((p) => p !== pos);
  return pick(others);
}

export function boardTexture(board) {
  if (board.length === 0) return 'none';
  const suits = board.map((c) => c.suit);
  const ranks = board.map((c) => c.rank);
  const suitCounts = {};
  for (const s of suits) suitCounts[s] = (suitCounts[s] || 0) + 1;
  const maxSuit = Math.max(...Object.values(suitCounts));
  const paired = new Set(ranks).size < ranks.length;

  if (maxSuit >= 3 || paired) return 'wet';
  if (maxSuit === 2) return 'semi-wet';
  return 'dry';
}
