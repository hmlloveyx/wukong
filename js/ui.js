(function () {
  'use strict';

  const C = TW.C;
  const CLASSES = TW.CLASSES;
  const HEROES = TW.HEROES;
  const RECIPES = TW.RECIPES;

  const $ = function (id) {
    return document.getElementById(id);
  };

  const canvas = $('gameCanvas');
  const handEl = $('hand');
  const recipeStrip = $('recipeStrip');
  const toastEl = $('toast');
  const coachEl = $('coach');
  const coachText = $('coachText');
  const inspector = $('inspector');
  const inspectorKicker = $('inspectorKicker');
  const inspectorTitle = $('inspectorTitle');
  const inspectorBody = $('inspectorBody');
  const inspectorStats = $('inspectorStats');
  const inspectorAction = $('inspectorAction');
  const dragGhost = $('dragGhost');
  const announcer = $('announcer');

  const menuScreen = $('menuScreen');
  const pauseScreen = $('pauseScreen');
  const howScreen = $('howScreen');
  const codexScreen = $('codexScreen');
  const resultScreen = $('resultScreen');

  const game = new TW.Game();
  const renderer = new TW.Renderer(canvas, game);
  renderer.start();

  const layers = [pauseScreen, howScreen, codexScreen, resultScreen];
  const tips = [
    '上下两阵同时迎敌：妖到本方终点就伤本方唐僧，谁家唐僧先归零谁输。',
    '红色是妖怪行进的路线，蓝色方格可以布阵；紫色方格尚未开辟，要用铲子挖开。',
    '招募一次给五张字牌，另有机会额外得一把铲子；一把铲子只够开辟一格。',
    '两字成缘：悟 + 空 召孙悟空，八 + 戒 召猪八戒，沙 + 僧 召沙悟净。',
    '两字护法会占据两个相邻阵位，留足空位才能成缘或重新上阵。',
    '字可放进空阵位，也可直接拖到棋盘上已有的配字处成缘；敌方的字也会自行配对。',
    '同名同阶的护法拖到一起可以升阶；单字牌算 1 阶，只能把 1 阶同名灵符升到 2 阶。',
    '紧箍咒充满后，可定住我方半场妖怪并造成大量伤害。',
    '上阵的字牌可直接拖回手牌；手牌满时，拖到某张手牌上即可互换。',
    '成形的护法也能拖回手牌，化作一张带阶数的护法牌；再拖回空阵位即可复原。',
    '护法牌右上角标着阶级，高阶护法伤害更高；同名同阶护法相叠可继续升阶。',
    '四大兵种：射手远程狙击、棍棒近身横扫、长枪直线贯穿、大刀裂地群伤。',
    '两字护法有自动施放的专属技，脚下彩环是技能冷却；单字灵符只凭普攻。',
    '人、猴、猪、马是单字灵符：抽到拖入阵位即刻召出射手、棍棒、大刀、长枪。',
    '金币只从击杀妖怪而来：小妖 1 钱；妖王首级 3 钱，此后每只 +2 钱，封顶 20 钱；通关本身不发赏金。',
    '每五关现身一只妖王；妖王会定期震慑紫圈内的护法与单字灵符，被震慑时无法攻击。'
  ];

  const RANKS = ['沙弥', '行者', '罗汉', '菩萨', '佛陀', '齐天'];
  const SUB_RANKS = ['一', '二', '三', '四', '五'];
  const RANK_STEP_MAX = RANKS.length * SUB_RANKS.length - 1;

  let handSignature = '';
  let recipeSignature = '';
  let toastTimer = null;
  let coachTimer = null;
  let coachResizeTimer = null;
  let bannerTimer = null;
  let prepareTimer = null;
  let resultTimer = null;
  let announceTimer = null;
  let tipIndex = 0;
  let coachDismissed = false;
  let codexPausedGame = false;
  let inspectorTarget = null;
  let cardDrag = null;
  let heroDrag = null;
  let digMode = false;
  let lastRankChange = null;

  function readBestWave() {
    try {
      return Math.max(0, Number(localStorage.getItem('tw_best_wave')) || 0);
    } catch (error) {
      return 0;
    }
  }

  function writeBestWave(value) {
    try {
      localStorage.setItem('tw_best_wave', String(value));
    } catch (error) {
      /* Storage can be unavailable in private contexts. */
    }
  }

  function updateBestWave() {
    $('bestWave').textContent = '第 ' + readBestWave() + ' 波';
  }

  function rankLabel(step) {
    const safe = Math.max(0, Math.min(RANK_STEP_MAX, Math.floor(Number(step) || 0)));
    return RANKS[Math.floor(safe / SUB_RANKS.length)] + '·' + SUB_RANKS[safe % SUB_RANKS.length];
  }

  function readRankStep() {
    try {
      const raw = Math.floor(Number(localStorage.getItem('tw_rank_step')));
      if (!Number.isFinite(raw)) return 0;
      return Math.max(0, Math.min(RANK_STEP_MAX, raw));
    } catch (error) {
      return 0;
    }
  }

  function writeRankStep(value) {
    try {
      localStorage.setItem('tw_rank_step', String(value));
    } catch (error) {
      /* Storage can be unavailable in private contexts. */
    }
  }

  function rankInfo(step) {
    const safe = Math.max(0, Math.min(RANK_STEP_MAX, Math.floor(Number(step) || 0)));
    const subIndex = safe % SUB_RANKS.length;
    return {
      step: safe,
      subIndex: subIndex,
      pips: subIndex + 1,
      label: rankLabel(safe),
      maxed: safe >= RANK_STEP_MAX,
      nextLabel: safe >= RANK_STEP_MAX ? rankLabel(safe) : rankLabel(safe + 1)
    };
  }

  function updateRankDisplay() {
    const info = rankInfo(readRankStep());
    const value = $('rankValue');
    const pips = $('rankPips');
    const next = $('rankNext');
    if (value) value.textContent = info.label;
    if (pips) {
      pips.innerHTML = SUB_RANKS.map(function (unused, index) {
        return '<i' + (index < info.pips ? ' class="on"' : '') + '></i>';
      }).join('');
    }
    if (next) {
      next.textContent = info.maxed ? '已臻齐天绝顶' : '再胜 1 局 · ' + info.nextLabel;
    }
  }

  function announce(text) {
    if (announceTimer) clearTimeout(announceTimer);
    announcer.textContent = '';
    announceTimer = setTimeout(function () {
      announcer.textContent = text;
    }, 40);
  }

  function showToast(text, duration) {
    if (!text) return;
    if (toastTimer) clearTimeout(toastTimer);
    toastEl.textContent = text;
    toastEl.classList.add('show');
    toastTimer = setTimeout(function () {
      toastEl.classList.remove('show');
    }, duration || 1700);
  }

  const COACH_ACCENTS = ['红色', '蓝格', '紫格', '铲子', '招募', '妖王', '金币', '护法', '上阵'];

  function coachMarkup(text) {
    let html = String(text).replace(/[&<>]/g, function (ch) {
      return ch === '&' ? '&amp;' : ch === '<' ? '&lt;' : '&gt;';
    });
    COACH_ACCENTS.forEach(function (word) {
      html = html.split(word).join('<em>' + word + '</em>');
    });
    return html;
  }

  function showCoach(text, duration) {
    coachText.innerHTML = coachMarkup(text);
    coachEl.classList.remove('hidden');
    syncCanvasSize();
    if (coachTimer) clearTimeout(coachTimer);
    if (duration) {
      coachTimer = setTimeout(hideCoach, duration);
    }
  }

  function hideCoach() {
    coachEl.classList.add('hidden');
    syncCanvasSize();
    if (coachTimer) {
      clearTimeout(coachTimer);
      coachTimer = null;
    }
  }

  function syncCanvasSize() {
    renderer.resize();
    requestAnimationFrame(function () {
      renderer.resize();
    });
    if (coachResizeTimer) clearTimeout(coachResizeTimer);
    coachResizeTimer = setTimeout(function () {
      renderer.resize();
      coachResizeTimer = null;
    }, 80);
  }

  function showBanner(kicker, title, duration) {
    $('waveBannerKicker').textContent = kicker;
    $('waveBannerTitle').textContent = title;
    const banner = $('waveBanner');
    banner.classList.add('show');
    if (bannerTimer) clearTimeout(bannerTimer);
    bannerTimer = setTimeout(function () {
      banner.classList.remove('show');
    }, duration || 1700);
  }

  function openLayer(layer) {
    layers.forEach(function (item) {
      item.classList.toggle('open', item === layer);
      item.setAttribute('aria-hidden', item === layer ? 'false' : 'true');
    });
  }

  function closeLayer(layer) {
    layer.classList.remove('open');
    layer.setAttribute('aria-hidden', 'true');
  }

  function closeAllLayers() {
    layers.forEach(function (layer) {
      layer.classList.remove('open');
      layer.setAttribute('aria-hidden', 'true');
    });
  }

  function showMenu() {
    closeAllLayers();
    hideInspector();
    hideCoach();
    if (prepareTimer) {
      clearTimeout(prepareTimer);
      prepareTimer = null;
    }
    menuScreen.classList.add('show');
    updateBestWave();
    syncAll();
  }

  function startGame(showTutorial) {
    TW.Audio.init();
    closeAllLayers();
    if (prepareTimer) {
      clearTimeout(prepareTimer);
      prepareTimer = null;
    }
    if (resultTimer) {
      clearTimeout(resultTimer);
      resultTimer = null;
    }
    menuScreen.classList.remove('show');
    game.start();
    hideInspector();
    hideCoach();
    coachDismissed = !showTutorial;
    if (showTutorial) {
      showCoach('双阵对垒：红为妖道，蓝格布阵，紫格须铲子；招募有概率得铲，两字成缘召护法并占两个相邻格，人猴猪马成灵更易招到。');
    }
    syncAll();
  }

  function updateHud() {
    $('goldValue').textContent = String(game.gold);
    $('summonCostValue').textContent = String(game.recruitCost());
    $('lifeValue').textContent = String(game.life);
    $('enemyValue').textContent = String(game.foeLife);
    $('shovelValue').textContent = String(game.player.shovels);
    $('shovelBtnValue').textContent = String(game.player.shovels);
    $('troopValue').textContent =
      game.aliveEnemyCount() + ':' + game.aliveFoeEnemyCount();
  }

  function updateWaveUi() {
    const waveNumber = game.waveIndex + 1;
    const endless = waveNumber > C.MAX_WAVES;
    $('waveLabel').textContent = endless
      ? '第 ' + waveNumber + ' 波 · 妖潮'
      : '第 ' + waveNumber + ' / ' + C.MAX_WAVES + ' 波';
    let state = '整备中';
    if (game.state === 'over') {
      state = game.result && game.result.win ? '胜利' : '失败';
    } else if (game.paused) {
      state = '暂停';
    } else if (game.phase === 'prep') {
      state = '整备 ' + Math.ceil(Math.max(0, game.prepLeft)) + 's';
    } else if (game.phase === 'active') {
      if (game.spawnQueue.length === 0) {
        const left = Math.max(0, Math.ceil(C.NEXT_WAVE_DELAY - game.nextWaveTimer));
        state = '下一波 ' + left + 's';
      } else {
        state = endless ? '妖潮无尽' : '迎敌中';
      }
    }
    $('waveState').textContent = state;
  }

  function updateCta() {
    const cta = $('waveCta');
    const visible = game.state === 'playing' && game.phase === 'prep' && !game.paused;
    cta.classList.toggle('hidden', !visible);
    if (visible) {
      $('waveCtaTime').textContent = String(Math.ceil(Math.max(0, game.prepLeft)));
    }
  }

  function updateUltimate() {
    const charge = Math.max(0, Math.min(C.ULTIMATE_MAX, game.ultimateCharge));
    const ready = game.state === 'playing' &&
      game.phase === 'active' &&
      !game.paused &&
      charge >= C.ULTIMATE_MAX &&
      game.aliveEnemyCount() > 0;
    const button = $('ultimateBtn');
    button.style.setProperty('--charge', String(charge));
    button.disabled = !ready;
    button.classList.toggle('ready', ready);
    $('ultimateText').textContent = charge >= C.ULTIMATE_MAX
      ? (ready ? '可施咒' : '咒成')
      : '度化 ' + Math.round(charge);
  }

  function updateSpeedButton() {
    const button = $('speedBtn');
    button.textContent = '×' + game.speed;
    button.classList.toggle('active', game.speed === 2);
  }

  function syncHand(force) {
    const signature = game.hand.map(function (card) {
      return card.id + ':' + card.kind + ':' + (card.tier || 0) + ':' + card.glyph;
    }).join('|') + '#' + (game.selectedCardId || '');
    if (!force && signature === handSignature) return;
    handSignature = signature;

    handEl.innerHTML = '';
    for (let i = 0; i < C.HAND_SIZE; i += 1) {
      const slot = document.createElement('div');
      slot.className = 'hand-slot';
      const card = game.hand[i];
      if (!card) {
        slot.classList.add('empty');
      } else {
        const def = HEROES[card.heroId];
        const isHeroCard = card.kind === 'hero';
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'hand-card' + (isHeroCard ? ' hero-card tier-' + card.tier : '') +
          (game.selectedCardId === card.id ? ' selected' : '');
        button.dataset.cardId = card.id;
        button.setAttribute('aria-label', isHeroCard
          ? def.name + '，' + card.tier + ' 阶护法'
          : card.glyph + '，' + def.name + '配方');
        button.addEventListener('pointerdown', onHandPointerDown);
        const heroLabel = isHeroCard && def.glyphs && def.glyphs.length >= 2
          ? def.short
          : (isHeroCard ? def.seal : card.glyph);
        const glyph = document.createElement('span');
        glyph.className = 'glyph-main' + (heroLabel.length > 1 ? ' two-chars' : '');
        glyph.textContent = heroLabel;
        const owner = document.createElement('span');
        owner.className = 'glyph-owner';
        owner.textContent = isHeroCard
          ? CLASSES[def.cls].icon + ' ' + def.short + ' · 护法'
          : CLASSES[def.cls].icon + ' ' + def.short;
        button.appendChild(glyph);
        button.appendChild(owner);
        if (isHeroCard) {
          const badge = document.createElement('span');
          badge.className = 'tier-badge';
          badge.textContent = card.tier + ' 阶';
          button.appendChild(badge);
        }
        slot.appendChild(button);
      }
      handEl.appendChild(slot);
    }
  }

  function highlightSelectedCard() {
    handEl.querySelectorAll('.hand-card').forEach(function (element) {
      element.classList.toggle('selected', element.dataset.cardId === game.selectedCardId);
    });
  }

  function syncRecipes() {
    const signature = RECIPES.map(function (hero) {
      return hero.id + ':' + game.getRecipeProgress(hero.id).count;
    }).join('|');
    if (signature === recipeSignature) return;
    recipeSignature = signature;

    recipeStrip.innerHTML = '';
    RECIPES.forEach(function (hero) {
      if (hero.glyphs.length < 2) return;
      const progress = game.getRecipeProgress(hero.id);
      const chip = document.createElement('span');
      chip.className = 'recipe-chip';
      chip.title = hero.glyphs.join(' + ') + ' → ' + hero.name;
      const name = document.createElement('b');
      name.textContent = hero.short;
      const count = document.createElement('span');
      count.className = progress.count === 2 ? 'owned' : 'recipe-progress';
      count.textContent = progress.count + '/' + hero.glyphs.length;
      chip.appendChild(name);
      chip.appendChild(count);
      recipeStrip.appendChild(chip);
    });
  }

  function fillInspectorCard(card) {
    const def = HEROES[card.heroId];
    const cls = CLASSES[def.cls];
    const inHand = game.hand.indexOf(card) !== -1;
    if (card.kind === 'hero') {
      const stats = game.heroStats({ heroId: card.heroId, tier: card.tier, foe: false });
      inspectorKicker.textContent = cls.name + ' · 护法牌 · ' + card.tier + ' 阶';
      inspectorTitle.textContent = def.name;
      inspectorBody.textContent = '已收回手中，保留 ' + card.tier +
        ' 阶；拖回空阵位即可重新上阵迎敌。' + cls.tag + '。';
      inspectorStats.innerHTML =
        '<span>伤害<b>' + stats.damage + '</b></span>' +
        '<span>范围<b>' + stats.range + '</b></span>' +
        '<span>专属技<b>' + (def.skill ? def.skill.name : '无') + '</b></span>';
      inspectorAction.textContent = '化去此牌';
      inspectorAction.dataset.action = 'discard-hero';
      return;
    }
    const progress = game.getRecipeProgress(card.heroId);
    inspectorKicker.textContent = cls.name + ' · 字牌 · ' + def.name;
    inspectorTitle.textContent = card.glyph;
    inspectorBody.textContent = def.solo
      ? '单字灵符「' + def.name + '」，落阵即召为' + cls.name + '护法，' + cls.tag + '。'
      : '属于「' + def.name + '」配方：' +
        def.glyphs.join(' · ') + '。成缘后为' + cls.name + '护法，' + cls.tag + '。';
    inspectorStats.innerHTML =
      '<span>' + (def.solo ? '灵符<b>单字</b>' : '已集<b>' + progress.count + '/' + def.glyphs.length + '</b>') + '</span>' +
      '<span>所在<b>' + (inHand ? '手中' : '棋盘') + '</b></span>' +
      '<span>兵种<b>' + cls.name + '</b></span>';
    inspectorAction.textContent = inHand ? '化去此牌' : '收回手中';
    inspectorAction.dataset.action = inHand ? 'discard' : 'recall';
  }

  function fillInspectorHero(hero) {
    const def = HEROES[hero.heroId];
    const stats = game.heroStats(hero);
    const cls = CLASSES[def.cls];
    const remain = typeof hero.specialCooldown === 'number'
      ? (hero.specialCooldown > 0 ? '剩 ' + hero.specialCooldown.toFixed(1) + 's' : '就绪')
      : '';
    const skillBlock = def.skill
      ? '<div class="inspector-skill" style="--class-color:' + cls.color + '">' +
        '<span class="skill-tag">' + cls.icon + ' 专属技</span>' +
        '<b>' + def.skill.name + '</b>' +
        '<em>冷却 ' + stats.skillCd + 's' + (remain ? ' · ' + remain : '') + '</em>' +
        '<p>' + def.skill.desc + '</p>' +
        '</div>'
      : '<div class="inspector-skill" style="--class-color:' + cls.color + '">' +
        '<span class="skill-tag">' + cls.icon + ' 兵种</span>' +
        '<b>无专属技</b>' +
        '<em>单字灵符</em>' +
        '<p>只凭兵种普攻迎敌，' + cls.passive + '。</p>' +
        '</div>';
    inspectorKicker.textContent = cls.name + ' · ' + hero.tier + ' 阶';
    inspectorTitle.textContent = def.name;
    inspectorBody.textContent = cls.passive + '。' + cls.desc;
    inspectorStats.innerHTML =
      '<span>伤害<b>' + stats.damage + '</b></span>' +
      '<span>范围<b>' + stats.range + '</b></span>' +
      '<span>攻速<b>' + stats.interval + 's</b></span>' +
      skillBlock;
    inspectorAction.textContent = '请离此阵';
    inspectorAction.dataset.action = 'remove-hero';
  }

  function showInspectorCard(card) {
    inspectorTarget = { type: 'card', id: card.id };
    game.inspectedCardId = card.id;
    game.inspectedHeroId = null;
    fillInspectorCard(card);
    inspector.classList.remove('hidden');
  }

  function showInspectorHero(hero) {
    inspectorTarget = { type: 'hero', id: hero.id };
    game.inspectedHeroId = hero.id;
    game.inspectedCardId = null;
    fillInspectorHero(hero);
    inspector.classList.remove('hidden');
  }

  function hideInspector() {
    inspector.classList.add('hidden');
    inspectorTarget = null;
    game.inspectedCardId = null;
    game.inspectedHeroId = null;
  }

  function syncInspector() {
    if (!inspectorTarget) return;
    if (inspectorTarget.type === 'card') {
      const card = game.getCard(inspectorTarget.id);
      if (!card) {
        hideInspector();
        return;
      }
      fillInspectorCard(card);
    } else {
      const hero = game.getHero(inspectorTarget.id);
      if (!hero) {
        hideInspector();
        return;
      }
      fillInspectorHero(hero);
    }
  }

  function syncAll() {
    updateHud();
    updateWaveUi();
    updateCta();
    updateUltimate();
    updateSpeedButton();
    syncShovelButton();
    syncHand();
    syncRecipes();
    syncInspector();
  }

  function eventToBoard(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (clientX < rect.left || clientX > rect.right ||
      clientY < rect.top || clientY > rect.bottom) {
      return null;
    }
    return {
      x: (clientX - rect.left) / rect.width * C.WIDTH,
      y: (clientY - rect.top) / rect.height * C.HEIGHT
    };
  }

  function cellAtPointer(clientX, clientY) {
    const point = eventToBoard(clientX, clientY);
    if (!point) return { point: null, cell: -1 };
    return {
      point: point,
      cell: game.getCellAt(point.x, point.y, C.CELL * 0.56)
    };
  }

  function handDropAt(clientX, clientY) {
    const rect = handEl.getBoundingClientRect();
    const inside = clientX >= rect.left && clientX <= rect.right &&
      clientY >= rect.top && clientY <= rect.bottom;
    if (!inside) return { inside: false, slot: null, card: null };
    const hit = document.elementFromPoint(clientX, clientY);
    const slot = hit && hit.closest ? hit.closest('.hand-slot') : null;
    if (!slot || !handEl.contains(slot)) return { inside: true, slot: null, card: null };
    const index = Array.prototype.indexOf.call(handEl.children, slot);
    return { inside: true, slot: slot, card: game.hand[index] || null };
  }

  function setHandDropTarget(target) {
    const active = Boolean(target && target.inside);
    handEl.classList.toggle('drop-target', active);
    handEl.querySelectorAll('.hand-slot.drop-hover').forEach(function (slot) {
      slot.classList.remove('drop-hover');
    });
    if (active && target.slot) target.slot.classList.add('drop-hover');
  }

  function showGhost(text, clientX, clientY, color) {
    dragGhost.textContent = text;
  dragGhost.classList.toggle('wide', text.length > 1);
    dragGhost.style.left = clientX + 'px';
    dragGhost.style.top = clientY + 'px';
    dragGhost.style.borderColor = color || 'rgba(37, 46, 36, .82)';
    dragGhost.style.color = color ? '#1d211b' : '';
    dragGhost.classList.remove('hidden');
  }

  function moveGhost(clientX, clientY) {
    dragGhost.style.left = clientX + 'px';
    dragGhost.style.top = clientY + 'px';
  }

  function hideGhost() {
    dragGhost.classList.add('hidden');
  dragGhost.classList.remove('wide');
    dragGhost.classList.remove('pair-ready');
    dragGhost.style.borderColor = '';
    dragGhost.style.color = '';
  }

  function placeReason(reason) {
    if (reason === 'occupied') return '此格已有字牌，但两字不能成缘';
    if (reason === 'solo-mismatch') return '此字与阵上灵符不同，不能升阶';
    if (reason === 'solo-tier') return '需相同等级的牌才能升阶，高阶灵符请用同阶灵符合成';
    if (reason === 'max-tier') return '此灵符已至五阶，无需再升';
    if (reason === 'sealed') return '这格还没开辟，先用铲子挖开';
    if (reason === 'space') return '双字护法需要两个相邻空阵位';
    if (reason === 'shovel') return '没有铲子了，继续招募有机会得铲';
    if (reason === 'opened') return '此格已经开辟';
    if (reason === 'hand') return '手牌已满，可拖到某张手牌上替换，或先上阵一张';
    if (reason === 'hero-card') return '护法牌请拖到空阵位上阵';
    if (reason === 'hero-occupied') return '此格已有护法，不能放字牌';
    if (reason === 'gold') return '钱不够，先降妖攒钱';
    if (reason === 'card') return '这枚字牌已不在手中';
    if (reason === 'state') return '尚未开始取经';
    return '此处无法落子';
  }

  function onHandPointerDown(event) {
    if (game.state !== 'playing' || game.paused) return;
    if (event.button !== undefined && event.button > 0) return;
    const cardId = event.currentTarget.dataset.cardId;
    const card = game.getCard(cardId);
    if (!card) return;
    event.preventDefault();
    const wasSelected = game.selectedCardId === card.id;
    game.selectedCardId = card.id;
    game.selectedHeroId = null;
    hideInspector();
    highlightSelectedCard();
    TW.Audio.play('select');
    cardDrag = {
      id: card.id,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
      wasSelected: wasSelected,
      source: 'hand',
      element: event.currentTarget
    };
  }

  function finishCardDrag(event) {
    const drag = cardDrag;
    cardDrag = null;
    if (!drag) return;
    if (drag.element) drag.element.classList.remove('dragging');
    hideGhost();
    setHandDropTarget(null);
    game.hoverCell = -1;

    if (drag.source === 'board') {
      if (!drag.moved) {
        const card = game.getCard(drag.id);
        if (card) showInspectorCard(card);
        return;
      }
      const target = handDropAt(event.clientX, event.clientY);
      if (!target.inside) {
        const found = cellAtPointer(event.clientX, event.clientY);
        if (!found.point || found.cell < 0) {
          showToast('拖到棋盘空格或另一张字牌上换位，拖到手牌上可回收');
          return;
        }
        const result = game.moveCard(drag.id, found.cell);
        if (!result.ok) {
          showToast(placeReason(result.reason));
          return;
        }
        hideInspector();
        if (result.swapped) {
          TW.Audio.play('select');
        }
        return;
      }
      const result = game.recallCard(drag.id, target.card ? target.card.id : null);
      if (!result.ok) {
        showToast(result.reason === 'hand'
          ? '手牌已满，可拖到某张手牌上替换'
          : '此字无法收回');
        return;
      }
      hideInspector();
      return;
    }

    if (!drag.moved) {
      if (!drag.wasSelected) return;
      const card = game.getCard(drag.id);
      if (card) showInspectorCard(card);
      return;
    }

    const found = cellAtPointer(event.clientX, event.clientY);
    if (!found.point) return;
    if (found.cell < 0) {
      showToast('把字牌拖到棋盘阵位上');
      return;
    }
    const draggedCard = game.getCard(drag.id);
    if (draggedCard && draggedCard.kind === 'hero') {
      const deployed = game.deployHeroCard(drag.id, found.cell);
      if (!deployed.ok) {
        showToast(deployed.reason === 'occupied'
          ? '此阵位已有护法'
          : deployed.reason === 'space' ? '双字护法需要两个相邻空阵位' : '此处无法布阵');
      } else {
        hideInspector();
        showToast(HEROES[deployed.hero.heroId].name + ' 重返阵中');
      }
      return;
    }
    const result = game.placeCard(drag.id, found.cell);
    if (!result.ok) showToast(placeReason(result.reason));
    else if (result.upgraded) {
      showToast(HEROES[result.hero.heroId].name + ' 升至 ' + result.hero.tier + ' 阶');
    }
  }

  function shovelReady() {
    return game.state === 'playing' && !game.paused && game.player.shovels > 0;
  }

  function syncShovelButton() {
    const button = $('shovelBtn');
    if (!button) return;
    if (!shovelReady()) digMode = false;
    button.classList.toggle('active', digMode);
    button.disabled = !shovelReady();
  }

  function setDigMode(next) {
    digMode = Boolean(next) && shovelReady();
    if (digMode) {
      game.selectedCardId = null;
      game.selectedHeroId = null;
      highlightSelectedCard();
      hideInspector();
      showToast('开地模式：点紫色方格，一把铲子开一格');
    }
    syncShovelButton();
  }

  function onCanvasPointerDown(event) {
    if (game.state !== 'playing' || game.paused) return;
    if (event.button !== undefined && event.button > 0) return;
    const found = cellAtPointer(event.clientX, event.clientY);
    if (!found.point) return;

    if (digMode) {
      event.preventDefault();
      if (found.cell < 0) {
        setDigMode(false);
        return;
      }
      const target = game.getCell(found.cell);
      if (!target) {
        setDigMode(false);
        return;
      }
      if (target.state !== 'sealed') {
        setDigMode(false);
        showToast('此格已开辟，可直接布阵');
        return;
      }
      const dug = game.digCell(found.cell);
      if (!dug.ok) {
        showToast(placeReason(dug.reason));
        if (dug.reason === 'shovel') setDigMode(false);
      }
      syncShovelButton();
      syncAll();
      return;
    }

    if (found.cell < 0) {
      game.hoverCell = -1;
      hideInspector();
      return;
    }

    event.preventDefault();
    game.hoverCell = found.cell;
    const hero = game.getHeroAtCell(found.cell);
    if (hero) {
      game.selectedHeroId = hero.id;
      game.selectedCardId = null;
      hideInspector();
      highlightSelectedCard();
      TW.Audio.play('select');
      heroDrag = {
        id: hero.id,
        cellIndex: found.cell,
        startX: event.clientX,
        startY: event.clientY,
        moved: false
      };
      return;
    }

    const card = game.getCardAtCell(found.cell);
    if (card) {
      game.selectedHeroId = null;
      game.selectedCardId = null;
      highlightSelectedCard();
      hideInspector();
      TW.Audio.play('select');
      cardDrag = {
        id: card.id,
        startX: event.clientX,
        startY: event.clientY,
        moved: false,
        wasSelected: false,
        source: 'board',
        element: null
      };
      return;
    }

    if (game.selectedCardId) {
      const selected = game.getCard(game.selectedCardId);
      if (selected && selected.kind === 'hero') {
        const deployed = game.deployHeroCard(selected.id, found.cell);
        if (!deployed.ok) {
          showToast(deployed.reason === 'space' ? '双字护法需要两个相邻空阵位' : '此阵位无法布阵');
        }
        hideInspector();
        syncAll();
        return;
      }
      const result = game.placeCard(game.selectedCardId, found.cell);
      if (!result.ok) showToast(placeReason(result.reason));
      else if (result.upgraded) {
        showToast(HEROES[result.hero.heroId].name + ' 升至 ' + result.hero.tier + ' 阶');
      }
      hideInspector();
      syncAll();
      return;
    }

    if (game.selectedHeroId) {
      const result = game.moveHero(game.selectedHeroId, found.cell);
      if (!result.ok) {
        showToast(result.reason === 'space' ? '双字护法需要两个相邻空阵位' : '此阵位无法布阵');
      }
      hideInspector();
      syncAll();
      return;
    }

    hideInspector();
  }

  function onCanvasPointerMove(event) {
    if (game.state !== 'playing' || game.paused) return;
    if (cardDrag || heroDrag) return;
    const found = cellAtPointer(event.clientX, event.clientY);
    game.hoverCell = found.point ? found.cell : -1;
  }

  function finishHeroDrag(event) {
    const drag = heroDrag;
    heroDrag = null;
    game.draggingHeroId = null;
    hideGhost();
    setHandDropTarget(null);
    game.hoverCell = -1;
    const hero = game.getHero(drag ? drag.id : null);
    if (!drag || !hero) return;

    if (!drag.moved) {
      showInspectorHero(hero);
      return;
    }

    const handTarget = handDropAt(event.clientX, event.clientY);
    if (handTarget.inside) {
      const recalled = game.recallHeroToHand(hero.id, handTarget.card ? handTarget.card.id : null);
      if (!recalled.ok) {
        if (recalled.reason === 'hand') showToast('手牌已满，可拖到某张字牌上互换');
        else if (recalled.reason === 'hero-card') showToast('护法牌之间不能互换');
        else showToast('此护法暂时无法收回');
        return;
      }
      hideInspector();
      showToast(HEROES[hero.heroId].name + ' 已收回手中 · ' + hero.tier + ' 阶');
      return;
    }

    const found = cellAtPointer(event.clientX, event.clientY);
    if (!found.point || found.cell < 0 ||
      game.heroCells(hero).indexOf(found.cell) !== -1) return;
    const targetHero = game.getHeroAtCell(found.cell);
    const targetCard = game.getCardAtCell(found.cell);

    if (targetHero) {
      const result = game.mergeHero(hero.id, targetHero.id);
      if (!result.ok) showToast('仅同名同阶护法可以升阶');
      else {
        hideInspector();
        showToast(HEROES[targetHero.heroId].name + ' 升至 ' + result.hero.tier + ' 阶');
      }
      return;
    }
    if (targetCard) {
      showToast('此阵位有字牌，无法布阵');
      return;
    }
    const result = game.moveHero(hero.id, found.cell);
    if (!result.ok) {
      showToast(result.reason === 'space' ? '双字护法需要两个相邻空阵位' : '此阵位无法布阵');
    }
  }

  function onGlobalPointerMove(event) {
    if (cardDrag) {
      const distance = Math.hypot(
        event.clientX - cardDrag.startX,
        event.clientY - cardDrag.startY
      );
      if (!cardDrag.moved && distance > 6) {
        const card = game.getCard(cardDrag.id);
        cardDrag.moved = true;
        if (cardDrag.element) cardDrag.element.classList.add('dragging');
        if (card) {
          const def = HEROES[card.heroId];
          if (card.kind === 'hero') {
            const label = def.glyphs && def.glyphs.length >= 2 ? def.short : def.seal;
            showGhost(label, event.clientX, event.clientY, def.color);
          } else {
            showGhost(card.glyph, event.clientX, event.clientY);
          }
        }
      }
      if (cardDrag.moved) {
        moveGhost(event.clientX, event.clientY);
        if (cardDrag.source === 'board') {
          const target = handDropAt(event.clientX, event.clientY);
          setHandDropTarget(target);
          if (target.inside) {
            game.hoverCell = -1;
          } else {
            const found = cellAtPointer(event.clientX, event.clientY);
            game.hoverCell = found.point ? found.cell : -1;
          }
        } else {
          setHandDropTarget(null);
          const found = cellAtPointer(event.clientX, event.clientY);
          game.hoverCell = found.point ? found.cell : -1;
          const dragged = game.getCard(cardDrag.id);
          const targetCard = found.cell >= 0 ? game.getCardAtCell(found.cell) : null;
          const targetHero = found.cell >= 0 ? game.getHeroAtCell(found.cell) : null;
          const soloTarget = Boolean(dragged && targetHero && targetHero.tier === 1 &&
            game.soloUpgradeDef(dragged.id, targetHero.id));
          dragGhost.classList.toggle('pair-ready', Boolean(dragged && targetCard &&
            game.pairRecipe(dragged.id, targetCard.id)) || soloTarget);
        }
      }
    }

    if (heroDrag) {
      const distance = Math.hypot(
        event.clientX - heroDrag.startX,
        event.clientY - heroDrag.startY
      );
      if (!heroDrag.moved && distance > 6) {
        const hero = game.getHero(heroDrag.id);
        heroDrag.moved = true;
        game.draggingHeroId = heroDrag.id;
        if (hero) {
          const def = HEROES[hero.heroId];
          const label = def.glyphs && def.glyphs.length >= 2 ? def.short : def.seal;
          showGhost(label, event.clientX, event.clientY, def.color);
        }
      }
      if (heroDrag.moved) {
        moveGhost(event.clientX, event.clientY);
        const target = handDropAt(event.clientX, event.clientY);
        setHandDropTarget(target);
        if (target.inside) {
          game.hoverCell = -1;
        } else {
          const found = cellAtPointer(event.clientX, event.clientY);
          game.hoverCell = found.point ? found.cell : -1;
        }
      }
    }
  }

  function onGlobalPointerUp(event) {
    if (!cardDrag && !heroDrag) return;
    finishCardDrag(event);
    finishHeroDrag(event);
    syncAll();
  }

  function onGlobalPointerCancel() {
    if (cardDrag && cardDrag.element) cardDrag.element.classList.remove('dragging');
    cardDrag = null;
    heroDrag = null;
    game.draggingHeroId = null;
    game.hoverCell = -1;
    hideGhost();
    setHandDropTarget(null);
    syncAll();
  }

  function renderHow() {
    $('howRecipes').innerHTML = RECIPES.map(function (hero) {
      const cls = CLASSES[hero.cls];
      return '<div class="mini-recipe">' +
        '<span class="mini-chars">' +
        hero.glyphs.map(function (glyph) { return '<i>' + glyph + '</i>'; }).join('') +
        '</span>' +
        '<em>' + (hero.solo ? '灵' : '合') + '</em><b>' + hero.name + '</b>' +
        '<i class="mini-class" style="--class-color:' + cls.color + '">' + cls.icon + '</i>' +
        '</div>';
    }).join('');
  }

  function codexStat(label, value, percent) {
    return '<span class="codex-stat"><em>' + label + '</em>' +
      '<i><b style="width:' + Math.max(8, Math.min(100, percent)) + '%"></b></i>' +
      '<strong>' + value + '</strong></span>';
  }

  function renderCodex() {
    $('codexList').innerHTML = RECIPES.map(function (hero) {
      const cls = CLASSES[hero.cls];
      const speedScore = Math.round((1.9 - hero.base.interval) / 1.35 * 100);
      return '<div class="codex-entry" style="--hero-color:' + hero.color +
        ';--class-color:' + cls.color + '">' +
        '<div class="codex-hero">' + hero.seal + '</div>' +
        '<div class="codex-copy">' +
        '<div class="codex-head">' +
        '<strong>' + hero.name + ' · ' + hero.title + '</strong>' +
        '<span class="class-chip" style="--class-color:' + cls.color + '">' +
        cls.icon + ' ' + cls.name + '</span>' +
        '</div>' +
        '<p>' + hero.desc + '</p>' +
        '<div class="codex-class-note">' + cls.tag + ' · ' + cls.passive + '</div>' +
        '<div class="codex-stats">' +
        codexStat('伤害', hero.base.damage, Math.round(hero.base.damage / 40 * 100)) +
        codexStat('范围', hero.base.range, Math.round(hero.base.range / 210 * 100)) +
        codexStat('攻速', hero.base.interval + 's', speedScore) +
        '</div>' +
        (hero.skill
          ? '<div class="codex-skill">' +
            '<span>专属技</span><b>' + hero.skill.name + '</b>' +
            '<em>冷却 ' + hero.skill.cd + 's</em>' +
            '<p>' + hero.skill.desc + '</p>' +
            '</div>'
          : '<div class="codex-skill codex-skill-none">' +
            '<span>单字灵符</span><b>无专属技</b>' +
            '<em>只凭普攻</em>' +
            '<p>' + cls.passive + '，落阵即可迎敌。</p>' +
            '</div>') +
        '<span class="codex-chars">' + hero.glyphs.join(' · ') +
        (hero.solo ? ' · 单字灵符，落阵即召' : '') + '</span>' +
        '</div></div>';
    }).join('');
  }

  function showResult(result) {
    $('resultSeal').textContent = result.win ? '胜利' : '失败';
    $('resultSeal').classList.toggle('lose', !result.win);
    $('resultKicker').textContent = '第 ' + result.wave + ' 波';
    $('resultTitle').textContent = result.win ? '胜利' : '失败';
    $('resultBody').textContent = result.win
      ? '敌方唐僧先阵亡，我方唐僧尚存 ' + result.life + ' 点。'
      : '我方唐僧先阵亡，敌方唐僧尚存 ' + result.foeLife + ' 点。';
    const fallbackInfo = rankInfo(readRankStep());
    const change = lastRankChange || { before: fallbackInfo, after: fallbackInfo, promoted: false };
    $('resultRankFrom').textContent = change.before.label;
    $('resultRankTo').textContent = change.after.label;
    $('resultRankNote').textContent = change.promoted
      ? '段位晋升'
      : (result.win ? '已臻绝顶' : '段位不变');
    $('resultRank').classList.toggle('held', !change.promoted);
    $('resultRank').classList.toggle('maxed', Boolean(result.win && change.after.maxed));
    $('resultWave').textContent = '第 ' + result.wave + ' 波';
    $('resultKills').textContent = String(result.kills);
    $('resultMerges').textContent = String(result.merges);
    openLayer(resultScreen);
  }

  function togglePause(force) {
    if (game.state !== 'playing') return;
    const paused = typeof force === 'boolean' ? force : !game.paused;
    game.setPaused(paused);
    if (paused) openLayer(pauseScreen);
    else closeLayer(pauseScreen);
    syncAll();
  }

  $('summonBtn').addEventListener('click', function () {
    if (game.state !== 'playing' || game.paused) return;
    const result = game.recruitCards();
    if (result.ok) return;
    const button = $('summonBtn');
    button.classList.remove('denied');
    void button.offsetWidth;
    button.classList.add('denied');
    TW.Audio.play('denied');
    showToast(placeReason(result.reason));
  });

  $('shovelBtn').addEventListener('click', function () {
    if (game.state !== 'playing' || game.paused) return;
    if (!game.player.shovels) {
      TW.Audio.play('denied');
      showToast('没有铲子了，继续招募有机会得铲');
      return;
    }
    setDigMode(!digMode);
  });

  $('ultimateBtn').addEventListener('click', function () {
    const result = game.useUltimate();
    if (result.ok) return;
    if (result.reason === 'empty') showToast('场上暂无妖怪');
    else if (result.reason === 'phase') showToast('等妖怪入场后再施咒');
    else showToast('紧箍咒尚未圆满');
  });

  $('waveCta').addEventListener('click', function () {
    if (game.state !== 'playing' || game.phase !== 'prep') return;
    const result = game.startWave(true);
    if (result.ok) syncAll();
  });

  $('speedBtn').addEventListener('click', function () {
    if (game.state !== 'playing') return;
    game.setSpeed(game.speed === 2 ? 1 : 2);
    updateSpeedButton();
    showToast('速度 ×' + game.speed);
  });

  $('soundBtn').addEventListener('click', function () {
    const muted = TW.Audio.toggle();
    $('soundBtn').classList.toggle('muted', muted);
    showToast(muted ? '音效已静音' : '音效已开启');
  });

  $('pauseBtn').addEventListener('click', function () {
    if (game.state === 'playing' && !game.paused) togglePause(true);
  });

  $('resumeBtn').addEventListener('click', function () {
    togglePause(false);
  });

  $('restartBtn').addEventListener('click', function () {
    closeAllLayers();
    startGame(false);
    showToast('重开此难');
  });

  $('pauseHomeBtn').addEventListener('click', function () {
    closeAllLayers();
    game.toMenu();
    showMenu();
  });

  $('startBtn').addEventListener('click', function () {
    startGame(true);
  });

  $('againBtn').addEventListener('click', function () {
    closeAllLayers();
    startGame(false);
  });

  $('homeBtn').addEventListener('click', function () {
    closeAllLayers();
    game.toMenu();
    showMenu();
  });

  $('howBtn').addEventListener('click', function () {
    openLayer(howScreen);
  });

  $('howClose').addEventListener('click', function () {
    closeLayer(howScreen);
  });

  $('hintBtn').addEventListener('click', function () {
    showCoach(tips[tipIndex % tips.length], 9000);
    tipIndex += 1;
  });

  $('coachClose').addEventListener('click', function () {
    coachDismissed = true;
    hideCoach();
  });

  $('codexBtn').addEventListener('click', function () {
    if (game.state === 'playing' && !game.paused) {
      game.setPaused(true);
      codexPausedGame = true;
    }
    openLayer(codexScreen);
    syncAll();
  });

  $('codexClose').addEventListener('click', function () {
    closeLayer(codexScreen);
    if (codexPausedGame) {
      codexPausedGame = false;
      game.setPaused(false);
    }
    syncAll();
  });

  $('inspectorClose').addEventListener('click', function () {
    game.selectedCardId = null;
    game.selectedHeroId = null;
    hideInspector();
    highlightSelectedCard();
  });

  $('inspectorAction').addEventListener('click', function () {
    if (!inspectorTarget) return;
    if (inspectorTarget.type === 'card') {
      const card = game.getCard(inspectorTarget.id);
      if (!card) {
        hideInspector();
        return;
      }
      if (card.kind === 'hero' && game.hand.indexOf(card) !== -1) {
        game.discardHeroCard(card.id);
        hideInspector();
        syncAll();
        return;
      }
      if (game.hand.indexOf(card) !== -1) {
        game.discardCard(card.id);
        hideInspector();
      } else {
        const result = game.recallCard(card.id);
        if (!result.ok) {
          showToast('手牌已满，暂不能收回');
          return;
        }
        hideInspector();
      }
    } else {
      game.removeHero(inspectorTarget.id);
      hideInspector();
    }
    syncAll();
  });

  canvas.addEventListener('pointerdown', onCanvasPointerDown);
  canvas.addEventListener('pointermove', onCanvasPointerMove);
  canvas.addEventListener('pointerleave', function () {
    if (!cardDrag && !heroDrag) game.hoverCell = -1;
  });
  canvas.addEventListener('contextmenu', function (event) {
    event.preventDefault();
  });
  window.addEventListener('pointermove', onGlobalPointerMove);
  window.addEventListener('pointerup', onGlobalPointerUp);
  window.addEventListener('pointercancel', onGlobalPointerCancel);

  game.on('change', syncAll);

  game.on('start', function () {
    menuScreen.classList.remove('show');
    closeAllLayers();
    syncAll();
  });

  game.on('menu', function () {
    showMenu();
  });

  game.on('draw', function (payload) {
    TW.Audio.play('draw');
    const count = payload && payload.cards ? payload.cards.length : C.RECRUIT_SIZE;
    const cost = payload && payload.cost ? payload.cost : game.recruitCost();
    const shovels = payload && Number.isFinite(payload.shovels) ? payload.shovels : 0;
    showToast('招募 ' + count + ' 字 · 花费 ' + cost + ' 钱' +
      (shovels ? ' · 得铲 ×' + shovels : ' · 未得铲'));
    announce('招募 ' + count + ' 字');
    hideInspector();
    if (!coachDismissed) {
      coachDismissed = true;
      hideCoach();
    }
  });

  game.on('place', function () {
    TW.Audio.play('place');
  });

  game.on('dig', function (payload) {
    TW.Audio.play('place');
    if (payload.side === 'foe') {
      announce('敌方开辟了一格');
      return;
    }
    showToast('开地成功 · 余 ' + payload.shovels + ' 把铲子');
    announce('开辟一格');
  });

  game.on('deploy-hero', function (payload) {
    TW.Audio.play('place');
    announce(HEROES[payload.hero.heroId].name + ' 重新上阵');
  });

  game.on('recall-hero', function (payload) {
    TW.Audio.play('select');
    announce('护法收回手中');
  });

  game.on('discard-hero', function () {
    TW.Audio.play('place');
    announce('护法牌已化去');
  });

  game.on('merge', function (payload) {
    TW.Audio.play('merge');
    const chant = payload.heroDef.glyphs.length < 2 ? '单字成灵 · ' : '两字成缘 · ';
    showToast((payload.side === 'foe' ? '敌方成缘 · ' : chant) +
      payload.heroDef.name + ' 现身');
    announce((payload.side === 'foe' ? '敌方合成 ' : '合成护法 ') + payload.heroDef.name);
    hideInspector();
  });

  game.on('upgrade', function (payload) {
    TW.Audio.play('upgrade');
    announce(payload.heroDef.name + ' 升至 ' + payload.tier + ' 阶');
  });

  game.on('hero-attack', function () {
    TW.Audio.play('attack');
  });

  game.on('damage', function (payload) {
    if (payload.amount > 0) TW.Audio.play('hit');
  });

  game.on('kill', function (payload) {
    TW.Audio.play('kill');
    if (payload.boss && payload.side === 'player') {
      showToast('妖王伏诛 · +' + payload.gold + ' 钱');
      announce('妖王伏诛');
    }
  });

  game.on('spawn', function (enemy) {
    if (enemy.boss) {
      showToast('妖王现身 · 震慑四方');
      announce('妖王现身，会震慑周围护法');
    }
  });

  game.on('reach', function (payload) {
    if (payload.side === 'foe') {
      TW.Audio.play('hit');
      announce('敌方唐僧受伤，剩余 ' + payload.life + ' 点');
      if (payload.boss) showToast('妖王破阵 · 敌方唐僧受伤 ' + payload.damage);
      return;
    }
    TW.Audio.play('hurt');
    announce('我方唐僧受伤，剩余 ' + payload.life + ' 点');
    if (payload.boss) showToast('妖王冲阵 · 我方唐僧受伤 ' + payload.damage);
  });

  game.on('heal', function () {
    TW.Audio.play('heal');
  });

  game.on('ultimate', function (payload) {
    TW.Audio.play('ultimate');
    showToast('紧箍咒 · 度化 ' + payload.targets.length + ' 妖');
    announce('紧箍咒发动');
  });

  game.on('prepare', function (payload) {
    if (prepareTimer) clearTimeout(prepareTimer);
    const reveal = function () {
      prepareTimer = null;
      showBanner(payload.wave.kicker, payload.wave.title);
      announce('第 ' + payload.waveNumber + ' 波，' + payload.wave.title);
    };
    if (payload.first) reveal();
    else prepareTimer = setTimeout(reveal, 900);
    syncAll();
  });

  game.on('wave-start', function (payload) {
    if (prepareTimer) {
      clearTimeout(prepareTimer);
      prepareTimer = null;
    }
    TW.Audio.play('wave');
    showBanner(payload.wave.kicker, payload.wave.title);
    announce('妖怪来袭，第 ' + payload.waveNumber + ' 波');
    syncAll();
  });

  game.on('wave-clear', function (payload) {
    showToast('第 ' + payload.waveNumber + ' 波已过 · 未得赏金');
    announce('第 ' + payload.waveNumber + ' 波已过');
  });

  game.on('recall', function () {
    showToast('字牌已收回手中');
  });

  game.on('discard', function () {
    showToast('化去一字');
  });

  game.on('remove-hero', function () {
    showToast('护法已请离此阵');
  });

  game.on('game-over', function (result) {
    TW.Audio.play(result.win ? 'win' : 'lose');
    const best = Math.max(readBestWave(), result.wave);
    writeBestWave(best);
    updateBestWave();
    const beforeRank = rankInfo(readRankStep());
    if (result.win && !beforeRank.maxed) {
      writeRankStep(beforeRank.step + 1);
    }
    const afterRank = rankInfo(readRankStep());
    lastRankChange = {
      before: beforeRank,
      after: afterRank,
      promoted: afterRank.step > beforeRank.step
    };
    updateRankDisplay();
    announce(result.win
      ? (lastRankChange.promoted
        ? '胜利，段位晋升至 ' + afterRank.label
        : '胜利，已臻齐天绝顶')
      : '失败，止步第 ' + result.wave + ' 波，段位不变');
    hideInspector();
    hideCoach();
    if (resultTimer) clearTimeout(resultTimer);
    resultTimer = setTimeout(function () {
      resultTimer = null;
      if (game.state === 'over') showResult(result);
    }, 900);
  });

  document.addEventListener('keydown', function (event) {
    if (event.key !== 'Escape') return;
    if (resultScreen.classList.contains('open')) return;
    if (howScreen.classList.contains('open')) {
      closeLayer(howScreen);
      return;
    }
    if (codexScreen.classList.contains('open')) {
      $('codexClose').click();
      return;
    }
    if (pauseScreen.classList.contains('open')) {
      togglePause(false);
      return;
    }
    if (game.state === 'playing' && !game.paused) togglePause(true);
  });

  setInterval(function () {
    if (game.state !== 'playing') return;
    updateHud();
    updateCta();
    updateUltimate();
    updateWaveUi();
    if (inspectorTarget) syncInspector();
  }, 120);

  renderHow();
  renderCodex();
  updateBestWave();
  updateRankDisplay();
  $('soundBtn').classList.toggle('muted', TW.Audio.muted);
  syncAll();

  window.game = game;
  window.renderer = renderer;
})();
