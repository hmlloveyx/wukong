(function () {
  'use strict';

  const C = TW.C;
  const CLASSES = TW.CLASSES;
  const HEROES = TW.HEROES;
  const RECIPES = TW.RECIPES;
  const WAVES = TW.WAVES;
  const ENEMIES = TW.ENEMIES;
  const GLYPHS = TW.GLYPHS;
  const GLYPH_MAP = TW.GLYPH_MAP;

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function distance(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  function pick(list) {
    return list[Math.floor(Math.random() * list.length)];
  }

  function cellsOfHero(hero) {
    if (!hero) return [];
    if (Array.isArray(hero.cellIndices) && hero.cellIndices.length) {
      return hero.cellIndices.slice();
    }
    return typeof hero.cellIndex === 'number' ? [hero.cellIndex] : [];
  }

  function buildGeometry(foe) {
    const gridY = foe ? C.FOE_GRID_Y : C.PLAYER_GRID_Y;
    const map = C.SIDE_MAP;
    const at = function (row, col) {
      const mapRow = foe ? C.GRID_ROWS - 1 - row : row;
      const mapCol = foe ? C.GRID_COLS - 1 - col : col;
      return {
        row: mapRow,
        col: mapCol,
        x: C.GRID_X + mapCol * C.CELL + C.CELL / 2,
        y: gridY + mapRow * C.CELL + C.CELL / 2,
        size: C.CELL
      };
    };

    const tiles = [];
    const grid = [];
    const cells = [];
    let gateCell = null;
    let tangCell = null;
    let gateAt = null;
    let tangAt = null;
    for (let row = 0; row < C.GRID_ROWS; row += 1) {
      grid[row] = [];
      for (let col = 0; col < C.GRID_COLS; col += 1) {
        const mark = map[row][col];
        const tile = at(row, col);
        if (mark === 'B' || mark === 'P') {
          tile.kind = 'field';
          tile.index = cells.length;
          tile.sealed = mark === 'P';
          tile.state = tile.sealed ? 'sealed' : 'open';
          cells.push(tile);
        } else if (mark === 'G') {
          tile.kind = 'gate';
          tile.index = -1;
          gateCell = tile;
          gateAt = { row: row, col: col };
        } else if (mark === 'T') {
          tile.kind = 'shrine';
          tile.index = -1;
          tangCell = tile;
          tangAt = { row: row, col: col };
        } else {
          tile.kind = 'road';
          tile.index = -1;
        }
        tiles.push(tile);
        grid[row][col] = tile;
      }
    }

    const pathCells = [];
    if (gateAt && tangAt) {
      const keyOf = function (row, col) {
        return row * C.GRID_COLS + col;
      };
      const prevOf = new Map();
      const visited = new Set([keyOf(gateAt.row, gateAt.col)]);
      const queue = [gateAt];
      while (queue.length) {
        const current = queue.shift();
        if (current.row === tangAt.row && current.col === tangAt.col) break;
        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (step) {
          const row = current.row + step[0];
          const col = current.col + step[1];
          if (row < 0 || row >= C.GRID_ROWS || col < 0 || col >= C.GRID_COLS) return;
          const mark = map[row][col];
          if (mark !== 'R' && mark !== 'T') return;
          const key = keyOf(row, col);
          if (visited.has(key)) return;
          visited.add(key);
          prevOf.set(key, current);
          queue.push({ row: row, col: col });
        });
      }
      const chain = [];
      let cursor = tangAt;
      let guard = C.GRID_ROWS * C.GRID_COLS;
      while (guard > 0) {
        chain.push(grid[cursor.row][cursor.col]);
        if (cursor.row === gateAt.row && cursor.col === gateAt.col) break;
        const before = prevOf.get(keyOf(cursor.row, cursor.col));
        if (!before) break;
        cursor = before;
        guard -= 1;
      }
      chain.reverse();
      chain.forEach(function (tile) {
        pathCells.push(tile);
      });
    }
    const start = pathCells[0] || gateCell || at(0, 0);
    const shrineCell = pathCells[pathCells.length - 1] || tangCell || at(0, 0);
    const shrine = { x: shrineCell.x, y: shrineCell.y };

    const nodes = pathCells.map(function (cell) {
      return { x: cell.x, y: cell.y };
    });
    const points = [{ x: nodes[0].x, y: nodes[0].y, d: 0 }];
    let running = 0;
    for (let i = 1; i < nodes.length; i += 1) {
      const a = nodes[i - 1];
      const b = nodes[i];
      const length = Math.hypot(b.x - a.x, b.y - a.y);
      const steps = Math.max(1, Math.round(length / 5));
      for (let s = 1; s <= steps; s += 1) {
        const t = s / steps;
        points.push({
          x: a.x + (b.x - a.x) * t,
          y: a.y + (b.y - a.y) * t,
          d: running + length * t
        });
      }
      running += length;
    }

    return {
      foe: foe,
      gridY: gridY,
      tiles: tiles,
      pathCells: pathCells,
      start: { x: start.x, y: start.y },
      gate: { x: start.x, y: start.y },
      shrine: shrine,
      cells: cells,
      path: { points: points, total: running, nodes: nodes }
    };
  }

  class Game {
    constructor() {
      this.listeners = new Map();
      this.geometry = {
        player: buildGeometry(false),
        foe: buildGeometry(true)
      };
      this.reset();
    }

    reset() {
      this.state = 'menu';
      this.phase = 'idle';
      this.paused = false;
      this.speed = 1;
      this.waveIndex = 0;
      this.currentWave = null;
      this.prepLeft = 0;
      this.prepTotal = 0;
      this.waveClock = 0;
      this.spawnQueue = [];
      this.nextWaveTimer = 0;
      this.time = 0;
      this.ultimateCharge = 0;
      this.cardSeq = 0;
      this.heroSeq = 0;
      this.enemySeq = 0;
      this.result = null;
      this.selectedCardId = null;
      this.selectedHeroId = null;
      this.inspectedCardId = null;
      this.inspectedHeroId = null;
      this.hoverCell = -1;
      this.draggingHeroId = null;
      this.sides = {
        player: this.createSide('player'),
        foe: this.createSide('foe')
      };
    }

    createSide(key) {
      const foe = key === 'foe';
      const geometry = this.geometry[key];
      geometry.cells.forEach(function (cell) {
        cell.state = cell.sealed ? 'sealed' : 'open';
      });
      return {
        key: key,
        foe: foe,
        maxTangLife: C.START_LIFE,
        tangLife: C.START_LIFE,
        gold: foe ? C.AI_START_GOLD : C.START_GOLD,
        shovels: 0,
        hand: [],
        boardCards: [],
        heroes: [],
        enemies: [],
        cells: geometry.cells,
        path: geometry.path,
        shrine: geometry.shrine,
        gate: geometry.gate,
        kills: 0,
        bossKills: 0,
        merges: 0,
        upgrades: 0,
        draws: 0,
        ai: {
          drawTimer: 1.2,
          goldTimer: 0,
          think: 0
        }
      };
    }

    get player() { return this.sides.player; }
    get foe() { return this.sides.foe; }
    get hand() { return this.sides.player.hand; }
    get boardCards() { return this.sides.player.boardCards; }
    get heroes() { return this.sides.player.heroes; }
    get enemies() { return this.sides.player.enemies; }
    get cells() { return this.sides.player.cells; }
    get path() { return this.sides.player.path; }

    get gold() { return this.sides.player.gold; }
    set gold(value) { this.sides.player.gold = value; }
    get life() { return this.sides.player.tangLife; }
    set life(value) { this.sides.player.tangLife = value; }
    get maxLife() { return this.sides.player.maxTangLife; }
    get foeLife() { return this.sides.foe.tangLife; }
    set foeLife(value) { this.sides.foe.tangLife = value; }
    get maxFoeLife() { return this.sides.foe.maxTangLife; }

    start() {
      this.reset();
      this.state = 'playing';
      this.phase = 'prep';
      this.waveIndex = 0;
      this.currentWave = this.waveAt(0);
      this.prepTotal = C.FIRST_PREP;
      this.prepLeft = C.FIRST_PREP;

      this.addCard(this.foe, '悟');
      this.addCard(this.foe, '空');
      this.aiPlaceAll();

      this.emit('start', this.getSnapshot());
      this.emit('prepare', {
        wave: this.currentWave,
        waveNumber: 1,
        seconds: this.prepLeft,
        first: true
      });
      this.touch();
    }

    toMenu() {
      this.reset();
      this.emit('menu');
      this.touch();
    }

    on(type, handler) {
      if (!this.listeners.has(type)) this.listeners.set(type, new Set());
      this.listeners.get(type).add(handler);
      return function () {
        this.off(type, handler);
      }.bind(this);
    }

    off(type, handler) {
      if (this.listeners.has(type)) this.listeners.get(type).delete(handler);
    }

    emit(type, payload) {
      const handlers = this.listeners.get(type);
      if (!handlers) return;
      handlers.forEach(function (handler) {
        try {
          handler(payload);
        } catch (error) {
          console.error('[TW] listener failed:', type, error);
        }
      });
    }

    touch() {
      this.emit('change', this.getSnapshot());
    }

    getSnapshot() {
      return {
        state: this.state,
        phase: this.phase,
        gold: this.gold,
        life: this.life,
        maxLife: this.maxLife,
        foeLife: this.foeLife,
        maxFoeLife: this.maxFoeLife,
        waveIndex: this.waveIndex,
        waveNumber: this.waveIndex + 1,
        waveTotal: C.MAX_WAVES,
        endless: this.waveIndex >= C.MAX_WAVES,
        prepLeft: this.prepLeft,
        prepTotal: this.prepTotal,
        handCount: this.hand.length,
        shovels: this.player.shovels,
        enemyCount: this.aliveEnemyCount(),
        foeEnemyCount: this.aliveFoeEnemyCount(),
        ultimateCharge: this.ultimateCharge,
        kills: this.player.kills,
        merges: this.player.merges,
        speed: this.speed,
        paused: this.paused
      };
    }

    setSpeed(value) {
      this.speed = value === 2 ? 2 : 1;
      this.touch();
    }

    setPaused(value) {
      this.paused = Boolean(value);
      this.touch();
    }

    pointAtDistance(path, distanceValue) {
      const points = path.points;
      const target = clamp(distanceValue, 0, path.total);
      let low = 0;
      let high = points.length - 1;
      while (low < high - 1) {
        const mid = (low + high) >> 1;
        if (points[mid].d <= target) low = mid;
        else high = mid;
      }
      const a = points[low];
      const b = points[high];
      const span = Math.max(0.0001, b.d - a.d);
      const ratio = (target - a.d) / span;
      return {
        x: a.x + (b.x - a.x) * ratio,
        y: a.y + (b.y - a.y) * ratio,
        angle: Math.atan2(b.y - a.y, b.x - a.x)
      };
    }

    getCellAt(x, y, radius) {
      let best = -1;
      let bestDistance = radius || C.CELL * 0.56;
      for (let i = 0; i < this.cells.length; i += 1) {
        const cell = this.cells[i];
        const d = Math.hypot(cell.x - x, cell.y - y);
        if (d <= bestDistance) {
          best = i;
          bestDistance = d;
        }
      }
      return best;
    }

    getCell(index) {
      return this.cells[index] || null;
    }

    getCardAtCell(index) {
      return this.player.boardCards.find(function (card) {
        return card.cellIndex === index;
      }) || null;
    }

    isPairHeroDef(heroDef) {
      return Boolean(heroDef && !heroDef.solo && heroDef.glyphs &&
        heroDef.glyphs.length >= 2);
    }

    heroCells(hero) {
      return cellsOfHero(hero);
    }

    heroOccupiesCell(hero, index) {
      return cellsOfHero(hero).indexOf(index) !== -1;
    }

    resolveHeroFootprint(side, heroDef, anchorIndex, ignoredCardIds, ignoredHeroId) {
      if (!side || !heroDef) return null;
      const ignored = ignoredCardIds instanceof Set
        ? ignoredCardIds
        : new Set(ignoredCardIds || []);
      const anchor = side.cells.find(function (cell) { return cell.index === anchorIndex; });
      if (!anchor || anchor.state !== 'open') return null;

      const cellFree = (index) => {
        const cell = side.cells.find(function (item) { return item.index === index; });
        if (!cell || cell.state !== 'open') return false;
        const card = side.boardCards.find(function (item) {
          return item.cellIndex === index && !ignored.has(item.id);
        });
        if (card) return false;
        return !side.heroes.some((hero) => {
          return hero.id !== ignoredHeroId && this.heroOccupiesCell(hero, index);
        });
      };

      if (!cellFree(anchorIndex)) return null;
      if (!this.isPairHeroDef(heroDef)) return [anchorIndex];

      const trySecond = (row, col) => {
        const second = side.cells.find(function (cell) {
          return cell.row === row && cell.col === col;
        });
        if (!second || !cellFree(second.index)) return null;
        return [anchorIndex, second.index];
      };
      return trySecond(anchor.row, anchor.col + 1) ||
        trySecond(anchor.row, anchor.col - 1) ||
        trySecond(anchor.row + 1, anchor.col) ||
        trySecond(anchor.row - 1, anchor.col);
    }

    footprintCenter(side, cellIndices) {
      const cells = cellIndices.map(function (index) {
        return side.cells.find(function (cell) { return cell.index === index; });
      }).filter(Boolean);
      if (!cells.length) return { x: 0, y: 0 };
      const total = cells.reduce(function (acc, cell) {
        acc.x += cell.x;
        acc.y += cell.y;
        return acc;
      }, { x: 0, y: 0 });
      return { x: total.x / cells.length, y: total.y / cells.length };
    }

    getHeroAtCell(index) {
      return this.player.heroes.find(function (hero) {
        return cellsOfHero(hero).indexOf(index) !== -1;
      }) || null;
    }

    canMoveHeroTo(heroId, cellIndex) {
      const hero = this.getHero(heroId);
      if (!hero) return false;
      const cell = this.getCell(cellIndex);
      if (!cell || cell.state !== 'open') return false;
      if (this.getCardAtCell(cellIndex)) return false;
      return Boolean(this.resolveHeroFootprint(
        this.player,
        HEROES[hero.heroId],
        cellIndex,
        null,
        hero.id
      ));
    }

    getCard(cardId) {
      return this.hand.find(function (card) { return card.id === cardId; }) ||
        this.player.boardCards.find(function (card) { return card.id === cardId; }) ||
        null;
    }

    getHero(heroId) {
      return this.player.heroes.find(function (hero) { return hero.id === heroId; }) || null;
    }

    aliveEnemyCount() {
      return this.player.enemies.reduce(function (count, enemy) {
        return count + (enemy.alive ? 1 : 0);
      }, 0);
    }

    aliveFoeEnemyCount() {
      return this.foe.enemies.reduce(function (count, enemy) {
        return count + (enemy.alive ? 1 : 0);
      }, 0);
    }

    makeCard(side, glyph) {
      const heroId = GLYPH_MAP[glyph];
      const hero = HEROES[heroId];
      if (!hero) return null;
      return {
        id: (side.foe ? 'f' : 'c') + (++this.cardSeq),
        kind: 'card',
        glyph: glyph,
        heroId: heroId,
        owner: hero.name,
        side: side.key
      };
    }

    addCard(side, glyph) {
      const card = this.makeCard(side, glyph);
      if (!card) return null;
      side.hand.push(card);
      return card;
    }

    getRecipeProgress(heroId, side) {
      const target = side || this.player;
      const hero = HEROES[heroId];
      const present = new Set();
      target.hand.forEach(function (card) {
        if (card.kind !== 'hero') present.add(card.glyph);
      });
      target.boardCards.forEach(function (card) { present.add(card.glyph); });
      target.heroes.forEach(function (hero) {
        const summoned = HEROES[hero.heroId];
        if (summoned) summoned.glyphs.forEach(function (glyph) { present.add(glyph); });
      });
      const have = hero.glyphs.filter(function (glyph) { return present.has(glyph); });
      const missing = hero.glyphs.filter(function (glyph) { return !present.has(glyph); });
      return {
        hero: hero,
        have: have,
        missing: missing,
        count: have.length
      };
    }

    glyphWeight(glyph) {
      const hero = HEROES[GLYPH_MAP[glyph]];
      return hero && hero.solo ? C.SOLO_GLYPH_WEIGHT : C.PAIR_GLYPH_WEIGHT;
    }

    glyphPool(exclude) {
      const skip = exclude || null;
      const pool = [];
      GLYPHS.forEach((glyph) => {
        if (skip && skip.has(glyph)) return;
        const weight = this.glyphWeight(glyph);
        for (let i = 0; i < weight; i += 1) pool.push(glyph);
      });
      return pool;
    }

    chooseDrawGlyph() {
      const progress = RECIPES.map((hero) => this.getRecipeProgress(hero.id));
      const nearReady = progress.filter(function (item) {
        return item.count === 1 && item.missing.length === 1;
      });
      if (nearReady.length && Math.random() < C.NEAR_READY_LUCK) {
        return pick(nearReady).missing[0];
      }

      const counts = {};
      this.hand.concat(this.player.boardCards).forEach(function (card) {
        if (card.kind !== 'hero') counts[card.glyph] = (counts[card.glyph] || 0) + 1;
      });
      const weighted = [];
      GLYPHS.forEach((glyph) => {
        const count = counts[glyph] || 0;
        const scarcity = count === 0 ? 5 : count === 1 ? 3 : 1;
        const weight = this.glyphWeight(glyph) * scarcity;
        for (let i = 0; i < weight; i += 1) weighted.push(glyph);
      });
      return pick(weighted);
    }

    recruitCost() {
      return C.DRAW_COST +
        Math.floor(this.waveIndex / C.RECRUIT_STEP_WAVES) * C.RECRUIT_STEP;
    }

    rollShovelDrop() {
      return Math.random() < C.SHOVEL_DROP_CHANCE;
    }

    recruitCards() {
      if (this.state !== 'playing') return { ok: false, reason: 'state' };
      const cost = this.recruitCost();
      if (this.gold < cost) return { ok: false, reason: 'gold' };

      const replaced = this.hand.slice();

      this.gold -= cost;
      this.hand.length = 0;
      const cards = [];
      const picked = new Set();
      for (let i = 0; i < C.RECRUIT_SIZE; i += 1) {
        let glyph = this.chooseDrawGlyph();
        if (picked.has(glyph)) {
          const pool = this.glyphPool(picked);
          if (pool.length) glyph = pick(pool);
        }
        picked.add(glyph);
        const card = this.addCard(this.player, glyph);
        if (card) cards.push(card);
      }
      this.player.draws += cards.length;
      const shovels = this.rollShovelDrop() ? 1 : 0;
      this.player.shovels += shovels;
      this.selectedCardId = null;
      this.selectedHeroId = null;
      this.emit('draw', {
        cards: cards,
        replaced: replaced,
        cost: cost,
        shovels: shovels
      });
      this.touch();
      return { ok: true, cards: cards, replaced: replaced, cost: cost, shovels: shovels };
    }

    digCell(cellIndex) {
      if (this.state !== 'playing') return { ok: false, reason: 'state' };
      const cell = this.getCell(cellIndex);
      if (!cell) return { ok: false, reason: 'cell' };
      if (cell.state !== 'sealed') return { ok: false, reason: 'opened' };
      if (this.player.shovels <= 0) return { ok: false, reason: 'shovel' };
      this.player.shovels -= 1;
      cell.state = 'open';
      this.emit('dig', {
        side: 'player',
        cell: cell,
        cellIndex: cell.index,
        shovels: this.player.shovels
      });
      this.touch();
      return { ok: true, cell: cell, shovels: this.player.shovels };
    }

    placeCard(cardId, cellIndex) {
      if (this.state !== 'playing') return { ok: false, reason: 'state' };
      const cell = this.getCell(cellIndex);
      if (!cell) return { ok: false, reason: 'cell' };
      if (cell.state !== 'open') return { ok: false, reason: 'sealed' };
      const index = this.hand.findIndex(function (card) { return card.id === cardId; });
      if (index === -1) return { ok: false, reason: 'card' };
      if (this.hand[index].kind === 'hero') return { ok: false, reason: 'hero-card' };
      const targetCard = this.getCardAtCell(cellIndex);
      if (targetCard) {
        if (this.pairRecipe(cardId, targetCard.id)) {
          return this.mergeCardAt(cardId, targetCard.id);
        }
        return { ok: false, reason: 'occupied' };
      }
      const targetHero = this.getHeroAtCell(cellIndex);
      if (targetHero) {
        const soloDef = this.soloUpgradeDef(cardId, targetHero.id);
        if (soloDef) {
          if (targetHero.tier >= C.MAX_TIER) return { ok: false, reason: 'max-tier' };
          if (targetHero.tier !== 1) return { ok: false, reason: 'solo-tier' };
          return this.upgradeSoloWithCard(cardId, targetHero.id);
        }
        if (HEROES[this.hand[index].heroId] && HEROES[this.hand[index].heroId].solo) {
          return { ok: false, reason: 'solo-mismatch' };
        }
        return { ok: false, reason: 'occupied' };
      }
      const card = this.hand.splice(index, 1)[0];
      card.cellIndex = cellIndex;
      this.player.boardCards.push(card);
      this.selectedCardId = null;
      this.inspectedCardId = null;
      this.inspectedHeroId = null;

      const completed = this.findCompletedRecipe(this.player);
      if (completed) {
        const usedIds = new Set(completed.cards.map(function (item) { return item.id; }));
        const footprint = this.resolveHeroFootprint(
          this.player,
          completed.hero,
          cellIndex,
          usedIds
        );
        if (!footprint) {
          const boardIndex = this.player.boardCards.indexOf(card);
          if (boardIndex !== -1) this.player.boardCards.splice(boardIndex, 1);
          delete card.cellIndex;
          this.hand.splice(Math.min(index, this.hand.length), 0, card);
          return { ok: false, reason: 'space' };
        }
        this.player.boardCards = this.player.boardCards.filter(function (item) {
          return !usedIds.has(item.id);
        });
        const hero = this.spawnHero(this.player, completed.hero, cellIndex, undefined, footprint);
        this.player.merges += 1;
        this.emit('merge', {
          side: 'player',
          hero: hero,
          heroDef: completed.hero,
          cellIndex: cellIndex,
          cellIndices: footprint,
          cards: completed.cards
        });
        this.touch();
        return { ok: true, merged: true, hero: hero };
      }

      this.emit('place', { side: 'player', card: card, cellIndex: cellIndex });
      this.touch();
      return { ok: true, merged: false, card: card };
    }

    pairRecipe(cardId, targetCardId) {
      const card = this.hand.find(function (item) { return item.id === cardId; });
      const target = this.player.boardCards.find(function (item) {
        return item.id === targetCardId;
      });
      if (!card || !target || card.kind !== 'card' || target.kind !== 'card') return null;
      if (card.glyph === target.glyph) return null;
      for (let i = 0; i < RECIPES.length; i += 1) {
        const hero = RECIPES[i];
        if (hero.solo || hero.glyphs.length !== 2) continue;
        if (hero.glyphs.indexOf(card.glyph) !== -1 &&
          hero.glyphs.indexOf(target.glyph) !== -1) {
          return hero;
        }
      }
      return null;
    }

    soloUpgradeDef(cardId, heroId) {
      const card = this.hand.find(function (item) { return item.id === cardId; });
      const hero = this.player.heroes.find(function (item) { return item.id === heroId; });
      if (!card || !hero || card.kind !== 'card') return null;
      const def = HEROES[card.heroId];
      if (!def || !def.solo || def.glyphs.length !== 1) return null;
      if (def.glyphs[0] !== card.glyph || hero.heroId !== def.id) return null;
      return def;
    }

    upgradeSoloWithCard(cardId, heroId) {
      if (this.state !== 'playing') return { ok: false, reason: 'state' };
      const hero = this.getHero(heroId);
      const def = this.soloUpgradeDef(cardId, heroId);
      if (!hero || !def) return { ok: false, reason: 'solo-mismatch' };
      if (hero.tier >= C.MAX_TIER) return { ok: false, reason: 'max-tier' };
      if (hero.tier !== 1) return { ok: false, reason: 'solo-tier' };
      const handIndex = this.hand.findIndex(function (item) { return item.id === cardId; });
      if (handIndex === -1) return { ok: false, reason: 'card' };
      const card = this.hand.splice(handIndex, 1)[0];
      hero.tier += 1;
      hero.cooldown = Math.min(hero.cooldown, 0.2);
      this.selectedHeroId = hero.id;
      this.selectedCardId = null;
      this.inspectedHeroId = hero.id;
      this.inspectedCardId = null;
      this.player.upgrades += 1;
      this.emit('upgrade', {
        side: 'player',
        hero: hero,
        heroDef: def,
        tier: hero.tier,
        card: card
      });
      this.touch();
      return { ok: true, upgraded: true, hero: hero, card: card };
    }

    mergeCardAt(cardId, targetCardId) {
      if (this.state !== 'playing') return { ok: false, reason: 'state' };
      const target = this.player.boardCards.find(function (item) {
        return item.id === targetCardId;
      });
      const heroDef = this.pairRecipe(cardId, targetCardId);
      if (!target || !heroDef) return { ok: false, reason: 'pair' };
      const cell = this.getCell(target.cellIndex);
      if (!cell || cell.state !== 'open') return { ok: false, reason: 'cell' };
      const handIndex = this.hand.findIndex(function (item) { return item.id === cardId; });
      if (handIndex === -1) return { ok: false, reason: 'card' };
      const footprint = this.resolveHeroFootprint(
        this.player,
        heroDef,
        target.cellIndex,
        new Set([targetCardId])
      );
      if (!footprint) return { ok: false, reason: 'space' };
      const handCard = this.hand.splice(handIndex, 1)[0];
      this.player.boardCards = this.player.boardCards.filter(function (item) {
        return item.id !== targetCardId;
      });
      const hero = this.spawnHero(this.player, heroDef, target.cellIndex, undefined, footprint);
      this.player.merges += 1;
      this.emit('merge', {
        side: 'player',
        hero: hero,
        heroDef: heroDef,
        cellIndex: target.cellIndex,
        cellIndices: footprint,
        cards: [handCard, target]
      });
      this.touch();
      return { ok: true, merged: true, hero: hero };
    }

    findCompletedRecipe(side) {
      for (let i = 0; i < RECIPES.length; i += 1) {
        const hero = RECIPES[i];
        const cards = [];
        for (let j = 0; j < hero.glyphs.length; j += 1) {
          const card = side.boardCards.find(function (item) {
            return item.glyph === hero.glyphs[j] &&
              !cards.some(function (used) { return used.id === item.id; });
          });
          if (!card) break;
          cards.push(card);
        }
        if (cards.length === hero.glyphs.length) {
          return { hero: hero, cards: cards };
        }
      }
      return null;
    }

    spawnHero(side, heroDef, cellIndex, tier, footprint) {
      const cellIndices = footprint && footprint.length
        ? footprint.slice()
        : this.resolveHeroFootprint(side, heroDef, cellIndex);
      if (!cellIndices) return null;
      const center = this.footprintCenter(side, cellIndices);
      const hero = {
        id: (side.foe ? 'g' : 'h') + (++this.heroSeq),
        heroId: heroDef.id,
        cellIndex: cellIndex,
        cellIndices: cellIndices,
        x: center.x,
        y: center.y,
        tier: tier || 1,
        cooldown: 0.25,
        specialCooldown: heroDef.skill ? Math.min(3.2, heroDef.skill.cd * 0.45) : 0,
        attacks: 0,
        fearUntil: 0,
        foe: side.foe,
        side: side.key
      };
      side.heroes.push(hero);
      if (!side.foe) {
        this.selectedHeroId = hero.id;
        this.selectedCardId = null;
        this.inspectedHeroId = hero.id;
        this.inspectedCardId = null;
      }
      return hero;
    }

    heroStats(hero) {
      const def = HEROES[hero.heroId];
      const tier = hero.tier;
      const multiplier = Math.pow(1.66, tier - 1);
      const speedMultiplier = Math.pow(0.88, tier - 1);
      const power = hero.foe ? C.AI_POWER : 1;
      const cls = CLASSES[def.cls];
      const skill = def.skill;
      return {
        damage: Math.max(1, Math.round(def.base.damage * multiplier * power)),
        interval: Number((def.base.interval * speedMultiplier).toFixed(2)),
        range: Math.round(def.base.range + (tier - 1) * 10),
        targets: def.base.targets + (hero.heroId === 'nezha' && tier >= 3 ? 1 : 0),
        splash: Math.round(def.base.splash * (tier >= 3 ? 1.12 : 1)),
        slow: def.base.slow,
        slowTime: def.base.slowTime,
        heal: def.base.heal,
        sweep: def.base.sweep,
        lineWidth: def.base.lineWidth || 30,
        classId: cls.id,
        className: cls.name,
        classIcon: cls.icon,
        classColor: cls.color,
        classShape: cls.id,
        skill: skill,
        skillCd: skill ? Number((skill.cd * Math.pow(0.9, tier - 1)).toFixed(1)) : 0
      };
    }

    canMerge(sourceId, targetId) {
      if (sourceId === targetId) return false;
      const source = this.getHero(sourceId);
      const target = this.getHero(targetId);
      return Boolean(source && target && source.heroId === target.heroId &&
        source.tier === target.tier && target.tier < C.MAX_TIER);
    }

    mergeHero(sourceId, targetId) {
      if (!this.canMerge(sourceId, targetId)) {
        return { ok: false, reason: 'merge' };
      }
      const source = this.getHero(sourceId);
      const target = this.getHero(targetId);
      target.tier += 1;
      target.cooldown = 0.2;
      target.specialCooldown = Math.min(target.specialCooldown, 1.2);
      this.player.heroes = this.player.heroes.filter(function (hero) {
        return hero.id !== source.id;
      });
      this.selectedHeroId = target.id;
      this.draggingHeroId = null;
      this.player.upgrades += 1;
      this.emit('upgrade', {
        side: 'player',
        hero: target,
        heroDef: HEROES[target.heroId],
        tier: target.tier
      });
      this.touch();
      return { ok: true, hero: target };
    }

    moveHero(heroId, cellIndex) {
      const hero = this.getHero(heroId);
      const cell = this.getCell(cellIndex);
      if (!hero || !cell) return { ok: false, reason: 'cell' };
      if (cell.state !== 'open') return { ok: false, reason: 'sealed' };
      const occupant = this.getHeroAtCell(cellIndex);
      if (this.getCardAtCell(cellIndex) || (occupant && occupant.id !== hero.id)) {
        return { ok: false, reason: 'occupied' };
      }
      const footprint = this.resolveHeroFootprint(
        this.player,
        HEROES[hero.heroId],
        cellIndex,
        null,
        hero.id
      );
      if (!footprint) return { ok: false, reason: 'space' };
      const center = this.footprintCenter(this.player, footprint);
      hero.cellIndex = cellIndex;
      hero.cellIndices = footprint;
      hero.x = center.x;
      hero.y = center.y;
      this.emit('move', { side: 'player', hero: hero, cellIndex: cellIndex });
      this.touch();
      return { ok: true, hero: hero };
    }

    moveCard(cardId, cellIndex) {
      if (this.state !== 'playing') return { ok: false, reason: 'state' };
      const card = this.player.boardCards.find(function (item) {
        return item.id === cardId;
      });
      if (!card) return { ok: false, reason: 'card' };
      const cell = this.getCell(cellIndex);
      if (!cell) return { ok: false, reason: 'cell' };
      if (cell.state !== 'open') return { ok: false, reason: 'sealed' };
      if (card.cellIndex === cellIndex) {
        return { ok: true, card: card, swapped: null, moved: false };
      }
      if (this.getHeroAtCell(cellIndex)) {
        return { ok: false, reason: 'hero-occupied' };
      }
      const targetCard = this.getCardAtCell(cellIndex);
      const fromCell = card.cellIndex;
      if (targetCard) targetCard.cellIndex = fromCell;
      card.cellIndex = cellIndex;
      this.selectedCardId = null;
      this.inspectedCardId = null;
      this.selectedHeroId = null;
      this.inspectedHeroId = null;
      this.emit('card-move', {
        side: 'player',
        card: card,
        fromCell: fromCell,
        cellIndex: cellIndex,
        swapped: targetCard
      });
      this.touch();
      return {
        ok: true,
        card: card,
        moved: true,
        swapped: targetCard || null
      };
    }

    removeHero(heroId) {
      const hero = this.getHero(heroId);
      if (!hero) return { ok: false };
      this.player.heroes = this.player.heroes.filter(function (item) {
        return item.id !== heroId;
      });
      this.selectedHeroId = null;
      this.inspectedHeroId = null;
      this.emit('remove-hero', { side: 'player', hero: hero, refund: 0 });
      this.touch();
      return { ok: true, refund: 0 };
    }

    recallCard(cardId, handCardId) {
      const index = this.player.boardCards.findIndex(function (card) {
        return card.id === cardId;
      });
      if (index === -1) return { ok: false, reason: 'card' };

      const card = this.player.boardCards[index];
      if (handCardId) {
        const handIndex = this.hand.findIndex(function (item) {
          return item.id === handCardId;
        });
        if (handIndex === -1) return { ok: false, reason: 'card' };
        const handCard = this.hand[handIndex];
        const cellIndex = card.cellIndex;
        this.player.boardCards.splice(index, 1);
        delete card.cellIndex;
        this.hand[handIndex] = card;
        handCard.cellIndex = cellIndex;
        this.player.boardCards.push(handCard);
        this.selectedCardId = null;
        this.selectedHeroId = null;
        this.inspectedCardId = null;
        this.emit('recall', { card: card, swapped: handCard });
        this.touch();
        return { ok: true, card: card, swapped: handCard };
      }

      if (this.hand.length >= C.HAND_SIZE) return { ok: false, reason: 'hand' };
      this.player.boardCards.splice(index, 1);
      delete card.cellIndex;
      this.hand.push(card);
      this.selectedCardId = null;
      this.selectedHeroId = null;
      this.inspectedCardId = null;
      this.emit('recall', { card: card, swapped: null });
      this.touch();
      return { ok: true, card: card, swapped: null };
    }

    recallHeroToHand(heroId, handCardId) {
      if (this.state !== 'playing') return { ok: false, reason: 'state' };
      const hero = this.getHero(heroId);
      if (!hero) return { ok: false, reason: 'hero' };
      const def = HEROES[hero.heroId];
      const heroCard = {
        id: hero.id,
        kind: 'hero',
        heroId: hero.heroId,
        tier: hero.tier,
        glyph: def.seal,
        owner: def.name,
        side: 'player'
      };

      if (handCardId) {
        const handIndex = this.hand.findIndex(function (item) {
          return item.id === handCardId;
        });
        if (handIndex === -1) return { ok: false, reason: 'card' };
        const handCard = this.hand[handIndex];
        if (handCard.kind === 'hero') return { ok: false, reason: 'hero-card' };
        const cellIndex = hero.cellIndex;
        this.player.heroes = this.player.heroes.filter(function (item) {
          return item.id !== hero.id;
        });
        handCard.cellIndex = cellIndex;
        this.hand[handIndex] = heroCard;
        this.player.boardCards.push(handCard);
        this.selectedHeroId = null;
        this.selectedCardId = null;
        this.inspectedHeroId = null;
        this.inspectedCardId = null;
        this.draggingHeroId = null;
        this.emit('recall-hero', { hero: hero, card: heroCard, swapped: handCard });
        this.touch();
        return { ok: true, card: heroCard, swapped: handCard };
      }

      if (this.hand.length >= C.HAND_SIZE) return { ok: false, reason: 'hand' };
      this.player.heroes = this.player.heroes.filter(function (item) {
        return item.id !== hero.id;
      });
      this.hand.push(heroCard);
      this.selectedHeroId = null;
      this.selectedCardId = null;
      this.inspectedHeroId = null;
      this.inspectedCardId = null;
      this.draggingHeroId = null;
      this.emit('recall-hero', { hero: hero, card: heroCard, swapped: null });
      this.touch();
      return { ok: true, card: heroCard, swapped: null };
    }

    deployHeroCard(cardId, cellIndex) {
      if (this.state !== 'playing') return { ok: false, reason: 'state' };
      const cell = this.getCell(cellIndex);
      if (!cell) return { ok: false, reason: 'cell' };
      if (cell.state !== 'open') return { ok: false, reason: 'sealed' };
      if (this.getCardAtCell(cellIndex) || this.getHeroAtCell(cellIndex)) {
        return { ok: false, reason: 'occupied' };
      }
      const index = this.hand.findIndex(function (card) {
        return card.id === cardId && card.kind === 'hero';
      });
      if (index === -1) return { ok: false, reason: 'card' };
      const card = this.hand[index];
      const def = HEROES[card.heroId];
      const footprint = this.resolveHeroFootprint(this.player, def, cellIndex);
      if (!footprint) return { ok: false, reason: 'space' };
      this.hand.splice(index, 1);
      const hero = this.spawnHero(this.player, def, cellIndex, card.tier, footprint);
      this.inspectedHeroId = hero.id;
      this.inspectedCardId = null;
      this.emit('deploy-hero', { hero: hero, card: card });
      this.touch();
      return { ok: true, hero: hero };
    }

    discardHeroCard(cardId) {
      const index = this.hand.findIndex(function (card) {
        return card.id === cardId && card.kind === 'hero';
      });
      if (index === -1) return { ok: false, reason: 'card' };
      const card = this.hand.splice(index, 1)[0];
      if (this.selectedCardId === cardId) this.selectedCardId = null;
      if (this.inspectedCardId === cardId) this.inspectedCardId = null;
      this.emit('discard-hero', { card: card, refund: 0 });
      this.touch();
      return { ok: true, refund: 0 };
    }

    discardCard(cardId) {
      let card = null;
      let index = this.hand.findIndex(function (item) { return item.id === cardId; });
      if (index !== -1) {
        card = this.hand.splice(index, 1)[0];
      } else {
        index = this.player.boardCards.findIndex(function (item) {
          return item.id === cardId;
        });
        if (index !== -1) card = this.player.boardCards.splice(index, 1)[0];
      }
      if (!card) return { ok: false };
      if (this.selectedCardId === cardId) this.selectedCardId = null;
      if (this.inspectedCardId === cardId) this.inspectedCardId = null;
      this.emit('discard', { side: 'player', card: card, refund: 0 });
      this.touch();
      return { ok: true, refund: 0 };
    }

    startWave(early) {
      if (this.state !== 'playing' || this.phase !== 'prep') {
        return { ok: false, reason: 'phase' };
      }
      this.phase = 'active';
      this.prepLeft = 0;
      this.waveClock = 0;
      this.nextWaveTimer = 0;
      this.currentWave = this.waveAt(this.waveIndex);
      this.spawnQueue = this.buildSpawnQueue(this.currentWave);
      this.emit('wave-start', {
        wave: this.currentWave,
        waveNumber: this.waveIndex + 1,
        endless: this.waveIndex >= C.MAX_WAVES
      });
      this.touch();
      return { ok: true };
    }

    buildSpawnQueue(wave) {
      const queue = [];
      wave.groups.forEach(function (group) {
        for (let i = 0; i < group.count; i += 1) {
          queue.push({
            type: group.type,
            at: (group.delay || 0) + i * group.gap
          });
        }
      });
      queue.sort(function (a, b) { return a.at - b.at; });
      return queue;
    }

    waveAt(index) {
      const base = WAVES[index % WAVES.length];
      if (index < WAVES.length) return base;
      const last = WAVES[WAVES.length - 1];
      const overtime = index - WAVES.length + 1;
      const groups = base.groups.filter(function (group) {
        return group.type !== 'boss';
      });
      if ((index + 1) % C.BOSS_EVERY_WAVES === 0) {
        groups.push({ type: 'boss', count: 1, gap: 1, delay: 18 });
      }
      return {
        title: base.title,
        kicker: '妖潮 · 第 ' + (index + 1) + ' 波',
        scale: last.scale * (1 + overtime * 0.08),
        reward: 0,
        groups: groups
      };
    }

    spawnEnemy(side, type) {
      const base = ENEMIES[type];
      const wave = this.currentWave;
      const hp = Math.round(base.hp * wave.scale * (base.boss ? 1.06 : 1));
      const point = this.pointAtDistance(side.path, 0);
      const enemy = {
        id: (side.foe ? 'n' : 'e') + (++this.enemySeq),
        type: type,
        name: base.name,
        glyph: base.glyph,
        boss: Boolean(base.boss),
        foe: side.foe,
        side: side.key,
        x: point.x,
        y: point.y,
        angle: point.angle,
        progress: 0,
        hp: hp,
        maxHp: hp,
        speed: base.speed * 1.05 * 1.2 * (1 + this.waveIndex * 0.012),
        damage: base.damage,
        gold: base.gold,
        radius: base.radius,
        color: base.color,
        alive: true,
        reached: false,
        slowFactor: 1,
        slowUntil: 0,
        stunUntil: 0,
        burnDps: 0,
        burnUntil: 0,
        burnAccum: 0,
        fearClock: base.boss ? 1.1 : 0,
        fearPulse: 0,
        hitFlash: 0,
        age: 0
      };
      side.enemies.push(enemy);
      this.emit('spawn', enemy);
      return enemy;
    }

    processSpawns() {
      while (this.spawnQueue.length && this.spawnQueue[0].at <= this.waveClock) {
        const item = this.spawnQueue.shift();
        this.spawnEnemy(this.player, item.type);
        this.spawnEnemy(this.foe, item.type);
      }
    }

    damageEnemy(side, enemy, amount, kind) {
      if (!enemy || !enemy.alive) return { dealt: 0, killed: false };
      const dealt = Math.min(enemy.hp, Math.max(0, amount));
      enemy.hp = Math.max(0, enemy.hp - amount);
      enemy.hitFlash = 0.18;
      this.emit('damage', {
        side: side.key,
        x: enemy.x,
        y: enemy.y,
        amount: Math.round(dealt),
        kind: kind || 'normal',
        boss: enemy.boss
      });
      if (enemy.hp <= 0) {
        enemy.alive = false;
        side.kills += 1;
        const reward = enemy.boss
          ? Math.min(C.BOSS_GOLD_MAX, C.BOSS_FIRST_GOLD + side.bossKills * C.BOSS_GOLD_STEP)
          : enemy.gold;
        if (enemy.boss) side.bossKills += 1;
        const credited = side.foe ? Math.round(reward * C.AI_KILL_SHARE) : reward;
        side.gold += credited;
        if (!side.foe) {
          this.ultimateCharge = Math.min(
            C.ULTIMATE_MAX,
            this.ultimateCharge + (enemy.boss ? C.ULTIMATE_BOSS_CHARGE : C.ULTIMATE_NORMAL_CHARGE)
          );
        }
        this.emit('kill', {
          side: side.key,
          x: enemy.x,
          y: enemy.y,
          gold: credited,
          boss: enemy.boss,
          kind: enemy.type
        });
        this.touch();
        return { dealt: dealt, killed: true };
      }
      return { dealt: dealt, killed: false };
    }

    applySlow(enemy, factor, duration) {
      if (!enemy || !enemy.alive) return;
      enemy.slowFactor = Math.min(enemy.slowFactor || 1, factor);
      enemy.slowUntil = Math.max(enemy.slowUntil || 0, this.time + duration);
    }

    applyBurn(enemy, dps, duration) {
      if (!enemy || !enemy.alive) return;
      enemy.burnDps = Math.max(enemy.burnDps || 0, dps);
      enemy.burnUntil = Math.max(enemy.burnUntil || 0, this.time + duration);
    }

    applyFearAura(side, dt) {
      const radius = C.FEAR_RADIUS;
      for (let i = 0; i < side.enemies.length; i += 1) {
        const boss = side.enemies[i];
        if (!boss.alive || !boss.boss) continue;
        boss.fearPulse = Math.max(0, (boss.fearPulse || 0) - dt);
        boss.fearClock = (boss.fearClock || 0) - dt;
        if (boss.fearClock > 0) continue;
        boss.fearClock = C.FEAR_INTERVAL;
        boss.fearPulse = 0.55;
        const feared = [];
        for (let j = 0; j < side.heroes.length; j += 1) {
          const hero = side.heroes[j];
          const dx = hero.x - boss.x;
          const dy = hero.y - boss.y;
          if (dx * dx + dy * dy <= radius * radius) {
            hero.fearUntil = Math.max(hero.fearUntil || 0, this.time + C.FEAR_TIME);
            feared.push({ id: hero.id, x: hero.x, y: hero.y });
          }
        }
        this.emit('fear', {
          side: side.key,
          x: boss.x,
          y: boss.y,
          radius: radius,
          duration: C.FEAR_TIME,
          targets: feared
        });
      }
    }

    updateEnemies(side, dt) {
      this.applyFearAura(side, dt);
      for (let i = 0; i < side.enemies.length; i += 1) {
        const enemy = side.enemies[i];
        if (!enemy.alive) continue;
        enemy.age += dt;
        enemy.hitFlash = Math.max(0, enemy.hitFlash - dt);
        if (enemy.burnUntil > this.time && enemy.burnDps > 0) {
          enemy.burnAccum = (enemy.burnAccum || 0) + enemy.burnDps * dt;
          if (enemy.burnAccum >= 5) {
            const tick = enemy.burnAccum;
            enemy.burnAccum = 0;
            this.damageEnemy(side, enemy, tick, 'burn');
            if (!enemy.alive) continue;
          }
        } else if (enemy.burnDps) {
          enemy.burnDps = 0;
          enemy.burnAccum = 0;
        }
        if (enemy.slowUntil <= this.time) enemy.slowFactor = 1;
        const stunned = enemy.stunUntil > this.time;
        if (!stunned) {
          const slow = enemy.slowUntil > this.time ? enemy.slowFactor : 1;
          enemy.progress += enemy.speed * slow * dt;
          if (enemy.progress >= side.path.total) {
            enemy.progress = side.path.total;
            enemy.alive = false;
            enemy.reached = true;
            side.tangLife = Math.max(0, side.tangLife - enemy.damage);
            this.emit('reach', {
              side: side.key,
              x: side.shrine.x,
              y: side.shrine.y,
              damage: enemy.damage,
              boss: enemy.boss,
              life: side.tangLife
            });
            this.touch();
            if (side.tangLife <= 0) {
              this.endGame(side.foe);
              return;
            }
            continue;
          }
        }
        const point = this.pointAtDistance(side.path, enemy.progress);
        enemy.x = point.x;
        enemy.y = point.y;
        enemy.angle = point.angle;
      }
      side.enemies = side.enemies.filter(function (enemy) {
        return enemy.alive && !enemy.reached;
      });
    }

    chooseTargets(side, hero, stats) {
      const result = [];
      const inRange = side.enemies.filter(function (enemy) {
        return enemy.alive && distance(enemy, hero) <= stats.range;
      });
      inRange.sort(function (a, b) { return b.progress - a.progress; });
      for (let i = 0; i < inRange.length && i < stats.targets; i += 1) {
        result.push(inRange[i]);
      }
      return result;
    }

    normalTargets(side, hero, stats, primaryTargets) {
      const primary = primaryTargets[0];
      if (!primary) return [];

      if (stats.classId === 'staff') {
        const radius = stats.sweep || 42;
        return side.enemies.filter(function (enemy) {
          return enemy.alive && distance(enemy, primary) <= radius;
        }).sort(function (a, b) {
          return b.progress - a.progress;
        }).slice(0, 5);
      }

      if (stats.classId === 'spear') {
        const dx = primary.x - hero.x;
        const dy = primary.y - hero.y;
        const length = Math.hypot(dx, dy) || 1;
        const ux = dx / length;
        const uy = dy / length;
        const reach = stats.range + 18;
        return side.enemies.filter(function (enemy) {
          if (!enemy.alive) return false;
          const relX = enemy.x - hero.x;
          const relY = enemy.y - hero.y;
          const along = relX * ux + relY * uy;
          if (along < 0 || along > reach + enemy.radius) return false;
          const perp = Math.abs(relX * -uy + relY * ux);
          return perp <= stats.lineWidth + enemy.radius * 0.55;
        }).sort(function (a, b) {
          return b.progress - a.progress;
        }).slice(0, 7);
      }

      if (stats.classId === 'blade') {
        return side.enemies.filter(function (enemy) {
          return enemy.alive && distance(enemy, primary) <= stats.splash;
        }).sort(function (a, b) {
          return b.progress - a.progress;
        }).slice(0, 6);
      }

      return primaryTargets.slice();
    }

    castHeroSkill(side, hero, def, stats, primaryTargets, shrine) {
      const skill = def.skill;
      const hits = [];
      const source = { x: hero.x, y: hero.y };
      const primary = primaryTargets && primaryTargets[0] ? primaryTargets[0] : null;
      const collect = (enemy, amount) => {
        if (!enemy || !enemy.alive) return;
        const result = this.damageEnemy(side, enemy, amount, def.id);
        hits.push({
          x: enemy.x,
          y: enemy.y,
          id: enemy.id,
          amount: result.dealt,
          killed: result.killed
        });
      };
      const inRange = (enemy, center) => distance(enemy, center) <= skill.radius + enemy.radius * 0.4;

      if (skill.type === 'smash' && primary) {
        const center = { x: primary.x, y: primary.y };
        collect(primary, stats.damage * skill.power);
        if (primary.alive) {
          primary.stunUntil = Math.max(primary.stunUntil || 0, this.time + skill.stun);
        }
        side.enemies.slice().forEach((enemy) => {
          if (enemy !== primary && enemy.alive && inRange(enemy, center)) {
            collect(enemy, stats.damage * skill.splashPower);
          }
        });
      } else if (skill.type === 'quake' && primary) {
        const center = { x: primary.x, y: primary.y };
        side.enemies.slice().forEach((enemy) => {
          if (!enemy.alive || !inRange(enemy, center)) return;
          this.applySlow(enemy, skill.slow, skill.slowTime);
          enemy.progress = Math.max(0, enemy.progress - skill.knockback);
          collect(enemy, stats.damage * skill.power);
        });
      } else if (skill.type === 'bind' && primary) {
        const center = { x: primary.x, y: primary.y };
        side.enemies.slice().forEach((enemy) => {
          if (!enemy.alive || !inRange(enemy, center)) return;
          this.applySlow(enemy, skill.slow, skill.slowTime);
          collect(enemy, stats.damage * skill.power);
        });
      } else if (skill.type === 'charge' && primary) {
        const dx = primary.x - hero.x;
        const dy = primary.y - hero.y;
        const length = Math.hypot(dx, dy) || 1;
        const ux = dx / length;
        const uy = dy / length;
        const reach = stats.range + 40;
        side.enemies.slice().forEach((enemy) => {
          if (!enemy.alive) return;
          const relX = enemy.x - hero.x;
          const relY = enemy.y - hero.y;
          const along = relX * ux + relY * uy;
          if (along < 0 || along > reach + enemy.radius) return;
          const perp = Math.abs(relX * -uy + relY * ux);
          if (perp > skill.width + enemy.radius * 0.6) return;
          enemy.progress = Math.max(0, enemy.progress - skill.knockback);
          collect(enemy, stats.damage * skill.power);
        });
      } else if (skill.type === 'triple') {
        const pool = side.enemies.filter(function (enemy) {
          return enemy.alive && distance(enemy, hero) <= stats.range;
        }).sort(function (a, b) {
          return b.progress - a.progress;
        });
        const picked = pool.slice(0, 3);
        for (let i = 0; i < skill.hits && picked.length; i += 1) {
          const alive = picked.filter(function (enemy) { return enemy.alive; });
          if (!alive.length) break;
          const enemy = alive[i % alive.length];
          collect(enemy, stats.damage * skill.power);
        }
      } else if (skill.type === 'lotus') {
        const pool = side.enemies.filter(function (enemy) {
          return enemy.alive && distance(enemy, hero) <= stats.range;
        }).sort(function (a, b) {
          return b.progress - a.progress;
        }).slice(0, skill.targets);
        pool.forEach((enemy) => {
          collect(enemy, stats.damage * skill.power);
          if (enemy.alive) {
            this.applyBurn(enemy, stats.damage * skill.burnPower, skill.burnTime);
          }
        });
      } else if (skill.type === 'dew') {
        const center = { x: hero.x, y: hero.y };
        const heal = Math.round(skill.healBase + (hero.tier - 1) * skill.healTier);
        const before = side.tangLife;
        side.tangLife = Math.min(side.maxTangLife, side.tangLife + heal);
        const healed = side.tangLife - before;
        side.enemies.slice().forEach((enemy) => {
          if (!enemy.alive || !inRange(enemy, center)) return;
          this.applySlow(enemy, skill.slow, skill.slowTime);
          hits.push({
            x: enemy.x,
            y: enemy.y,
            id: enemy.id,
            amount: 0,
            killed: false
          });
        });
        if (healed > 0) {
          this.emit('heal', {
            side: side.key,
            x: shrine.x,
            y: shrine.y,
            amount: healed,
            source: hero,
            skill: true
          });
        }
      }

      this.emit('hero-skill', {
        side: side.key,
        heroId: def.id,
        heroName: def.name,
        skillName: skill.name,
        skillType: skill.type,
        classId: stats.classId,
        classColor: stats.classColor,
        tier: hero.tier,
        source: source,
        primary: primary ? { x: primary.x, y: primary.y } : source,
        hits: hits
      });
      this.emit('attack', { side: side.key, heroId: def.id });
      return hits;
    }

    updateHeroes(side, dt) {
      const shrine = side.shrine;
      for (let i = 0; i < side.heroes.length; i += 1) {
        const hero = side.heroes[i];
        const def = HEROES[hero.heroId];
        const defSkill = def.skill || null;
        const stats = this.heroStats(hero);
        hero.cooldown = Math.max(0, hero.cooldown - dt);
        hero.specialCooldown = Math.max(0, (hero.specialCooldown || 0) - dt);

        if (hero.fearUntil > this.time) continue;

        if (defSkill && defSkill.type === 'dew' && hero.specialCooldown <= 0 &&
          side.tangLife < side.maxTangLife) {
          this.castHeroSkill(side, hero, def, stats, null, shrine);
          hero.specialCooldown = stats.skillCd;
        }

        if (hero.cooldown > 0) continue;
        const primaryTargets = this.chooseTargets(side, hero, stats);
        if (!primaryTargets.length) {
          hero.cooldown = 0.1;
          continue;
        }

        if (defSkill && hero.specialCooldown <= 0 && defSkill.type !== 'dew') {
          this.castHeroSkill(side, hero, def, stats, primaryTargets, shrine);
          hero.specialCooldown = stats.skillCd;
          hero.cooldown = Math.max(0.35, stats.interval * 0.85);
          hero.attacks += 1;
          continue;
        }

        const affected = this.normalTargets(side, hero, stats, primaryTargets);
        const hitResults = [];
        affected.forEach((enemy) => {
          if (!enemy.alive) return;
          if (def.id === 'shaseng' || def.id === 'guanyin') {
            this.applySlow(enemy, stats.slow, stats.slowTime);
          }
          const result = this.damageEnemy(side, enemy, stats.damage, def.id);
          hitResults.push({
            x: enemy.x,
            y: enemy.y,
            id: enemy.id,
            amount: result.dealt,
            killed: result.killed
          });
        });

        hero.cooldown = stats.interval;
        hero.attacks += 1;
        this.emit('hero-attack', {
          side: side.key,
          heroId: def.id,
          tier: hero.tier,
          classId: stats.classId,
          source: { x: hero.x, y: hero.y },
          primary: primaryTargets[0] ? { x: primaryTargets[0].x, y: primaryTargets[0].y } : null,
          hits: hitResults,
          style: def.id
        });
        this.emit('attack', { side: side.key, heroId: def.id });
      }
    }

    cleanupEnemies(side) {
      side.enemies = side.enemies.filter(function (enemy) {
        return enemy.alive && !enemy.reached;
      });
    }

    aiTick(dt) {
      const side = this.foe;
      if (this.state !== 'playing' || side.tangLife <= 0) return;
      const ai = side.ai;

      ai.shovelTimer = (ai.shovelTimer || 0) + dt;
      if (ai.shovelTimer >= C.AI_SHOVEL_EVERY) {
        ai.shovelTimer = 0;
        side.shovels += 1;
      }

      ai.drawTimer += dt;
      if (ai.drawTimer >= C.AI_DRAW_EVERY) {
        ai.drawTimer = 0;
        this.aiThink();
      }
    }

    aiDig() {
      const side = this.foe;
      if (side.shovels <= 0) return null;
      const sealed = side.cells.filter(function (cell) {
        return cell.state === 'sealed';
      });
      if (!sealed.length) return null;
      const openKeys = new Set();
      side.cells.forEach(function (cell) {
        if (cell.state === 'open') openKeys.add(cell.row + ':' + cell.col);
      });
      const edge = sealed.filter(function (cell) {
        return openKeys.has((cell.row - 1) + ':' + cell.col) ||
          openKeys.has((cell.row + 1) + ':' + cell.col) ||
          openKeys.has(cell.row + ':' + (cell.col - 1)) ||
          openKeys.has(cell.row + ':' + (cell.col + 1));
      });
      const target = pick(edge.length ? edge : sealed);
      side.shovels -= 1;
      target.state = 'open';
      this.emit('dig', {
        side: 'foe',
        cell: target,
        cellIndex: target.index,
        shovels: side.shovels
      });
      return target;
    }

    aiThink() {
      const side = this.foe;
      const openCells = side.cells.filter(function (cell) { return cell.state === 'open'; });
      const freeCells = openCells.filter((cell) => {
        return !side.boardCards.some(function (card) { return card.cellIndex === cell.index; }) &&
          !side.heroes.some((hero) => this.heroOccupiesCell(hero, cell.index));
      });
      if (freeCells.length < 4 && side.shovels > 0) {
        this.aiDig();
      }
      if (!freeCells.length) {
        const oldest = side.boardCards[0];
        if (oldest) {
          side.boardCards = side.boardCards.filter(function (card) { return card !== oldest; });
        }
      }
      if (side.gold < C.AI_DRAW_COST || side.boardCards.length >= C.AI_MAX_CARDS) return;
      side.gold -= C.AI_DRAW_COST;

      let glyph = null;
      const present = new Set(side.boardCards.map(function (card) { return card.glyph; }));
      const pairs = [];
      RECIPES.forEach(function (hero) {
        if (hero.solo || hero.glyphs.length < 2) return;
        const have = hero.glyphs.filter(function (item) { return present.has(item); });
        if (have.length !== 1) return;
        const missing = hero.glyphs.filter(function (item) {
          return !present.has(item);
        });
        if (missing.length) pairs.push(missing[0]);
      });
      if (pairs.length && Math.random() < C.AI_PAIR_LUCK) {
        glyph = pick(pairs);
      } else {
        glyph = pick(this.glyphPool());
      }

      let card = this.addCard(side, glyph);
      if (!card) {
        const fallback = this.glyphPool();
        card = fallback.length ? this.addCard(side, pick(fallback)) : null;
      }
      if (!card) return;
      const cells = openCells.filter((cell) => {
        return !side.boardCards.some(function (item) { return item.cellIndex === cell.index; }) &&
          !side.heroes.some((hero) => this.heroOccupiesCell(hero, cell.index));
      });
      if (!cells.length) {
        side.hand = side.hand.filter(function (item) { return item !== card; });
        return;
      }
      const target = pick(cells);
      const index = side.hand.indexOf(card);
      side.hand.splice(index, 1);
      card.cellIndex = target.index;
      side.boardCards.push(card);
      side.draws += 1;
      this.emit('foe-place', { side: 'foe', card: card, cellIndex: target.index });

      const completed = this.findCompletedRecipe(side);
      if (completed) {
        const usedIds = new Set(completed.cards.map(function (item) { return item.id; }));
        const footprint = this.resolveHeroFootprint(side, completed.hero, target.index, usedIds);
        if (footprint) {
          side.boardCards = side.boardCards.filter(function (item) {
            return !usedIds.has(item.id);
          });
          const hero = this.spawnHero(side, completed.hero, target.index, undefined, footprint);
          side.merges += 1;
          this.emit('merge', {
            side: 'foe',
            hero: hero,
            heroDef: completed.hero,
            cellIndex: target.index,
            cellIndices: footprint,
            cards: completed.cards
          });
          this.aiUpgrade(hero.heroId, hero.tier);
        }
      }
      this.touch();
    }

    aiUpgrade(heroId, tier) {
      if (tier >= C.MAX_TIER) return;
      const side = this.foe;
      const same = side.heroes.filter(function (hero) {
        return hero.heroId === heroId && hero.tier === tier;
      });
      if (same.length < 2) return;
      same[1].tier += 1;
      same[1].cooldown = 0.2;
      side.heroes = side.heroes.filter(function (hero) { return hero !== same[0]; });
      side.upgrades += 1;
      this.aiUpgrade(heroId, tier + 1);
    }

    aiPlaceAll() {
      const side = this.foe;
      const available = side.cells.filter(function (cell) { return cell.state === 'open'; });
      while (side.hand.length) {
        const card = side.hand.shift();
        const free = available.filter((cell) => {
          return !side.boardCards.some(function (item) { return item.cellIndex === cell.index; }) &&
            !side.heroes.some((hero) => this.heroOccupiesCell(hero, cell.index));
        });
        if (!free.length) break;
        const target = pick(free);
        card.cellIndex = target.index;
        side.boardCards.push(card);
        const completed = this.findCompletedRecipe(side);
        if (completed) {
          const usedIds = new Set(completed.cards.map(function (item) { return item.id; }));
          const footprint = this.resolveHeroFootprint(side, completed.hero, target.index, usedIds);
          if (footprint) {
            side.boardCards = side.boardCards.filter(function (item) {
              return !usedIds.has(item.id);
            });
            const hero = this.spawnHero(side, completed.hero, target.index, undefined, footprint);
            side.merges += 1;
            this.aiUpgrade(hero.heroId, 1);
          }
        }
      }
    }

    completeWave(auto) {
      if (this.phase !== 'active' || this.state !== 'playing') return;
      const wave = this.waveAt(this.waveIndex);
      const waveNumber = this.waveIndex + 1;
      this.emit('wave-clear', {
        wave: wave,
        waveNumber: waveNumber,
        reward: 0
      });
      this.waveIndex += 1;
      this.currentWave = this.waveAt(this.waveIndex);
      this.nextWaveTimer = 0;
      if (auto) {
        this.phase = 'prep';
        this.prepTotal = 0;
        this.prepLeft = 0;
        this.startWave(true);
        return;
      }
      this.phase = 'prep';
      this.prepTotal = C.PREP_TIME;
      this.prepLeft = C.PREP_TIME;
      this.emit('prepare', {
        wave: this.currentWave,
        waveNumber: this.waveIndex + 1,
        seconds: this.prepLeft,
        first: false,
        endless: this.waveIndex >= C.MAX_WAVES
      });
      this.touch();
    }

    useUltimate() {
      if (this.state !== 'playing' || this.phase !== 'active') {
        return { ok: false, reason: 'phase' };
      }
      if (this.ultimateCharge < C.ULTIMATE_MAX) {
        return { ok: false, reason: 'charge' };
      }
      if (this.aliveEnemyCount() === 0) {
        return { ok: false, reason: 'empty' };
      }
      this.ultimateCharge = 0;
      const targets = this.player.enemies.filter(function (enemy) { return enemy.alive; });
      targets.forEach((enemy) => {
        enemy.stunUntil = Math.max(enemy.stunUntil, this.time + C.ULTIMATE_STUN);
        this.applySlow(enemy, 0.45, C.ULTIMATE_STUN + 1);
        const percent = enemy.boss ? 0.2 : 0.38;
        const flat = enemy.boss ? 42 : 32;
        this.damageEnemy(this.player, enemy, enemy.maxHp * percent + flat, 'ultimate');
      });
      this.emit('ultimate', {
        side: 'player',
        targets: targets.map(function (enemy) {
          return { x: enemy.x, y: enemy.y };
        })
      });
      this.touch();
      return { ok: true, hit: targets.length };
    }

    endGame(win) {
      if (this.state !== 'playing') return;
      this.state = 'over';
      this.phase = win ? 'won' : 'lost';
      this.draggingHeroId = null;
      this.selectedCardId = null;
      this.selectedHeroId = null;
      this.inspectedCardId = null;
      this.inspectedHeroId = null;
      this.result = {
        win: Boolean(win),
        loser: win ? 'foe' : 'player',
        wave: this.waveIndex + 1,
        kills: this.player.kills,
        merges: this.player.merges,
        upgrades: this.player.upgrades,
        gold: this.player.gold,
        life: this.player.tangLife,
        foeLife: this.foe.tangLife
      };
      this.emit('game-over', this.result);
      this.touch();
    }

    tick(dt) {
      if (this.state !== 'playing' || this.paused) return;
      const step = Math.min(dt, 0.05) * this.speed;
      this.time += step;

      if (this.phase === 'prep') {
        this.prepLeft = Math.max(0, this.prepLeft - step);
        this.updateHeroes(this.player, step);
        this.updateHeroes(this.foe, step);
        this.aiTick(step);
        if (this.prepLeft <= 0) this.startWave(false);
        return;
      }

      if (this.phase !== 'active') {
        this.updateHeroes(this.player, step);
        this.updateHeroes(this.foe, step);
        return;
      }

      this.waveClock += step;
      this.processSpawns();
      this.updateHeroes(this.player, step);
      this.updateHeroes(this.foe, step);
      this.aiTick(step);
      this.updateEnemies(this.player, step);
      if (this.state !== 'playing') return;
      this.updateEnemies(this.foe, step);
      if (this.state !== 'playing') return;
      this.cleanupEnemies(this.player);
      this.cleanupEnemies(this.foe);
      if (this.state === 'playing' && this.phase === 'active') {
        if (this.spawnQueue.length === 0) {
          this.nextWaveTimer += step;
        }
        if (this.nextWaveTimer >= C.NEXT_WAVE_DELAY) {
          this.completeWave(true);
        }
      }
    }
  }

  window.TW = window.TW || {};
  window.TW.Game = Game;
})();
