(() => {
  const cfg = window.ADVENT_CONFIG;
  const days = window.ADVENT_DAYS;
  const TOTAL_DAYS = cfg.totalDays || days.length;

  const STORAGE_GATE = "advent_more_unlocked_v1";
  const STORAGE_OPENED = "advent_more_opened_days_v1";
  const STORAGE_GAMES = "advent_more_games_done_v1";

  let previewMode = Boolean(window.FORCE_PREVIEW_MODE) || new URLSearchParams(window.location.search).get("preview") === "ale";
  let openedDays = new Set(JSON.parse(localStorage.getItem(STORAGE_OPENED) || "[]"));
  let completedGames = new Set(JSON.parse(localStorage.getItem(STORAGE_GAMES) || "[]"));
  let toastTimer = null;
  let liveCounterInterval = null;
  let spotlightCountdownInterval = null;
  let secretTapCount = 0;
  let secretTapTimer = null;
  let isOpeningAnimation = false;
  let bgAudio = new Audio();
  bgAudio.loop = true;
  let bgFadeTimer = null;

  function stopBgMusic() {
    clearInterval(bgFadeTimer);
    try {
      bgAudio.pause();
      bgAudio.currentTime = 0;
      bgAudio.removeAttribute("src");
    } catch (_) {}
  }

  function startBgMusic(url, title) {
    stopBgMusic();
    if (!url) return;
    bgAudio.src = url;
    bgAudio.volume = 0;
    const pill = document.createElement("button");
    pill.type = "button";
    pill.className = "bg-music-pill";
    const setPill = (playing) => {
      pill.innerHTML = `${iconHtml("music", 14)}<span>${escapeHtml(title)} · ${playing ? "Pausar" : "Sonar"}</span>`;
      pill.classList.toggle("is-playing", playing);
    };
    setPill(true);
    pill.addEventListener("click", () => {
      if (bgAudio.paused) {
        bgAudio.volume = 0.45;
        bgAudio.play().then(() => setPill(true)).catch(() => setPill(false));
      } else {
        bgAudio.pause();
        setPill(false);
      }
    });
    modalBody.prepend(pill);

    bgAudio.play().then(() => {
      setPill(true);
      let v = 0;
      bgFadeTimer = setInterval(() => {
        v = Math.min(0.45, v + 0.05);
        bgAudio.volume = v;
        if (v >= 0.45) clearInterval(bgFadeTimer);
      }, 80);
    }).catch(() => setPill(false));
  }

  // Editorial SVG icons
  const ICONS = {
    lock: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V7.5a4 4 0 0 1 8 0V11"/></svg>`,
    check: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 13l4 4L19 7"/></svg>`,
    seal: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`,
    sparkle: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.2 6.8L21 11l-6.8 2.2L12 20l-2.2-6.8L3 11l6.8-2.2L12 2z"/></svg>`,
    heart: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 21s-7-4.5-9.3-8.6C.8 9 2.4 5 6.2 4.3c2.1-.4 4.1.6 5.8 2.4 1.7-1.8 3.7-2.8 5.8-2.4 3.8.7 5.4 4.7 3.5 8.1C19 16.5 12 21 12 21z"/></svg>`,
    music: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/><path d="M12 3a9 9 0 0 1 6.3 2.6"/></svg>`,
    chat: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5 8.4 8.4 0 0 1-3.8-.9L3 20.5l1.4-5.2A8.5 8.5 0 1 1 21 11.5z"/></svg>`,
    external: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 5h5v5"/><path d="M10 14 19 5"/><path d="M19 13v5a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5"/></svg>`
  };

  function iconHtml(name, size = 15) {
    return `<span class="icon-inline" style="width:${size}px;height:${size}px;" aria-hidden="true">${ICONS[name] || ""}</span>`;
  }

  // DOM refs
  const gateScreen = document.getElementById("gate-screen");
  const gateForm = document.getElementById("gate-form");
  const gateInput = document.getElementById("gate-input");
  const gateError = document.getElementById("gate-error");
  const appShell = document.getElementById("app-shell");
  const grid = document.getElementById("envelopes-grid");
  const todayLabel = document.getElementById("today-label");
  const openedCountEl = document.getElementById("opened-count");
  const totalCountEl = document.getElementById("total-count");
  const daysTogetherEl = document.getElementById("days-together");
  const nextUnlockValEl = document.getElementById("next-unlock-val");
  const nextUnlockLblEl = document.getElementById("next-unlock-lbl");
  const previewBanner = document.getElementById("preview-banner");
  const exitPreviewBtn = document.getElementById("exit-preview-btn");
  const secretDatePill = document.getElementById("secret-date-pill");
  const constellationTrack = document.getElementById("constellation-track");
  const todaySpotlight = document.getElementById("today-spotlight");

  const modalBackdrop = document.getElementById("day-modal");
  const modalDayBadge = document.getElementById("modal-day-badge");
  const modalDateTag = document.getElementById("modal-date-tag");
  const modalBody = document.getElementById("modal-body");
  const modalCloseBtn = document.getElementById("modal-close");
  const toastEl = document.getElementById("toast");
  const confettiLayer = document.getElementById("confetti-layer");

  // ============================================================
  // DATE HELPERS
  // ============================================================
  function getTodayInfo() {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth(); // 11 = December
    const date = now.getDate();

    let unlockedMax = 0;
    if (year > cfg.calendarYear) {
      unlockedMax = TOTAL_DAYS;
    } else if (year === cfg.calendarYear) {
      if (month > cfg.calendarMonth) unlockedMax = TOTAL_DAYS;
      else if (month === cfg.calendarMonth) unlockedMax = Math.min(TOTAL_DAYS, date);
      else unlockedMax = 0;
    }

    const monthsEs = [
      "enero", "febrero", "marzo", "abril", "mayo", "junio",
      "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"
    ];

    return {
      now,
      year,
      month,
      date,
      unlockedMax,
      formatted: `${date} de ${monthsEs[month]}`
    };
  }

  function isDayUnlocked(dayNum) {
    if (previewMode) return true;
    return dayNum <= getTodayInfo().unlockedMax;
  }

  function daysUntil(dayNum) {
    const now = new Date();
    const target = new Date(cfg.calendarYear, cfg.calendarMonth, dayNum, 0, 0, 0);
    const diff = target - now;
    return Math.max(1, Math.ceil(diff / (1000 * 60 * 60 * 24)));
  }

  function getMsUntilDay(dayNum) {
    const now = new Date();
    const target = new Date(cfg.calendarYear, cfg.calendarMonth, dayNum, 0, 0, 0);
    return Math.max(0, target.getTime() - now.getTime());
  }

  function calcDaysTogether() {
    const start = new Date(cfg.relationshipStartISO);
    const now = new Date();
    return Math.max(1, Math.floor((now - start) / (1000 * 60 * 60 * 24)));
  }

  // ============================================================
  // GATE SCREEN
  // ============================================================
  function initGate() {
    if (previewMode || localStorage.getItem(STORAGE_GATE) === "1") {
      showApp();
      return;
    }
    gateScreen.classList.remove("hidden");
    appShell.classList.add("hidden");

    gateForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const val = gateInput.value.trim();
      if (val === cfg.gateAnswer) {
        localStorage.setItem(STORAGE_GATE, "1");
        spawnCelebration(22);
        showApp();
      } else {
        gateError.textContent = "nao tonti, pensá bien. pista: formato ddmmaa sin barras (enero de 2025).";
        gateInput.value = "";
        gateInput.focus();
      }
    });
  }

  function showApp() {
    gateScreen.classList.add("hidden");
    appShell.classList.remove("hidden");
    renderAll();
  }

  function renderAll() {
    updateHeaderStats();
    renderConstellation();
    renderSpotlight();
    renderGrid();
  }

  // ============================================================
  // HEADER, CONSTELLATION & PREVIEW MODE
  // ============================================================
  function updateHeaderStats() {
    const info = getTodayInfo();
    todayLabel.textContent = info.formatted;
    openedCountEl.textContent = String(openedDays.size);
    if (totalCountEl) totalCountEl.textContent = String(TOTAL_DAYS);
    daysTogetherEl.textContent = String(calcDaysTogether());

    if (previewMode) {
      previewBanner.classList.remove("hidden");
      nextUnlockValEl.textContent = `${TOTAL_DAYS}/${TOTAL_DAYS}`;
      nextUnlockLblEl.textContent = "vista previa";
    } else {
      previewBanner.classList.add("hidden");
      if (info.unlockedMax === 0) {
        nextUnlockValEl.textContent = `${daysUntil(1)}d`;
        nextUnlockLblEl.textContent = "para el Día 1";
      } else if (info.unlockedMax <= TOTAL_DAYS) {
        if (!openedDays.has(info.unlockedMax)) {
          nextUnlockValEl.textContent = `Día ${info.unlockedMax}`;
          nextUnlockLblEl.textContent = "disponible hoy";
        } else if (info.unlockedMax < TOTAL_DAYS) {
          nextUnlockValEl.textContent = `Día ${info.unlockedMax + 1}`;
          nextUnlockLblEl.textContent = "mañana a las 00h";
        } else {
          nextUnlockValEl.textContent = `${TOTAL_DAYS}/${TOTAL_DAYS}`;
          nextUnlockLblEl.textContent = "Navidad completa";
        }
      }
    }
  }

  function renderConstellation() {
    if (!constellationTrack) return;
    const info = getTodayInfo();
    constellationTrack.innerHTML = "";
    days.forEach((item) => {
      const dot = document.createElement("span");
      dot.className = "const-dot";
      const isToday = !previewMode && info.month === cfg.calendarMonth && info.year === cfg.calendarYear && info.date === item.day;
      if (openedDays.has(item.day)) dot.classList.add("is-opened");
      if (isToday) dot.classList.add("is-today");
      if (item.isSpecial) dot.classList.add("is-special");
      dot.title = `Día ${item.day}`;
      constellationTrack.appendChild(dot);
    });
  }

  // ============================================================
  // TODAY SPOTLIGHT / LIVE COUNTDOWN HERO
  // ============================================================
  function renderSpotlight() {
    if (!todaySpotlight) return;
    clearInterval(spotlightCountdownInterval);

    if (previewMode) {
      todaySpotlight.innerHTML = "";
      todaySpotlight.classList.add("hidden");
      return;
    }

    todaySpotlight.classList.remove("hidden");
    const info = getTodayInfo();

    // Case 1: Before December 1
    if (info.unlockedMax === 0) {
      todaySpotlight.innerHTML = `
        <div class="spotlight-card is-waiting">
          <div class="countdown-row">
            <div class="spotlight-left">
              <span class="spotlight-badge">Cuenta regresiva</span>
              <h2 class="spotlight-title">El Día 1 se abre muy pronto</h2>
              <p class="spotlight-sub">Prepará el corazón, mamor. El primer sobrecito llega a medianoche del 1 de diciembre.</p>
            </div>
            <div class="countdown-clock" id="spotlight-clock"></div>
          </div>
        </div>
      `;
      startSpotlightClock(1);
      return;
    }

    const todayItem = days.find((d) => d.day === info.unlockedMax);
    const pendingPastCount = days.filter((d) => d.day < info.unlockedMax && !openedDays.has(d.day)).length;

    // Case 2: Today's envelope is READY and not yet opened
    if (todayItem && !openedDays.has(todayItem.day)) {
      const pendingMsg = pendingPastCount > 0
        ? `Además tenés ${pendingPastCount} sobrecito${pendingPastCount > 1 ? "s" : ""} guardado${pendingPastCount > 1 ? "s" : ""} de días anteriores.`
        : `Tu sobrecito del ${todayItem.day} de diciembre ya está listo para abrir.`;

      todaySpotlight.innerHTML = `
        <button type="button" class="spotlight-card is-ready" id="spotlight-open-btn">
          <div class="spotlight-left">
            <span class="spotlight-badge">Disponible hoy · Día ${todayItem.day}</span>
            <h2 class="spotlight-title">${escapeHtml(todayItem.kicker)}</h2>
            <p class="spotlight-sub">${escapeHtml(pendingMsg)}</p>
            <span class="spotlight-cta-pill">Abrir el sobre de hoy →</span>
          </div>
          <div class="spotlight-wax" aria-hidden="true">
            <span class="spotlight-wax-num">${todayItem.day}</span>
            <span class="spotlight-wax-dic">dic</span>
          </div>
        </button>
      `;

      const openBtn = document.getElementById("spotlight-open-btn");
      openBtn.addEventListener("click", () => {
        const cardEl = grid.querySelector(`[data-day="${todayItem.day}"]`);
        handleCardClick(todayItem, cardEl || openBtn);
      });
      return;
    }

    // Case 3: Today is opened, waiting for tomorrow (days 1..24)
    if (info.unlockedMax < TOTAL_DAYS) {
      const nextDayNum = info.unlockedMax + 1;
      const nextItem = days.find((d) => d.day === nextDayNum);
      const pendingNote = pendingPastCount > 0
        ? `Tenés ${pendingPastCount} sobre${pendingPastCount > 1 ? "s" : ""} anterior${pendingPastCount > 1 ? "es" : ""} guardado${pendingPastCount > 1 ? "s" : ""} abajo si querés abrirlo${pendingPastCount > 1 ? "s" : ""}.`
        : "Ya abriste el de hoy. Volvé mañana para el próximo sobrecito.";

      todaySpotlight.innerHTML = `
        <div class="spotlight-card is-waiting">
          <div class="countdown-row">
            <div class="spotlight-left">
              <span class="spotlight-badge">Sobre del día abierto</span>
              <h2 class="spotlight-title">Mañana se abre el Día ${nextDayNum}</h2>
              <p class="spotlight-sub">${escapeHtml(pendingNote)}</p>
              ${nextItem ? `<div class="spotlight-teaser"><span>Pista borrosa:</span><span class="teaser-blur">${escapeHtml(nextItem.miniLabel)}</span></div>` : ""}
            </div>
            <div class="countdown-clock" id="spotlight-clock" aria-label="Tiempo restante para el próximo sobre"></div>
          </div>
        </div>
      `;
      startSpotlightClock(nextDayNum);
      return;
    }

    // Case 4: All 25 days unlocked and Day 25 opened
    todaySpotlight.innerHTML = `
      <div class="spotlight-card is-waiting">
        <div class="spotlight-left">
          <span class="spotlight-badge">Feliz Navidad · 25 de 25</span>
          <h2 class="spotlight-title">Abriste todo nuestro adviento, mamor</h2>
          <p class="spotlight-sub">Podés volver a abrir cualquiera de los 25 sobres cuando quieras releer una carta o escuchar una canción.</p>
        </div>
      </div>
    `;
  }

  function startSpotlightClock(targetDayNum) {
    function tick() {
      const clockEl = document.getElementById("spotlight-clock");
      if (!clockEl) return;
      const ms = getMsUntilDay(targetDayNum);
      if (ms <= 0) {
        clearInterval(spotlightCountdownInterval);
        renderAll();
        return;
      }
      const totalSec = Math.floor(ms / 1000);
      const d = Math.floor(totalSec / 86400);
      const h = Math.floor((totalSec % 86400) / 3600);
      const m = Math.floor((totalSec % 3600) / 60);
      const s = totalSec % 60;

      if (d > 0) {
        clockEl.innerHTML = `
          <span class="cd-part">${d}</span><span class="cd-unit">d</span>
          <span class="cd-part">${String(h).padStart(2, "0")}</span><span class="cd-unit">h</span>
          <span class="cd-part">${String(m).padStart(2, "0")}</span><span class="cd-unit">m</span>
        `;
      } else {
        clockEl.innerHTML = `
          <span class="cd-part">${String(h).padStart(2, "0")}</span><span class="cd-unit">h</span>
          <span class="cd-part">${String(m).padStart(2, "0")}</span><span class="cd-unit">m</span>
          <span class="cd-part">${String(s).padStart(2, "0")}</span><span class="cd-unit">s</span>
        `;
      }
    }
    tick();
    spotlightCountdownInterval = setInterval(tick, 1000);
  }

  // Tap date pill 5 times to toggle Ale's preview mode
  secretDatePill.addEventListener("click", () => {
    secretTapCount++;
    clearTimeout(secretTapTimer);
    secretTapTimer = setTimeout(() => { secretTapCount = 0; }, 1600);
    if (secretTapCount >= 5) {
      secretTapCount = 0;
      previewMode = !previewMode;
      showToast(previewMode ? "Modo Vista Previa activado para Ale" : "Volviste al modo fecha real");
      renderAll();
    }
  });

  exitPreviewBtn.addEventListener("click", () => {
    previewMode = false;
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete("preview");
      window.history.replaceState({}, "", url.toString());
    } catch (_) {
      // Ignore history errors on file:// origins
    }
    renderAll();
    showToast("Modo fecha real activado");
  });

  // ============================================================
  // RENDER 25 BENTO ENVELOPES GRID
  // ============================================================
  function renderGrid() {
    const info = getTodayInfo();
    grid.innerHTML = "";

    days.forEach((item) => {
      const unlocked = isDayUnlocked(item.day);
      const opened = openedDays.has(item.day);
      const isToday = !previewMode && info.month === cfg.calendarMonth && info.year === cfg.calendarYear && info.date === item.day;
      const isTomorrow = !previewMode && !unlocked && item.day === info.unlockedMax + 1;
      const isPending = unlocked && !opened && !isToday;

      const card = document.createElement("button");
      card.type = "button";
      card.setAttribute("role", "listitem");
      card.dataset.day = String(item.day);
      card.className = "envelope-card";

      if (unlocked) card.classList.add("is-unlocked");
      else card.classList.add("is-locked");
      if (opened) card.classList.add("is-opened");
      if (isToday) card.classList.add("is-today");
      if (isPending) card.classList.add("is-pending");
      if (isTomorrow) card.classList.add("is-tomorrow");
      if (item.isSpecial) card.classList.add("is-special");

      // Bento milestone spans
      if (item.day === 14) card.classList.add("is-milestone-14");
      if (item.day === 24) card.classList.add("is-milestone-24");
      if (item.day === 25) card.classList.add("is-finale");

      let topTag = "";
      if (isToday && !opened) topTag = "Hoy";
      else if (opened && item.day === 24) topTag = "Final";
      else if (opened && item.day === 14) topTag = "23 Meses";
      else if (opened && item.day === 8) topTag = "2 Años";
      else if (opened) topTag = "Abierto";
      else if (isPending) topTag = "Guardado";
      else if (isTomorrow) topTag = "Mañana";
      else if (item.day === 8) topTag = "Día 8";
      else if (item.day === 14) topTag = "Día 14";
      else if (item.day === 24) topTag = "Nochebuena";

      const sealIcon = !unlocked ? ICONS.lock : opened ? ICONS.check : ICONS.seal;
      const miniText = unlocked
        ? item.miniLabel
        : isTomorrow
          ? item.miniLabel
          : `${item.day} dic`;

      const labelClass = isTomorrow ? "env-mini-label is-blurred-teaser" : "env-mini-label";

      if (item.day === 25) {
        card.innerHTML = `
          <span class="envelope-flap" aria-hidden="true"></span>
          <span class="env-top-tag">${topTag}</span>
          <div class="env-finale-copy">
            <span class="env-number">${item.day}</span>
            <span class="${labelClass}">${unlocked ? escapeHtml(item.miniLabel) + " · El último sobre" : "25 de diciembre · Navidad"}</span>
          </div>
          <span class="env-seal" aria-hidden="true">${sealIcon}</span>
        `;
      } else {
        card.innerHTML = `
          <span class="envelope-flap" aria-hidden="true"></span>
          <span class="env-top-tag">${topTag}</span>
          <span class="env-number">${item.day}</span>
          <span class="env-seal" aria-hidden="true">${sealIcon}</span>
          <span class="${labelClass}">${escapeHtml(miniText)}</span>
        `;
      }

      card.addEventListener("click", () => handleCardClick(item, card));
      grid.appendChild(card);
    });
  }

  function handleCardClick(item, cardEl) {
    if (isOpeningAnimation) return;

    if (!isDayUnlocked(item.day)) {
      cardEl.classList.remove("shake");
      void cardEl.offsetWidth;
      cardEl.classList.add("shake");
      if (navigator.vibrate) navigator.vibrate(12);
      const left = daysUntil(item.day);
      const templates = cfg.lockedToasts;
      const tpl = templates[Math.floor(Math.random() * templates.length)];
      const msg = tpl.replace("{days}", String(left)).replace("{day}", String(item.day));
      showToast(msg);
      return;
    }

    const isFirstOpen = !openedDays.has(item.day);

    if (isFirstOpen) {
      isOpeningAnimation = true;
      if (navigator.vibrate) navigator.vibrate(18);
      if (cardEl && cardEl.classList.contains("envelope-card")) {
        cardEl.classList.add("is-opening");
      }

      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const delay = reduceMotion ? 0 : 280;

      setTimeout(() => {
        openedDays.add(item.day);
        localStorage.setItem(STORAGE_OPENED, JSON.stringify([...openedDays]));
        renderAll();
        if (item.day === 1 || item.day === 14 || item.day === 24 || item.day === 25) {
          spawnCelebration(26);
        } else {
          spawnCelebration(10);
        }
        openDayModal(item);
        isOpeningAnimation = false;
      }, delay);
      return;
    }

    openDayModal(item);
  }

  // ============================================================
  // MODAL CONTENT RENDERERS
  // ============================================================
  function openDayModal(item) {
    clearInterval(liveCounterInterval);
    modalDayBadge.textContent = `Día ${item.day}`;
    modalDateTag.textContent = `${item.day} de diciembre`;
    modalBody.innerHTML = "";

    const headerHtml = `
      <p class="day-kicker">${escapeHtml(item.kicker)}</p>
      <h2 id="modal-title" class="day-heading">${escapeHtml(item.title)}</h2>
    `;
    modalBody.insertAdjacentHTML("beforeend", headerHtml);

    if (item.photo) {
      modalBody.insertAdjacentHTML("beforeend", buildPolaroidHtml(item.photo));
    }

    if (item.paragraphs && item.paragraphs.length) {
      const pHtml = item.paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join("");
      modalBody.insertAdjacentHTML("beforeend", `<div class="letter-body">${pHtml}</div>`);
    }

    if (item.type === "scratch" && item.voucher) {
      renderScratchCard(item.voucher);
    }

    if (item.type === "trivia") {
      renderTriviaGame(item);
    }

    if (item.type === "wordle") {
      renderWordleGame(item);
    }

    if (item.type === "stats" && item.stats) {
      const tiles = item.stats.map((s) => `
        <div class="stat-tile">
          <span class="stat-tile-num">${escapeHtml(s.num)}</span>
          <span class="stat-tile-txt">${escapeHtml(s.txt)}</span>
        </div>
      `).join("");
      modalBody.insertAdjacentHTML("beforeend", `<div class="stats-grid">${tiles}</div>`);
      if (item.closing) {
        modalBody.insertAdjacentHTML("beforeend", `<div class="letter-body"><p>${escapeHtml(item.closing)}</p></div>`);
      }
    }

    if (item.type === "reasons" && item.reasons) {
      const list = item.reasons.map((r, i) => `
        <li>
          <span class="reason-num">${i + 1}</span>
          <span>${escapeHtml(r)}</span>
        </li>
      `).join("");
      modalBody.insertAdjacentHTML("beforeend", `<ul class="reasons-list">${list}</ul>`);
    }

    if (item.type === "finale") {
      renderFinaleCounter();
    }

    if (item.music) {
      modalBody.insertAdjacentHTML("beforeend", buildMusicHtml(item.music));
      if (item.music.previewUrl) {
        startBgMusic(item.music.previewUrl, item.music.title);
      }
    } else if (item.spotify) {
      modalBody.insertAdjacentHTML("beforeend", buildMusicHtml({
        spotifyId: item.spotify.trackId,
        title: item.spotify.label,
        artist: "Spotify",
        note: item.spotify.note
      }));
    }

    if (item.sign) {
      modalBody.insertAdjacentHTML("beforeend", `<p class="letter-sign">${escapeHtml(item.sign)}</p>`);
    }

    if (item.type === "finale") {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "celebrate-btn";
      btn.innerHTML = `${iconHtml("sparkle", 15)}<span>Lluvia de estrellitas para nosotros</span>`;
      btn.addEventListener("click", () => spawnCelebration(42));
      modalBody.appendChild(btn);
    }

    modalBackdrop.classList.remove("hidden");
    document.body.style.overflow = "hidden";
    modalBody.scrollTop = 0;
  }

  function closeModal() {
    clearInterval(liveCounterInterval);
    stopBgMusic();
    modalBackdrop.classList.add("hidden");
    document.body.style.overflow = "";
  }

  modalCloseBtn.addEventListener("click", closeModal);
  modalBackdrop.addEventListener("click", (e) => {
    if (e.target === modalBackdrop) closeModal();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !modalBackdrop.classList.contains("hidden")) closeModal();
  });

  function buildPolaroidHtml(photo) {
    return `
      <figure class="polaroid-frame">
        <div class="polaroid-img-wrap">
          <img src="${photo.src}" alt="${escapeHtml(photo.caption)}" loading="lazy" />
        </div>
        <figcaption class="polaroid-caption-row">
          <span class="polaroid-caption">${escapeHtml(photo.caption)}</span>
          <span class="polaroid-date">${escapeHtml(photo.date)}</span>
        </figcaption>
      </figure>
    `;
  }

  function buildMusicHtml(m) {
    const playerHtml = m.youtubeId
      ? `<div class="music-video-wrap">
           <iframe
             src="https://www.youtube-nocookie.com/embed/${m.youtubeId}?rel=0"
             allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
             allowfullscreen
             loading="lazy"
             title="${escapeHtml(m.title)}"
           ></iframe>
         </div>`
      : `<iframe
           class="music-spotify-frame"
           src="https://open.spotify.com/embed/track/${m.spotifyId}?utm_source=generator&theme=0"
           allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
           loading="lazy"
           title="${escapeHtml(m.title)}"
         ></iframe>`;

    const extUrl = m.youtubeId
      ? `https://www.youtube.com/watch?v=${m.youtubeId}`
      : `https://open.spotify.com/track/${m.spotifyId}`;
    const extLabel = m.youtubeId ? "Abrir en YouTube" : "Abrir en Spotify";

    return `
      <div class="music-box">
        <div class="music-box-header">
          <span class="music-box-title">${iconHtml("music", 15)}<span>${escapeHtml(m.title)}</span></span>
          <span class="music-box-artist">${escapeHtml(m.artist || "")}</span>
        </div>
        ${playerHtml}
        ${m.note ? `<p class="music-note">${escapeHtml(m.note)}</p>` : ""}
        <a class="music-open-link" href="${extUrl}" target="_blank" rel="noopener noreferrer">
          <span>${extLabel}</span>${iconHtml("external", 13)}
        </a>
      </div>
    `;
  }

  // ============================================================
  // SCRATCH CARD (HTML5 Canvas)
  // ============================================================
  function renderScratchCard(voucher) {
    const waUrl = cfg.whatsappNumber
      ? `https://wa.me/${cfg.whatsappNumber}?text=${encodeURIComponent(voucher.whatsappText)}`
      : `https://wa.me/?text=${encodeURIComponent(voucher.whatsappText)}`;

    const section = document.createElement("div");
    section.className = "scratch-section";
    section.innerHTML = `
      <p class="scratch-hint">${iconHtml("sparkle", 14)}<span>Raspá el recuadro dorado con el dedo o el mouse</span></p>
      <div class="scratch-container">
        <span class="voucher-badge">${escapeHtml(voucher.badge)}</span>
        <h3 class="voucher-title">${escapeHtml(voucher.title)}</h3>
        <p class="voucher-desc">${escapeHtml(voucher.desc)}</p>
        <canvas class="scratch-canvas"></canvas>
      </div>
      <a class="whatsapp-btn hidden" href="${waUrl}" target="_blank" rel="noopener noreferrer">
        ${iconHtml("chat", 16)}<span>Canjear por WhatsApp</span>
      </a>
    `;
    modalBody.appendChild(section);

    const canvas = section.querySelector(".scratch-canvas");
    const waBtn = section.querySelector(".whatsapp-btn");
    const hint = section.querySelector(".scratch-hint");
    const ctx = canvas.getContext("2d");

    let isDrawing = false;
    let revealed = false;
    let strokeSamples = 0;

    function setupCanvas() {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(260, rect.width) * dpr;
      canvas.height = Math.max(175, rect.height) * dpr;
      ctx.scale(dpr, dpr);

      const w = Math.max(260, rect.width);
      const h = Math.max(175, rect.height);
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, "#dfbd7a");
      grad.addColorStop(0.5, "#efe0b9");
      grad.addColorStop(1, "#bc944f");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = "rgba(35, 27, 25, 0.58)";
      ctx.font = "600 15px 'Plus Jakarta Sans', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("RASPA ACA PARA VER QUE TOCA", w / 2, h / 2 + 5);
    }

    requestAnimationFrame(setupCanvas);

    function scratchAt(clientX, clientY) {
      if (revealed) return;
      const rect = canvas.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      ctx.globalCompositeOperation = "destination-out";
      ctx.beginPath();
      ctx.arc(x, y, 26, 0, Math.PI * 2);
      ctx.fill();

      strokeSamples++;
      if (strokeSamples > 24) {
        checkReveal();
      }
    }

    function checkReveal() {
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let transparent = 0;
      const step = 32;
      for (let i = 3; i < pixels.length; i += 4 * step) {
        if (pixels[i] === 0) transparent++;
      }
      const total = pixels.length / (4 * step);
      if (transparent / total > 0.42) {
        revealed = true;
        canvas.classList.add("revealed");
        waBtn.classList.remove("hidden");
        hint.innerHTML = `${iconHtml("check", 14)}<span>Listo, ya lo desbloqueaste. Cuando quieras lo cobrás:</span>`;
        spawnCelebration(20);
      }
    }

    canvas.addEventListener("pointerdown", (e) => {
      isDrawing = true;
      canvas.setPointerCapture(e.pointerId);
      scratchAt(e.clientX, e.clientY);
    });
    canvas.addEventListener("pointermove", (e) => {
      if (!isDrawing) return;
      scratchAt(e.clientX, e.clientY);
    });
    canvas.addEventListener("pointerup", () => { isDrawing = false; });
    canvas.addEventListener("pointercancel", () => { isDrawing = false; });
  }

  // ============================================================
  // TRIVIA / TRANSLATOR MINI-GAME
  // ============================================================
  function renderTriviaGame(item) {
    const alreadyWon = completedGames.has(item.day);
    const wrap = document.createElement("div");
    modalBody.appendChild(wrap);

    if (alreadyWon) {
      renderGameReward(wrap, item);
      return;
    }

    let qIndex = 0;

    function drawQuestion() {
      const q = item.questions[qIndex];
      wrap.innerHTML = `
        <p class="letter-body">${escapeHtml(item.intro)}</p>
        <div class="game-box">
          <p class="game-progress">Pregunta ${qIndex + 1} de ${item.questions.length}</p>
          <h3 class="game-question">${escapeHtml(q.q)}</h3>
          <div class="game-options">
            ${q.options.map((opt, idx) => `<button type="button" class="game-option-btn" data-idx="${idx}">${escapeHtml(opt)}</button>`).join("")}
          </div>
          <p class="game-feedback"></p>
        </div>
      `;

      const feedback = wrap.querySelector(".game-feedback");
      wrap.querySelectorAll(".game-option-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          const chosen = Number(btn.dataset.idx);
          if (chosen === q.answer) {
            btn.classList.add("correct");
            feedback.textContent = q.okMsg || "¡Correcto!";
            wrap.querySelectorAll(".game-option-btn").forEach((b) => (b.disabled = true));
            setTimeout(() => {
              qIndex++;
              if (qIndex < item.questions.length) {
                drawQuestion();
              } else {
                completedGames.add(item.day);
                localStorage.setItem(STORAGE_GAMES, JSON.stringify([...completedGames]));
                spawnCelebration(24);
                renderGameReward(wrap, item);
              }
            }, 900);
          } else {
            btn.classList.add("wrong");
            feedback.textContent = q.wrongMsg || "nao, probá de nuevo tonti";
          }
        });
      });
    }

    drawQuestion();
  }

  function renderGameReward(container, item) {
    container.innerHTML = `
      <div class="game-box" style="text-align:center; margin-bottom:18px;">
        <p class="game-progress">Desbloqueado</p>
        <p style="font-size:14.5px; color:#322421;">aprobada con 10, mole ganica.</p>
      </div>
      ${item.rewardPhoto ? buildPolaroidHtml(item.rewardPhoto) : ""}
      <div class="letter-body"><p>${escapeHtml(item.rewardNote)}</p></div>
    `;
  }

  // ============================================================
  // WORDLE MINI-GAME (5 LETTERS: MAMOR)
  // ============================================================
  function renderWordleGame(item) {
    const wrap = document.createElement("div");
    modalBody.appendChild(wrap);

    if (completedGames.has(item.day)) {
      renderGameReward(wrap, item);
      return;
    }

    const secret = item.word.toUpperCase();
    const maxRows = 5;
    let currentRow = 0;
    let currentGuess = "";
    let finished = false;

    wrap.innerHTML = `
      <p class="letter-body">${escapeHtml(item.hint)}</p>
      <div class="game-box">
        <div class="wordle-grid" id="w-grid"></div>
        <p class="game-feedback" id="w-feedback" style="text-align:center; margin-bottom:10px;"></p>
        <div class="wordle-keyboard" id="w-kb"></div>
      </div>
    `;

    const gridEl = wrap.querySelector("#w-grid");
    const feedbackEl = wrap.querySelector("#w-feedback");
    const kbEl = wrap.querySelector("#w-kb");

    for (let r = 0; r < maxRows; r++) {
      const row = document.createElement("div");
      row.className = "wordle-row";
      for (let c = 0; c < 5; c++) {
        const cell = document.createElement("div");
        cell.className = "wordle-cell";
        cell.id = `wc-${r}-${c}`;
        row.appendChild(cell);
      }
      gridEl.appendChild(row);
    }

    const kbRows = [
      ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P"],
      ["A", "S", "D", "F", "G", "H", "J", "K", "L"],
      ["ENTER", "Z", "X", "C", "V", "B", "N", "M", "⌫"]
    ];

    kbRows.forEach((keys) => {
      const row = document.createElement("div");
      row.className = "kb-row";
      keys.forEach((k) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "kb-key" + (k.length > 1 ? " wide" : "");
        btn.textContent = k;
        btn.addEventListener("click", () => handleKey(k));
        row.appendChild(btn);
      });
      kbEl.appendChild(row);
    });

    function syncRow() {
      for (let c = 0; c < 5; c++) {
        const cell = wrap.querySelector(`#wc-${currentRow}-${c}`);
        const ch = currentGuess[c] || "";
        cell.textContent = ch;
        cell.classList.toggle("filled", Boolean(ch));
      }
    }

    function handleKey(k) {
      if (finished) return;
      feedbackEl.textContent = "";
      if (k === "⌫") {
        currentGuess = currentGuess.slice(0, -1);
        syncRow();
        return;
      }
      if (k === "ENTER") {
        if (currentGuess.length < 5) {
          feedbackEl.textContent = "Completá las 5 letras, princesa.";
          return;
        }
        evaluateRow();
        return;
      }
      if (currentGuess.length < 5 && /^[A-Z]$/.test(k)) {
        currentGuess += k;
        syncRow();
      }
    }

    function evaluateRow() {
      const guessArr = currentGuess.split("");
      const secretArr = secret.split("");
      const states = Array(5).fill("absent");

      for (let i = 0; i < 5; i++) {
        if (guessArr[i] === secretArr[i]) {
          states[i] = "correct";
          secretArr[i] = null;
        }
      }
      for (let i = 0; i < 5; i++) {
        if (states[i] !== "correct") {
          const idx = secretArr.indexOf(guessArr[i]);
          if (idx !== -1) {
            states[i] = "present";
            secretArr[idx] = null;
          }
        }
      }

      for (let i = 0; i < 5; i++) {
        const cell = wrap.querySelector(`#wc-${currentRow}-${i}`);
        cell.classList.add(states[i]);
      }

      if (currentGuess === secret) {
        finished = true;
        completedGames.add(item.day);
        localStorage.setItem(STORAGE_GAMES, JSON.stringify([...completedGames]));
        feedbackEl.textContent = "eso mamor, al toque";
        spawnCelebration(26);
        setTimeout(() => renderGameReward(wrap, item), 950);
        return;
      }

      currentRow++;
      currentGuess = "";
      if (currentRow >= maxRows) {
        feedbackEl.textContent = `era ${secret} jakajakaj. igual te dejo ver la foto`;
        finished = true;
        completedGames.add(item.day);
        localStorage.setItem(STORAGE_GAMES, JSON.stringify([...completedGames]));
        setTimeout(() => renderGameReward(wrap, item), 1400);
      }
    }
  }

  // ============================================================
  // DAY 25 FINALE LIVE COUNTER
  // ============================================================
  function renderFinaleCounter() {
    const box = document.createElement("div");
    box.className = "live-counter-box";
    box.innerHTML = `
      <p class="eyebrow" style="margin-bottom:4px;">Juntos desde el 14 de enero de 2025</p>
      <div class="live-counter-grid">
        <div><span class="lc-val" id="lc-d">0</span><span class="lc-lbl">días</span></div>
        <div><span class="lc-val" id="lc-h">0</span><span class="lc-lbl">horas</span></div>
        <div><span class="lc-val" id="lc-m">0</span><span class="lc-lbl">min</span></div>
        <div><span class="lc-val" id="lc-s">0</span><span class="lc-lbl">seg</span></div>
      </div>
    `;
    modalBody.appendChild(box);

    const start = new Date(cfg.relationshipStartISO).getTime();
    function tick() {
      const diff = Math.max(0, Date.now() - start);
      const d = Math.floor(diff / 86400000);
      const h = Math.floor((diff % 86400000) / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      const dEl = document.getElementById("lc-d");
      if (!dEl) return;
      dEl.textContent = String(d);
      document.getElementById("lc-h").textContent = String(h).padStart(2, "0");
      document.getElementById("lc-m").textContent = String(m).padStart(2, "0");
      document.getElementById("lc-s").textContent = String(s).padStart(2, "0");
    }
    tick();
    liveCounterInterval = setInterval(tick, 1000);
  }

  // ============================================================
  // TOAST, CALM CELEBRATION & WINTER STARLIGHT/SNOW
  // ============================================================
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2700);
  }

  function spawnCelebration(count = 18) {
    const palette = ["#dfbd7a", "#f4efe6", "#c95b6c", "#8eb89e"];
    for (let i = 0; i < count; i++) {
      const el = document.createElement("span");
      el.className = "spark-particle";
      el.innerHTML = i % 3 === 0 ? ICONS.heart : ICONS.sparkle;
      el.style.color = palette[i % palette.length];
      el.style.left = `${4 + Math.random() * 92}%`;
      el.style.animationDelay = `${Math.random() * 0.65}s`;
      el.style.animationDuration = `${2.2 + Math.random() * 1.4}s`;
      confettiLayer.appendChild(el);
      setTimeout(() => el.remove(), 3900);
    }
  }

  function initStarfield() {
    const canvas = document.getElementById("starfield");
    const ctx = canvas.getContext("2d");
    let stars = [];
    let snow = [];

    function resize() {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      const nStars = Math.min(60, Math.floor((canvas.width * canvas.height) / 17000));
      stars = Array.from({ length: nStars }, () => ({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        r: Math.random() * 1.3 + 0.35,
        a: Math.random() * 0.5 + 0.15,
        s: Math.random() * 0.007 + 0.002
      }));

      const nSnow = Math.min(28, Math.floor((canvas.width * canvas.height) / 36000));
      snow = Array.from({ length: nSnow }, () => ({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        r: Math.random() * 1.7 + 0.6,
        vy: Math.random() * 0.28 + 0.12,
        vx: (Math.random() - 0.5) * 0.15,
        a: Math.random() * 0.3 + 0.12
      }));
    }

    resize();
    window.addEventListener("resize", resize);

    let t = 0;
    function draw() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      t += 1;

      for (const st of stars) {
        const alpha = st.a * (0.55 + 0.45 * Math.sin(t * st.s + st.x));
        ctx.fillStyle = `rgba(236, 215, 174, ${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
        ctx.fill();
      }

      for (const fl of snow) {
        fl.y += fl.vy;
        fl.x += fl.vx + Math.sin(t * 0.008 + fl.y * 0.01) * 0.12;
        if (fl.y > canvas.height + 6) {
          fl.y = -6;
          fl.x = Math.random() * canvas.width;
        }
        if (fl.x < -6) fl.x = canvas.width + 6;
        if (fl.x > canvas.width + 6) fl.x = -6;

        ctx.fillStyle = `rgba(244, 239, 230, ${fl.a.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(fl.x, fl.y, fl.r, 0, Math.PI * 2);
        ctx.fill();
      }

      requestAnimationFrame(draw);
    }

    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      draw();
    }
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // ============================================================
  // PWA INSTALL BUTTON & SERVICE WORKER
  // ============================================================
  function initInstallButton() {
    const btn = document.getElementById("install-app-btn");
    if (!btn) return;

    const isStandalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;
    if (isStandalone) return;

    let deferredPrompt = null;

    if ("serviceWorker" in navigator && window.location.protocol.startsWith("http")) {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    }

    // Show button on mobile or whenever browser supports install prompt
    btn.classList.remove("hidden");

    window.addEventListener("beforeinstallprompt", (e) => {
      e.preventDefault();
      deferredPrompt = e;
      btn.classList.remove("hidden");
    });

    window.addEventListener("appinstalled", () => {
      deferredPrompt = null;
      btn.classList.add("hidden");
      showToast("¡Listo! Ya quedó guardado en tu celu");
    });

    btn.addEventListener("click", async () => {
      if (deferredPrompt) {
        deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice && choice.outcome === "accepted") {
          btn.classList.add("hidden");
        }
        deferredPrompt = null;
        return;
      }

      const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent);
      modalDayBadge.textContent = "En tu celu";
      modalDateTag.textContent = "Acceso directo";
      modalBody.innerHTML = `
        <h2 id="modal-title" class="modal-title">Guardalo en tu pantalla de inicio</h2>
        <p class="letter-p">Así lo tenés como una app más con el ícono nuestro y entrás con un toque todos los días.</p>
        ${isIOS
          ? `<ul class="reasons-list">
               <li><span class="reason-num">1</span><span>Tocá el botón <strong>Compartir</strong> (el cuadradito con la flecha hacia arriba en Safari).</span></li>
               <li><span class="reason-num">2</span><span>Bajá y tocá <strong>"Agregar a inicio"</strong>.</span></li>
               <li><span class="reason-num">3</span><span>Tocá <strong>Agregar</strong> arriba a la derecha ¡y listo!</span></li>
             </ul>`
          : `<ul class="reasons-list">
               <li><span class="reason-num">1</span><span>Abrí el menú del navegador arriba a la derecha (los <strong>3 puntitos ⋮</strong>).</span></li>
               <li><span class="reason-num">2</span><span>Tocá <strong>"Instalar aplicación"</strong> o <strong>"Agregar a la pantalla principal"</strong>.</span></li>
               <li><span class="reason-num">3</span><span>Confirmá ¡y te queda el ícono en el celu!</span></li>
             </ul>`
        }
      `;
      modalBackdrop.classList.remove("hidden");
      document.body.style.overflow = "hidden";
    });
  }

  // Boot
  initStarfield();
  initInstallButton();
  initGate();
})();
