const SUITS = ['h', 'd', 'c', 's'];
const SUIT_SYMBOLS = { h: '♥', d: '♦', c: '♣', s: '♠' };
export const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A'];
const RANK_VALUES = Object.fromEntries(RANKS.map((r, i) => [r, i + 2]));

export function createDeck() {
  const deck = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push({ rank, suit, id: `${rank}${suit}` });
    }
  }
  return deck;
}

export function shuffle(deck) {
  const arr = [...deck];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function dealCards(count, used = new Set()) {
  const deck = shuffle(createDeck().filter((c) => !used.has(c.id)));
  return deck.slice(0, count);
}

export function isRedSuit(suit) {
  return suit === 'h' || suit === 'd';
}

export function cardToString(card) {
  return `${card.rank}${SUIT_SYMBOLS[card.suit]}`;
}

export function rankValue(rank) {
  return RANK_VALUES[rank];
}

export function parseHandNotation(cards) {
  const [a, b] = [...cards].sort((x, y) => rankValue(y.rank) - rankValue(x.rank));
  const suited = a.suit === b.suit;
  if (a.rank === b.rank) return `${a.rank}${b.rank}`;
  return `${a.rank}${b.rank}${suited ? 's' : 'o'}`;
}

export function renderCard(card, className = '') {
  const el = document.createElement('div');
  el.className = `card card--${isRedSuit(card.suit) ? 'red' : 'black'} card--dealt ${className}`.trim();
  el.setAttribute('aria-label', cardToString(card));
  el.innerHTML = `
    <span class="card__rank">${card.rank}</span>
    <span class="card__suit">${SUIT_SYMBOLS[card.suit]}</span>
  `;
  return el;
}

export function renderCardBack() {
  const el = document.createElement('div');
  el.className = 'card card--back';
  el.setAttribute('aria-hidden', 'true');
  return el;
}
