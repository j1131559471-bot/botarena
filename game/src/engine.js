// BotArena duel engine: sealed-bid delivery orders, fully deterministic.
// Rules: 30 orders (size 1-5, ceiling 8-28), each bot starts a leg with 24
// capacity, cost is 3 points per unit, a valid bid is an integer above cost,
// at most the ceiling, with enough capacity left. Lowest valid bid wins;
// equal bids go to the fixed seat priority (seat A). The winner spends the
// capacity and earns bid minus cost. The same 30 orders are played twice
// with seats swapped; higher total score wins, equal totals draw.

export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const SEAT_PRIORITY = 'A'; // fixed tie-break, shown in the UI

export function seededRandom(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateOrders(seed) {
  const rand = seededRandom(seed);
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i++) {
    orders.push({
      index: i + 1,
      size: 1 + Math.floor(rand() * 5),        // 1..5 capacity units
      ceiling: 8 + Math.floor(rand() * 21),    // 8..28 points
    });
  }
  return orders;
}

export function orderCost(order) { return order.size * COST_PER_UNIT; }

export function isValidBid(bid, order, capacityLeft) {
  return Number.isInteger(bid)
    && bid > orderCost(order)
    && bid <= order.ceiling
    && capacityLeft >= order.size;
}

// A bot is a function bid(state) -> integer bid | null (pass).
// state = { order, ordersLeft, capacityLeft, myScore, seat, leg, history }
export function playLeg(orders, botA, botB, leg, seed) {
  const seats = [
    { bot: botA, capacity: START_CAPACITY, score: 0, won: 0 },
    { bot: botB, capacity: START_CAPACITY, score: 0, won: 0 },
  ];
  const rows = [];
  orders.forEach((order, i) => {
    const bids = seats.map((s, seat) => {
      const state = {
        order, ordersLeft: orders.length - i, capacityLeft: s.capacity,
        myScore: s.score, seat: seat === 0 ? 'A' : 'B', leg, seed,
        history: rows.slice(),
      };
      let bid = null;
      try { bid = s.bot.bid(state); } catch { bid = null; }
      return isValidBid(bid, order, s.capacity) ? bid : null;
    });
    let winner = null;
    if (bids[0] !== null && bids[1] !== null) winner = bids[0] <= bids[1] ? 0 : 1; // tie -> seat A
    else if (bids[0] !== null) winner = 0;
    else if (bids[1] !== null) winner = 1;
    let profit = 0;
    if (winner !== null) {
      profit = bids[winner] - orderCost(order);
      seats[winner].capacity -= order.size;
      seats[winner].score += profit;
      seats[winner].won += 1;
    }
    rows.push({
      leg, index: order.index, size: order.size, ceiling: order.ceiling,
      cost: orderCost(order), bidA: bids[0], bidB: bids[1],
      winner: winner === null ? null : (winner === 0 ? 'A' : 'B'),
      profit,
      capacityA: seats[0].capacity, capacityB: seats[1].capacity,
      scoreA: seats[0].score, scoreB: seats[1].score,
      reason: explainOrder(order, bids, winner),
    });
  });
  return { rows, scoreA: seats[0].score, scoreB: seats[1].score, wonA: seats[0].won, wonB: seats[1].won };
}

export function explainOrder(order, bids, winner) {
  const cost = orderCost(order);
  if (winner === null) return `No valid bid (cost ${cost}, ceiling ${order.ceiling}) — order goes to nobody.`;
  const w = winner === 0 ? 'A' : 'B';
  const other = bids[1 - winner];
  if (other === null) return `Seat ${w} wins unopposed at ${bids[winner]} (cost ${cost}, profit ${bids[winner] - cost}).`;
  if (bids[0] === bids[1]) return `Equal bids ${bids[0]} — fixed seat priority gives it to seat A.`;
  return `Seat ${w} underbids ${other} with ${bids[winner]} (cost ${cost}, profit ${bids[winner] - cost}).`;
}

// Full duel: same orders twice, seats swapped. botX/botY are the two bots;
// leg 1 seats X as A, leg 2 seats Y as A. Totals decide the duel.
export function runDuel(botX, botY, seed) {
  const orders = generateOrders(seed);
  const leg1 = playLeg(orders, botX, botY, 1, seed);
  const leg2 = playLeg(orders, botY, botX, 2, seed);
  const totalX = leg1.scoreA + leg2.scoreB;
  const totalY = leg1.scoreB + leg2.scoreA;
  const log = {
    format: 'botarena-duel-log/v1', seed,
    botX: botX.id, botY: botY.id, seatPriority: SEAT_PRIORITY,
    orders, leg1: leg1.rows, leg2: leg2.rows,
    totalX, totalY,
    winner: totalX === totalY ? 'draw' : (totalX > totalY ? botX.id : botY.id),
  };
  log.hash = duelLogHash(log);
  return log;
}

export function duelLogHash(log) {
  const { hash, ...rest } = log;
  const text = JSON.stringify(rest);
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    h1 = Math.imul(h1 ^ text.charCodeAt(i), 0x01000193) >>> 0;
    h2 = Math.imul(h2 + text.charCodeAt(i), 0x85ebca6b) >>> 0;
  }
  return (h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0')).slice(0, 12);
}

export function exportDuelLogJson(log) { return JSON.stringify(log, null, 2); }

export function importDuelLogJson(text) {
  const log = JSON.parse(text);
  if (log.format !== 'botarena-duel-log/v1') throw new Error('not a botarena-duel-log/v1 file');
  if (duelLogHash(log) !== log.hash) throw new Error('log hash mismatch — file was edited');
  return log;
}
