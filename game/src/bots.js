// Built-in deterministic bots. Bot interface: { id, name, version, blurb,
// bid(state) } where state = { order, ordersLeft, capacityLeft, myScore,
// seat, leg, seed, history } and bid returns an integer bid or null to pass.
// A bid must be above cost (3/unit), at most the ceiling, and fit capacity.
import { orderCost, seededRandom } from './engine.js';

function clampBid(want, state) {
  const cost = orderCost(state.order);
  if (state.capacityLeft < state.order.size) return null;
  const bid = Math.min(state.order.ceiling, Math.max(cost + 1, Math.round(want)));
  return bid > cost ? bid : null;
}

export const sprintBot = {
  id: 'sprint', name: 'Sprint', version: 'v1',
  blurb: 'Bids cost+1 to win volume while capacity lasts.',
  bid(state) { return clampBid(orderCost(state.order) + 1, state); },
};

export const margeBot = {
  id: 'marge', name: 'Marge', version: 'v1',
  blurb: 'Bids for margin: 80% of the ceiling, passes on thin orders.',
  bid(state) {
    const cost = orderCost(state.order);
    if (state.order.ceiling - cost < 4) return null;
    return clampBid(state.order.ceiling * 0.8, state);
  },
};

export const taktikBot = {
  id: 'taktik', name: 'Taktik', version: 'v2',
  blurb: 'Adapts margin to remaining capacity vs orders left.',
  bid(state) {
    const cost = orderCost(state.order);
    const scarcity = state.ordersLeft / Math.max(1, state.capacityLeft);
    const margin = Math.max(1, Math.round((state.order.ceiling - cost) * Math.min(0.85, 0.25 + scarcity * 0.18)));
    if (scarcity > 2.2 && state.order.ceiling - cost < 6) return null; // save capacity
    return clampBid(cost + margin, state);
  },
};

export const taktikV1Bot = {
  id: 'taktik-v1', name: 'Taktik', version: 'v1',
  blurb: 'Older Taktik: fixed cost+3 margin, no capacity saving.',
  bid(state) { return clampBid(orderCost(state.order) + 3, state); },
};

export const zufallBot = {
  id: 'zufall-fix', name: 'Zufall-fix', version: 'v1',
  blurb: 'Seeded pseudo-random bid between cost+1 and the ceiling.',
  bid(state) {
    const cost = orderCost(state.order);
    const rand = seededRandom(state.seed * 7919 + state.leg * 104729 + state.order.index * 1299709 + (state.seat === 'A' ? 7 : 13));
    return clampBid(cost + 1 + rand() * Math.max(0, state.order.ceiling - cost - 1), state);
  },
};

export const sniperBot = {
  id: 'sniper', name: 'Sniper', version: 'v1',
  blurb: 'Only takes high-margin orders, bids just under the ceiling share.',
  bid(state) {
    const cost = orderCost(state.order);
    if (state.order.ceiling - cost < 9) return null;
    return clampBid(cost + Math.ceil((state.order.ceiling - cost) * 0.45), state);
  },
};

export const builtInBots = [sprintBot, margeBot, taktikBot, taktikV1Bot, zufallBot, sniperBot];
export function botById(id) { return builtInBots.find((b) => b.id === id) || builtInBots[0]; }

// Round-robin leaderboard: every pair, both seat orders are inside runDuel,
// several seeds per pair for a stable table.
export function roundRobinLeaderboard(bots, seeds, runDuel) {
  const table = new Map(bots.map((b) => [b.id, {
    bot: b, played: 0, wins: 0, draws: 0, losses: 0, points: 0, scoreFor: 0,
  }]));
  for (let i = 0; i < bots.length; i++) {
    for (let j = i + 1; j < bots.length; j++) {
      for (const seed of seeds) {
        const log = runDuel(bots[i], bots[j], seed);
        const a = table.get(bots[i].id), b = table.get(bots[j].id);
        a.played++; b.played++;
        a.scoreFor += log.totalX; b.scoreFor += log.totalY;
        if (log.winner === 'draw') { a.draws++; b.draws++; a.points++; b.points++; }
        else if (log.winner === bots[i].id) { a.wins++; b.losses++; a.points += 3; }
        else { b.wins++; a.losses++; b.points += 3; }
      }
    }
  }
  return [...table.values()]
    .map((r) => ({ ...r, avgScore: r.played ? r.scoreFor / r.played : 0 }))
    .sort((x, y) => y.points - x.points || y.avgScore - x.avgScore);
}

// Version comparison: X and Y vs the same opponents on the same seeds;
// lists every order whose winner/profit changed between the two versions.
export function compareBotVersions(botX, botY, opponents, seeds, runDuel) {
  const rows = [];
  const changedOrders = [];
  let totalX = 0, totalY = 0;
  for (const opp of opponents) {
    for (const seed of seeds) {
      const lx = runDuel(botX, opp, seed);
      const ly = runDuel(botY, opp, seed);
      totalX += lx.totalX; totalY += ly.totalX;
      rows.push({ opponent: opp.id, seed, scoreX: lx.totalX, scoreY: ly.totalX, oppVsX: lx.totalY, oppVsY: ly.totalY });
      for (const leg of ['leg1', 'leg2']) {
        lx[leg].forEach((row, i) => {
          const other = ly[leg][i];
          if (row.winner !== other.winner || row.profit !== other.profit) {
            changedOrders.push({
              opponent: opp.id, seed, leg: row.leg, index: row.index,
              size: row.size, ceiling: row.ceiling,
              xBid: leg === 'leg1' ? row.bidA : row.bidB,
              yBid: leg === 'leg1' ? other.bidA : other.bidB,
              xWinner: row.winner, yWinner: other.winner,
            });
          }
        });
      }
    }
  }
  return { rows, changedOrders, totalX, totalY, diff: totalY - totalX };
}
