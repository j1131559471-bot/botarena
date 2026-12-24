# BotArena

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

A complete browser app where autonomous bot strategies compete in replayable
sealed-bid delivery duels. Watch a duel live, replay a loss order by order
from its seed, check the round-robin leaderboard, and compare two versions
of a bot on identical opponents and seeds.

## Rules (implemented exactly in `game/src/engine.js`)
- A duel is 30 delivery orders: size 1–5 capacity units, ceiling 8–28 points.
- Each bot starts each leg with 24 capacity units. Cost is 3 points per unit.
- Each bot submits one hidden integer bid or passes. A bid is valid only
  above cost, at most the ceiling, with enough capacity left.
- Lowest valid bid wins; equal bids go to the fixed seat priority (seat A).
  No valid bid: the order goes to nobody.
- Winner spends capacity and earns bid − cost. The same orders are played
  twice with seats swapped; higher total wins, equal totals draw.
- Same seed + same bots = identical duel log; seed and log hash are shown.

## Run it
```sh
node serve.ts        # then open http://localhost:8080
# or any static server over game/, e.g. python3 -m http.server -d game
```
No build step, no network requests, no external assets.

## Bot interface
A bot is a JavaScript object `{ id, name, version, blurb, bid(state) }`.
`state = { order:{index,size,ceiling}, ordersLeft, capacityLeft, myScore,
seat, leg, seed, history }`; return an integer bid or `null` to pass.
Built-ins in `game/src/bots.js`: Sprint (volume), Marge (margin),
Taktik v1/v2 (capacity-aware), Zufall-fix (seeded random), Sniper
(high-margin only). Add a bot by appending it to `builtInBots`.

## Developer page
Shows the interface and exports/imports a full duel log as JSON
(`botarena-duel-log/v1`, hash-verified on import).

MIT licensed. No libraries used.
