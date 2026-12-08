/* =========================================================
   墨箋歸途：三朝女書卷 — 3–5人同機核心邏輯與互動引擎
   ========================================================= */

(function () {
  'use strict';

  const DATA = window.NUSHU_DATA;
  const STORAGE_KEY = 'nushu_scroll_unlocked_endings_v1';

  /* ==================== SOUND ENGINE (Web Audio API) ==================== */
  const Sound = {
    ctx: null,
    muted: false,
    ensure() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    },
    pluck(freq = 392, duration = 0.45, gainPeak = 0.08, delay = 0) {
      const ctx = this.ensure();
      if (!ctx) return;
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.05);
    },
    click() {
      this.pluck(329.63, 0.22, 0.05);
    },
    acquire(resonance) {
      if (resonance === 'break') {
        this.pluck(392.0, 0.35, 0.07, 0);
        this.pluck(587.33, 0.45, 0.07, 0.09);
      } else if (resonance === 'empathy') {
        this.pluck(329.63, 0.4, 0.07, 0);
        this.pluck(440.0, 0.5, 0.07, 0.1);
        this.pluck(523.25, 0.6, 0.06, 0.2);
      } else {
        this.pluck(293.66, 0.45, 0.07, 0);
        this.pluck(369.99, 0.55, 0.06, 0.12);
      }
    },
    synergy() {
      [293.66, 369.99, 440.0, 587.33].forEach((f, idx) => {
        this.pluck(f, 0.5, 0.06, idx * 0.065);
      });
    },
    ending(type) {
      const chords = {
        break: [293.66, 440.0, 587.33, 739.99],
        empathy: [261.63, 329.63, 392.0, 523.25, 659.25],
        ink: [246.94, 293.66, 369.99, 493.88]
      };
      (chords[type] || chords.empathy).forEach((f, idx) => {
        this.pluck(f, 0.9, 0.065, idx * 0.11);
      });
    }
  };

  /* ==================== GAME STATE ==================== */
  const state = {
    playerCount: 3,
    players: [],
    chapterIndex: 0, // 0..3 for Chapters 1..4, 4 for Chapter 5
    turnIndex: 0,    // 0..playerCount-1
    borrowedSynergy: null,
    ritualOfferings: [], // array of { playerIndex, item } or null
    ritualActivePlayer: 0,
    unlockedEndings: loadUnlockedEndings()
  };

  function loadUnlockedEndings() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function saveUnlockedEnding(endingId) {
    if (!state.unlockedEndings.includes(endingId)) {
      state.unlockedEndings.push(endingId);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state.unlockedEndings));
      } catch (_) {}
    }
    refreshEndingBadges();
  }

  /* ==================== DOM REFERENCES ==================== */
  const $ = (id) => document.getElementById(id);

  const screens = {
    title: $('screen-title'),
    setup: $('screen-setup'),
    prologue: $('screen-prologue'),
    turn: $('screen-turn'),
    summary: $('screen-summary'),
    ritual: $('screen-ritual'),
    ending: $('screen-ending')
  };

  function showScreen(name) {
    Object.entries(screens).forEach(([key, el]) => {
      el.classList.toggle('active', key === name);
    });
    const showTop = name !== 'title';
    $('top-bar').classList.toggle('hidden', !showTop);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ==================== AMBIENT INK CANVAS ==================== */
  function initInkCanvas() {
    const canvas = $('ink-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 0;
    let height = 0;
    const particles = [];

    function resize() {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    }

    resize();
    window.addEventListener('resize', resize);

    for (let i = 0; i < 24; i++) {
      particles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        len: 10 + Math.random() * 18,
        vx: (Math.random() - 0.5) * 0.22,
        vy: 0.14 + Math.random() * 0.28,
        angle: -0.55 + (Math.random() - 0.5) * 0.28,
        alpha: 0.04 + Math.random() * 0.07,
        isRed: i % 6 === 0
      });
    }

    function draw() {
      ctx.clearRect(0, 0, width, height);
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        if (p.y > height + 30) {
          p.y = -20;
          p.x = Math.random() * width;
        }
        if (p.x < -30) p.x = width + 20;
        if (p.x > width + 30) p.x = -20;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.beginPath();
        ctx.moveTo(0, -p.len / 2);
        ctx.quadraticCurveTo(3, 0, 0, p.len / 2);
        ctx.strokeStyle = p.isRed
          ? `rgba(181, 56, 47, ${p.alpha})`
          : `rgba(43, 76, 94, ${p.alpha})`;
        ctx.lineWidth = 1.4;
        ctx.lineCap = 'round';
        ctx.stroke();
        ctx.restore();
      }
      requestAnimationFrame(draw);
    }

    requestAnimationFrame(draw);
  }

  /* ==================== TOP BAR & BADGES ==================== */
  function refreshEndingBadges() {
    const map = {
      break: $('badge-end-1'),
      empathy: $('badge-end-2'),
      ink: $('badge-end-3')
    };
    Object.entries(map).forEach(([key, el]) => {
      if (!el) return;
      const unlocked = state.unlockedEndings.includes(key);
      el.classList.toggle('unlocked', unlocked);
      el.classList.toggle('locked', !unlocked);
    });
  }

  function updateTopBar(chapterNum, label) {
    $('top-chapter-label').textContent = label;
    const totalItems = state.players.reduce((sum, p) => sum + p.items.length, 0);
    $('bag-count').textContent = String(totalItems);

    document.querySelectorAll('#chapter-steps .step-dot').forEach((dot) => {
      const ch = Number(dot.dataset.ch);
      dot.classList.remove('done', 'current');
      if (chapterNum > 0) {
        if (ch < chapterNum) dot.classList.add('done');
        else if (ch === chapterNum) dot.classList.add('current');
      }
    });
  }

  /* ==================== SETUP SCREEN (3–5 PLAYERS) ==================== */
  function renderSetupCards() {
    const grid = $('player-setup-grid');
    grid.innerHTML = '';

    for (let i = 0; i < state.playerCount; i++) {
      const existing = state.players[i];
      const defaultRole = DATA.roles[i % DATA.roles.length];
      const roleId = existing ? existing.roleId : defaultRole.id;
      const roleObj = DATA.roles.find((r) => r.id === roleId) || defaultRole;
      const nameVal = existing ? existing.name : roleObj.defaultName;

      const box = document.createElement('div');
      box.className = 'setup-player-box';
      box.dataset.index = String(i);

      const optionsHtml = DATA.roles
        .map(
          (r) =>
            `<option value="${r.id}" ${r.id === roleObj.id ? 'selected' : ''}>${r.name}</option>`
        )
        .join('');

      box.innerHTML = `
        <div class="setup-player-head">
          <span class="player-seal" style="background:${roleObj.color}">${roleObj.seal}</span>
          <div>
            <div class="setup-player-label">第 ${i + 1} 位旅人</div>
            <strong>${roleObj.name}</strong>
          </div>
        </div>
        <div class="setup-field">
          <label for="player-name-${i}">旅人稱呼</label>
          <input id="player-name-${i}" type="text" maxlength="10" value="${escapeHtml(nameVal)}" placeholder="${roleObj.defaultName}" />
        </div>
        <div class="setup-field">
          <label for="player-role-${i}">隨行身份</label>
          <select id="player-role-${i}">${optionsHtml}</select>
        </div>
        <p class="role-flavor">${roleObj.flavor}</p>
      `;

      const selectEl = box.querySelector(`#player-role-${i}`);
      const inputEl = box.querySelector(`#player-name-${i}`);
      selectEl.addEventListener('change', () => {
        const picked = DATA.roles.find((r) => r.id === selectEl.value) || DATA.roles[0];
        const sealEl = box.querySelector('.player-seal');
        sealEl.style.background = picked.color;
        sealEl.textContent = picked.seal;
        box.querySelector('.setup-player-head strong').textContent = picked.name;
        box.querySelector('.role-flavor').textContent = picked.flavor;
        // If current input is still one of the default names, update it nicely
        const isDefaultName = DATA.roles.some((r) => r.defaultName === inputEl.value.trim());
        if (!inputEl.value.trim() || isDefaultName) {
          inputEl.value = picked.defaultName;
        }
        Sound.click();
      });

      grid.appendChild(box);
    }
  }

  function collectSetupPlayers() {
    const players = [];
    for (let i = 0; i < state.playerCount; i++) {
      const nameInput = $(`player-name-${i}`);
      const roleSelect = $(`player-role-${i}`);
      const roleObj = DATA.roles.find((r) => r.id === roleSelect.value) || DATA.roles[i];
      const cleanName = (nameInput.value || '').trim() || roleObj.defaultName;
      players.push({
        index: i,
        name: cleanName,
        roleId: roleObj.id,
        roleName: roleObj.name,
        seal: roleObj.seal,
        color: roleObj.color,
        items: []
      });
    }
    return players;
  }

  function startNewRun(keepPlayers = false) {
    if (!keepPlayers) {
      state.players = collectSetupPlayers();
    } else {
      state.players = state.players.map((p) => ({ ...p, items: [] }));
    }
    state.chapterIndex = 0;
    state.turnIndex = 0;
    state.borrowedSynergy = null;
    state.ritualOfferings = new Array(state.players.length).fill(null);
    state.ritualActivePlayer = 0;

    openChapterPrologue(0);
  }

  /* ==================== CHAPTER PROLOGUE ==================== */
  function openChapterPrologue(chIdx) {
    state.chapterIndex = chIdx;
    state.turnIndex = 0;
    state.borrowedSynergy = null;

    const ch = DATA.chapters[chIdx];
    updateTopBar(ch.number, `${ch.numLabel}・${ch.title}`);

    $('prologue-num').textContent = ch.numLabel;
    $('prologue-location').textContent = ch.location;
    $('prologue-title').textContent = ch.title;
    $('prologue-poem').textContent = ch.poem;

    $('prologue-story').innerHTML = ch.prologue
      .map((p) => `<p>${escapeHtml(p)}</p>`)
      .join('');

    const orderStrip = $('prologue-party-order');
    orderStrip.innerHTML = state.players
      .map(
        (p, idx) => `
          <span class="order-chip">
            <span class="order-dot" style="background:${p.color}"></span>
            <span>${idx + 1}. ${escapeHtml(p.name)}（${p.roleName}）</span>
          </span>
        `
      )
      .join('');

    $('btn-enter-chapter').textContent =
      ch.number === 5 ? '步上末頁・開啟封卷儀式' : `由【${state.players[0].name}】展開本回抉擇`;

    showScreen('prologue');
  }

  /* ==================== HOT-SEAT TURN SCREEN ==================== */
  function getVignetteForTurn(chIdx, turnIdx) {
    const ch = DATA.chapters[chIdx];
    // Rotate vignette index gently across chapters so each seat experiences varied slots
    const vIdx = (turnIdx + chIdx) % ch.vignettes.length;
    return ch.vignettes[vIdx];
  }

  function findSynergySource(activePlayerIndex, synergyTag) {
    if (!synergyTag) return null;
    // Prefer borrowing from another teammate to encourage same-computer discussion!
    for (let i = 0; i < state.players.length; i++) {
      if (i === activePlayerIndex) continue;
      const match = state.players[i].items.find((it) => it.tag === synergyTag);
      if (match) {
        return { owner: state.players[i], item: match, isSelf: false };
      }
    }
    // Fallback: active player's own matching item
    const selfPlayer = state.players[activePlayerIndex];
    const selfMatch = selfPlayer.items.find((it) => it.tag === synergyTag);
    if (selfMatch) {
      return { owner: selfPlayer, item: selfMatch, isSelf: true };
    }
    return null;
  }

  function renderTurn() {
    const ch = DATA.chapters[state.chapterIndex];
    const player = state.players[state.turnIndex];
    const vignette = getVignetteForTurn(state.chapterIndex, state.turnIndex);
    state.borrowedSynergy = null;

    updateTopBar(ch.number, `${ch.numLabel}・${ch.title}`);

    // Banner
    const banner = $('turn-banner');
    banner.style.borderLeftColor = player.color;
    const sealEl = $('turn-seal');
    sealEl.style.background = player.color;
    sealEl.textContent = player.seal;
    $('turn-name').textContent = player.name;
    $('turn-role').textContent = player.roleName;
    $('turn-counter').textContent = `第 ${state.turnIndex + 1} / ${state.players.length} 位抉擇`;

    // Mini satchel
    const miniSatchel = $('turn-satchel-mini');
    if (player.items.length === 0) {
      miniSatchel.innerHTML = '<span class="mini-item-pill">行囊尚空</span>';
    } else {
      miniSatchel.innerHTML = player.items
        .map(
          (it) =>
            `<span class="mini-item-pill ${it.upgraded ? 'upgraded' : ''}">${it.upgraded ? '✦ ' : ''}${escapeHtml(it.name)}</span>`
        )
        .join('');
    }

    // Scene card
    $('scene-vignette-tag').textContent = `${ch.numLabel}・遇境`;
    $('scene-nushu-motif').textContent = `女書意象：${vignette.motif}`;
    $('scene-title').textContent = vignette.title;
    $('scene-body').textContent = vignette.body;

    // Synergy Bar
    const synergyBar = $('synergy-bar');
    const synergyNote = $('synergy-active-note');
    synergyNote.classList.add('hidden');
    synergyNote.textContent = '';

    const match = findSynergySource(state.turnIndex, vignette.synergyTag);
    if (match) {
      synergyBar.classList.remove('hidden');
      const btn = $('btn-borrow-item');
      if (match.isSelf) {
        $('synergy-desc').textContent = `你的行囊中正好有「${match.item.name}」，可與此處器物產生共鳴，使本回新道具強化（墨韻權重 +2）！`;
        btn.textContent = `動用「${match.item.name}」共鳴`;
      } else {
        $('synergy-desc').textContent = `同行夥伴【${match.owner.name}】持有「${match.item.name}」！開口商議借用，即可使本回新道具昇華強化（墨韻權重 +2）。`;
        btn.textContent = `向【${match.owner.name}】借用「${match.item.name}」`;
      }
      btn.onclick = () => {
        state.borrowedSynergy = match;
        synergyBar.classList.add('hidden');
        synergyNote.classList.remove('hidden');
        synergyNote.textContent = match.isSelf
          ? `✦ 已啟動共鳴：以自身「${match.item.name}」呼應現場，本回獲得的道具將昇華為【共鳴強化 +2】！`
          : `✦ 借物成功：【${match.owner.name}】大方借出「${match.item.name}」，本回獲得的道具將昇華為【共鳴強化 +2】！`;
        Sound.synergy();
      };
    } else {
      synergyBar.classList.add('hidden');
    }

    // Choices (rotate presentation order deterministically so options feel fresh)
    const choicesCol = $('choices-container');
    choicesCol.innerHTML = '';

    const offset = (state.chapterIndex * 2 + state.turnIndex) % 3;
    const orderedChoices = [0, 1, 2].map((k) => vignette.choices[(k + offset) % 3]);

    orderedChoices.forEach((choice) => {
      const resMeta = DATA.resonances[choice.item.resonance];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'choice-card';
      btn.dataset.itemId = choice.item.id;
      btn.innerHTML = `
        <div class="choice-top">
          <span class="choice-title">${escapeHtml(choice.label)}</span>
          <span class="choice-item-preview">可得器物：【${escapeHtml(choice.item.icon)}】${escapeHtml(choice.item.name)}</span>
        </div>
        <p class="choice-desc">${escapeHtml(choice.desc)}</p>
        <div class="choice-foot">
          <span class="res-tag ${choice.item.resonance}">傾向：${resMeta.label}</span>
          <span>點擊抉擇並收入行囊 →</span>
        </div>
      `;
      btn.addEventListener('click', () => handleChoiceSelect(choice));
      choicesCol.appendChild(btn);
    });

    showScreen('turn');
  }

  function handleChoiceSelect(choice) {
    const player = state.players[state.turnIndex];
    const ch = DATA.chapters[state.chapterIndex];
    const isUpgraded = Boolean(state.borrowedSynergy);

    const gainedItem = {
      ...choice.item,
      chapterNum: ch.number,
      upgraded: isUpgraded,
      weight: isUpgraded ? 2 : 1,
      synergyNote: isUpgraded
        ? state.borrowedSynergy.isSelf
          ? `以自身「${state.borrowedSynergy.item.name}」共鳴強化`
          : `借用【${state.borrowedSynergy.owner.name}】之「${state.borrowedSynergy.item.name}」共鳴強化`
        : ''
    };

    player.items.push(gainedItem);
    Sound.acquire(gainedItem.resonance);
    updateTopBar(ch.number, `${ch.numLabel}・${ch.title}`);

    // Populate Item Acquisition Modal
    const resMeta = DATA.resonances[gainedItem.resonance];
    $('reward-player-badge').textContent = `【${player.name}】獲得器物`;

    const resBadge = $('reward-resonance-badge');
    resBadge.textContent = resMeta.label;
    resBadge.className = `resonance-pill res-tag ${gainedItem.resonance}`;

    $('reward-outcome-text').textContent = choice.outcome;
    $('reward-item-icon').textContent = gainedItem.icon;
    $('reward-item-name').textContent = gainedItem.name;
    $('reward-item-lore').textContent = gainedItem.lore;
    $('reward-item-hint').textContent = isUpgraded
      ? `✦ ${gainedItem.synergyNote}・封卷時將發揮雙倍墨韻！`
      : `封卷效用：${gainedItem.ritualLine}`;

    $('reward-upgrade-tag').classList.toggle('hidden', !isUpgraded);

    const isLastTurnInChapter = state.turnIndex >= state.players.length - 1;
    const nextBtn = $('btn-reward-continue');
    nextBtn.textContent = isLastTurnInChapter
      ? `收入行囊・檢視${ch.numLabel}盤點`
      : `收入行囊・交棒給【${state.players[state.turnIndex + 1].name}】`;

    $('modal-reward').classList.remove('hidden');
  }

  function advanceAfterReward() {
    $('modal-reward').classList.add('hidden');
    Sound.click();

    if (state.turnIndex < state.players.length - 1) {
      state.turnIndex += 1;
      renderTurn();
    } else {
      renderChapterSummary();
    }
  }

  /* ==================== CHAPTER SUMMARY ==================== */
  function getJourneyScores() {
    const scores = { break: 0, empathy: 0, ink: 0 };
    state.players.forEach((p) => {
      p.items.forEach((it) => {
        scores[it.resonance] += it.weight;
      });
    });
    return scores;
  }

  function describeInkMood(scores) {
    const { break: b, empathy: e, ink: k } = scores;
    const maxVal = Math.max(b, e, k);
    const leaders = [];
    if (b === maxVal) leaders.push('break');
    if (e === maxVal) leaders.push('empathy');
    if (k === maxVal) leaders.push('ink');

    if (leaders.length > 1) {
      return '書頁墨氣三方激盪，去留之路仍懸而未決，尚待眾人下一回抉擇。';
    }
    if (leaders[0] === 'break') {
      return '紙頁邊緣透出現世日光，【破墨・求真】之力正逐步斬開百年霧靄。';
    }
    if (leaders[0] === 'empathy') {
      return '墨香轉暖、柳葉字隱隱發光，【共情・結交】之願正撫平三朝書的哀思。';
    }
    return '活字墨韻在紙面深處奔湧，【沉墨・代筆】的玄妙力量正與眾人悄然相連。';
  }

  function renderChapterSummary() {
    const ch = DATA.chapters[state.chapterIndex];
    const scores = getJourneyScores();

    $('summary-chapter-seal').textContent = `${ch.numLabel}・結算`;
    $('summary-heading').textContent = `${ch.title}・全隊行囊盤點`;
    $('summary-ink-mood').textContent = describeInkMood(scores);

    const grid = $('summary-players-grid');
    grid.innerHTML = state.players
      .map((p) => {
        const rows = p.items
          .map((it) => {
            const isNew = it.chapterNum === ch.number;
            const res = DATA.resonances[it.resonance];
            return `
              <div class="summary-item-row ${isNew ? 'is-new' : ''}">
                <span>${isNew ? '【新】' : ''}${escapeHtml(it.name)}${it.upgraded ? ' ✦+2' : ''}</span>
                <span class="res-tag ${it.resonance}">${res.short}</span>
              </div>
            `;
          })
          .join('');

        return `
          <div class="summary-player-card">
            <div class="summary-player-head">
              <span class="player-seal" style="background:${p.color}">${p.seal}</span>
              <div>
                <strong>${escapeHtml(p.name)}</strong>
                <div class="setup-player-label">${p.roleName}・共 ${p.items.length} 件道具</div>
              </div>
            </div>
            <div class="summary-item-list">${rows}</div>
          </div>
        `;
      })
      .join('');

    const isBeforeFinal = state.chapterIndex === 3;
    $('btn-next-chapter').textContent = isBeforeFinal
      ? '前往第五回・末頁封卷儀式'
      : `翻開${DATA.chapters[state.chapterIndex + 1].numLabel}・${DATA.chapters[state.chapterIndex + 1].title}`;

    showScreen('summary');
  }

  /* ==================== CHAPTER 5: FINAL RITUAL ==================== */
  function startRitual() {
    state.ritualOfferings = new Array(state.players.length).fill(null);
    state.ritualActivePlayer = 0;
    updateTopBar(5, '第五回・末頁封卷');
    renderRitual();
    showScreen('ritual');
  }

  function getRitualPreviewAura() {
    const placed = state.ritualOfferings.filter(Boolean);
    if (placed.length === 0) return '墨韻未定・等待旅人獻物';

    const totals = computeScoreBreakdown();
    const { break: b, empathy: e, ink: k } = totals.total;
    const maxVal = Math.max(b, e, k);
    const leaders = [];
    if (b === maxVal) leaders.push('break');
    if (e === maxVal) leaders.push('empathy');
    if (k === maxVal) leaders.push('ink');

    if (leaders.length > 1) return '三韻膠著・下一件獻物將定勝負';
    if (leaders[0] === 'break') return '目前傾向：破墨冷光漸盛（破紙還真）';
    if (leaders[0] === 'empathy') return '目前傾向：合歡金光溫潤（圓卷合歡）';
    return '目前傾向：活墨玄潮湧動（墨魂長留）';
  }

  function renderRitual() {
    $('ritual-resonance-hint').textContent = getRitualPreviewAura();

    // Render altar slots
    const slotsEl = $('ritual-slots');
    slotsEl.innerHTML = '';
    const allFilled = state.ritualOfferings.every(Boolean);

    state.players.forEach((p, idx) => {
      const offering = state.ritualOfferings[idx];
      const slot = document.createElement('div');
      slot.className = 'ritual-slot';
      if (!allFilled && idx === state.ritualActivePlayer) slot.classList.add('active-turn');
      if (offering) slot.classList.add('filled');

      if (offering) {
        const res = DATA.resonances[offering.resonance];
        slot.title = '點擊可重新挑選此位旅人的獻物';
        slot.innerHTML = `
          <span class="slot-player">${escapeHtml(p.name)} 獻上</span>
          <span class="slot-item-name">${escapeHtml(offering.name)}${offering.upgraded ? ' ✦' : ''}</span>
          <span class="res-tag ${offering.resonance}">${res.short} +${offering.weight * 3}</span>
        `;
        slot.addEventListener('click', () => {
          state.ritualOfferings[idx] = null;
          state.ritualActivePlayer = idx;
          Sound.click();
          renderRitual();
        });
      } else {
        slot.innerHTML = `
          <span class="slot-player">${escapeHtml(p.name)}</span>
          <span style="font-size:13px;color:var(--ink-muted)">${idx === state.ritualActivePlayer ? '正在挑選獻物…' : '待置器物'}</span>
        `;
      }
      slotsEl.appendChild(slot);
    });

    const picker = $('ritual-picker');
    const confirmBar = $('ritual-confirm-bar');

    if (allFilled) {
      picker.classList.add('hidden');
      confirmBar.classList.remove('hidden');
      return;
    }

    picker.classList.remove('hidden');
    confirmBar.classList.add('hidden');

    const activePlayer = state.players[state.ritualActivePlayer];
    const sealEl = $('ritual-turn-seal');
    sealEl.style.background = activePlayer.color;
    sealEl.textContent = activePlayer.seal;
    $('ritual-turn-name').textContent = `${activePlayer.name}（${activePlayer.roleName}）`;

    const choicesEl = $('ritual-item-choices');
    choicesEl.innerHTML = '';

    activePlayer.items.forEach((item) => {
      const res = DATA.resonances[item.resonance];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ritual-item-btn';
      btn.dataset.itemId = item.id;
      btn.innerHTML = `
        <div class="ritual-item-head">
          <strong>【${escapeHtml(item.icon)}】${escapeHtml(item.name)}${item.upgraded ? ' ✦強化' : ''}</strong>
          <span class="res-tag ${item.resonance}">${res.short} +${item.weight * 3}</span>
        </div>
        <p class="ritual-item-desc">${escapeHtml(item.ritualLine)}</p>
      `;
      btn.addEventListener('click', () => {
        state.ritualOfferings[state.ritualActivePlayer] = item;
        Sound.acquire(item.resonance);
        const nextEmpty = state.ritualOfferings.findIndex((o) => !o);
        if (nextEmpty !== -1) {
          state.ritualActivePlayer = nextEmpty;
        }
        renderRitual();
      });
      choicesEl.appendChild(btn);
    });
  }

  /* ==================== ENDING CALCULATION & RENDER ==================== */
  function computeScoreBreakdown() {
    const journey = getJourneyScores();
    const ritual = { break: 0, empathy: 0, ink: 0 };

    state.ritualOfferings.forEach((it) => {
      if (it) {
        ritual[it.resonance] += it.weight * 3;
      }
    });

    const total = {
      break: journey.break + ritual.break,
      empathy: journey.empathy + ritual.empathy,
      ink: journey.ink + ritual.ink
    };

    return { journey, ritual, total };
  }

  function resolveEndingKey() {
    const { ritual, total } = computeScoreBreakdown();
    const keys = ['empathy', 'break', 'ink']; // deterministic tie-break priority
    let best = keys[0];

    for (const k of keys) {
      if (total[k] > total[best]) {
        best = k;
      } else if (total[k] === total[best] && ritual[k] > ritual[best]) {
        best = k;
      }
    }
    return best;
  }

  function sealScrollAndShowEnding() {
    const endingKey = resolveEndingKey();
    const ending = DATA.endings[endingKey];
    const scores = computeScoreBreakdown();

    saveUnlockedEnding(endingKey);
    Sound.ending(endingKey);
    updateTopBar(5, `終卷・${ending.title}`);

    const card = $('ending-card');
    card.className = `scroll-card ending-card ${ending.themeClass}`;

    $('ending-index-badge').textContent = ending.indexLabel;
    $('ending-title').textContent = ending.title;
    $('ending-subtitle').textContent = ending.subtitle;
    $('ending-poem').textContent = ending.poem;
    $('ending-story').innerHTML = ending.paragraphs
      .map((p) => `<p>${escapeHtml(p)}</p>`)
      .join('');

    $('ending-scores').innerHTML = `
      <span class="score-pill res-tag break">破墨總韻：${scores.total.break}（旅途 ${scores.journey.break} + 獻物 ${scores.ritual.break}）</span>
      <span class="score-pill res-tag empathy">共情總韻：${scores.total.empathy}（旅途 ${scores.journey.empathy} + 獻物 ${scores.ritual.empathy}）</span>
      <span class="score-pill res-tag ink">沉墨總韻：${scores.total.ink}（旅途 ${scores.journey.ink} + 獻物 ${scores.ritual.ink}）</span>
    `;

    $('ending-offerings').innerHTML = state.players
      .map((p, idx) => {
        const it = state.ritualOfferings[idx];
        const res = DATA.resonances[it.resonance];
        return `
          <span class="offering-chip">
            <strong>${escapeHtml(p.name)}</strong> 獻上「${escapeHtml(it.name)}」
            <span class="res-tag ${it.resonance}">${res.short}</span>
          </span>
        `;
      })
      .join('');

    $('ending-player-notes').innerHTML = state.players
      .map((p, idx) => {
        const it = state.ritualOfferings[idx];
        return `
          <div class="epilogue-note-card">
            <strong>${escapeHtml(p.name)}・${p.roleName}</strong>
            <p>${escapeHtml(ending.playerEpilogue(p, it))}</p>
          </div>
        `;
      })
      .join('');

    showScreen('ending');
  }

  /* ==================== PARTY INVENTORY MODAL ==================== */
  function openBagModal() {
    Sound.click();
    const container = $('bag-content');
    if (state.players.length === 0) {
      container.innerHTML = '<p>尚未入卷登記旅人。</p>';
    } else {
      container.innerHTML = state.players
        .map((p) => {
          const itemsHtml =
            p.items.length === 0
              ? '<p style="font-size:13px;color:var(--ink-muted)">尚未獲得道具</p>'
              : `<div class="bag-items-grid">${p.items
                  .map((it) => {
                    const res = DATA.resonances[it.resonance];
                    return `
                      <div class="bag-item-card">
                        <div class="bag-item-top">
                          <span>【${escapeHtml(it.icon)}】${escapeHtml(it.name)}${it.upgraded ? ' ✦' : ''}</span>
                          <span class="res-tag ${it.resonance}">${res.short}</span>
                        </div>
                        <p class="bag-item-lore">${escapeHtml(it.lore)}</p>
                      </div>
                    `;
                  })
                  .join('')}</div>`;

          return `
            <div class="bag-player-section">
              <div class="bag-player-title">
                <span class="player-seal" style="background:${p.color};width:28px;height:28px;font-size:12px;">${p.seal}</span>
                <span>${escapeHtml(p.name)}（${p.roleName}）</span>
              </div>
              ${itemsHtml}
            </div>
          `;
        })
        .join('');
    }
    $('modal-bag').classList.remove('hidden');
  }

  /* ==================== HELPERS ==================== */
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* ==================== EVENT WIRING ==================== */
  function bindEvents() {
    $('btn-start-setup').addEventListener('click', () => {
      Sound.click();
      renderSetupCards();
      updateTopBar(0, '入卷名錄');
      showScreen('setup');
    });

    $('btn-title-guide').addEventListener('click', () => {
      Sound.click();
      $('modal-guide').classList.remove('hidden');
    });

    $('btn-back-title').addEventListener('click', () => {
      Sound.click();
      showScreen('title');
    });

    document.querySelectorAll('.count-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const count = Number(btn.dataset.count);
        state.playerCount = count;
        document.querySelectorAll('.count-btn').forEach((b) =>
          b.classList.toggle('active', b === btn)
        );
        Sound.click();
        renderSetupCards();
      });
    });

    $('btn-begin-story').addEventListener('click', () => {
      Sound.click();
      startNewRun(false);
    });

    $('btn-enter-chapter').addEventListener('click', () => {
      Sound.click();
      if (state.chapterIndex === 4) {
        startRitual();
      } else {
        renderTurn();
      }
    });

    $('btn-reward-continue').addEventListener('click', advanceAfterReward);

    $('btn-next-chapter').addEventListener('click', () => {
      Sound.click();
      openChapterPrologue(state.chapterIndex + 1);
    });

    $('btn-ritual-reset').addEventListener('click', () => {
      Sound.click();
      state.ritualOfferings = new Array(state.players.length).fill(null);
      state.ritualActivePlayer = 0;
      renderRitual();
    });

    $('btn-seal-scroll').addEventListener('click', sealScrollAndShowEnding);

    $('btn-replay-same').addEventListener('click', () => {
      Sound.click();
      startNewRun(true);
    });

    $('btn-replay-title').addEventListener('click', () => {
      Sound.click();
      refreshEndingBadges();
      showScreen('title');
    });

    // Top bar modals & audio
    $('btn-open-bag').addEventListener('click', openBagModal);
    $('btn-close-bag').addEventListener('click', () => {
      $('modal-bag').classList.add('hidden');
    });
    $('btn-open-guide').addEventListener('click', () => {
      Sound.click();
      $('modal-guide').classList.remove('hidden');
    });
    $('btn-close-guide').addEventListener('click', () => {
      $('modal-guide').classList.add('hidden');
    });

    // Backdrop click closes bag/guide modals
    [$('modal-bag'), $('modal-guide')].forEach((backdrop) => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) backdrop.classList.add('hidden');
      });
    });

    $('btn-audio-toggle').addEventListener('click', () => {
      Sound.muted = !Sound.muted;
      $('audio-icon').textContent = Sound.muted ? '靜' : '音';
      if (!Sound.muted) Sound.click();
    });
  }

  /* ==================== INIT ==================== */
  document.addEventListener('DOMContentLoaded', () => {
    initInkCanvas();
    refreshEndingBadges();
    bindEvents();
  });

  window.__NUSHU_STATE__ = state;
})();
