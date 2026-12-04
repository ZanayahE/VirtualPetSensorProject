(function (ns) {
  const {
    PET_CATALOG,
    ACCESSORY_CATALOG,
    EMOTION_STATES,
    EMOTION_META,
    getPetById,
    getPetAssetUrl,
    getAccessoryById,
    getTreatsForSpecies,
    EmotionEngine,
    Esp32SerialBridge,
  } = ns;

  const STORAGE_KEY = 'myvirtualpet_prefs_v1';
  const SENSOR_TIMEOUT_MS = 3000;
  const HEARTBEAT_INTERVAL_MS = 1000;
  const ERROR_MESSAGE = 'Connection Lost - Unable to receive sensor data.';

  // ---------------------------------------------------------
  // State & Persistence (localStorage)
  // ---------------------------------------------------------
  function loadPrefs() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const treatsFed = typeof parsed.treatsFed === 'number' && parsed.treatsFed >= 0 ? parsed.treatsFed : 0;
        let pet = getPetById(parsed.petId);
        if (pet.unlockAtTreats && treatsFed < pet.unlockAtTreats) {
          pet = PET_CATALOG[0];
        }
        const acc = getAccessoryById(parsed.accessoryId);
        return {
          petId: pet.id,
          accessoryId: acc.id,
          petName:
            typeof parsed.petName === 'string' && parsed.petName.trim()
              ? parsed.petName.trim()
              : pet.defaultName,
          treatsFed,
          trailHidden: Boolean(parsed.trailHidden),
          unicornUnlockCelebrated: Boolean(parsed.unicornUnlockCelebrated),
        };
      }
    } catch {
      // fallback to defaults
    }
    return {
      petId: PET_CATALOG[0].id,
      accessoryId: 'none',
      petName: PET_CATALOG[0].defaultName,
      treatsFed: 0,
      trailHidden: false,
      unicornUnlockCelebrated: false,
    };
  }

  function savePrefs(prefs) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // ignore storage quota issues
    }
  }

  const prefs = loadPrefs();
  const engine = new EmotionEngine({ hysteresisCm: 2.5, emaAlpha: 0.35, windowSize: 5 });

  let previewState = EMOTION_STATES.HAPPY;
  let isEspConnected = false;
  let isDisconnectedError = false;
  let isSimulatedError = false;
  let isFeedingCooldown = false;
  let lastValidResult = null;
  const MAX_TRAIL_ITEMS = 5;
  const trailEntries = [];
  let lastTrailKey = '';
  let watchdogTimer = null;
  let heartbeatTimer = null;
  let toastTimer = null;

  // ---------------------------------------------------------
  // DOM Elements
  // ---------------------------------------------------------
  const els = {
    petNameDisplay: document.getElementById('petNameDisplay'),
    moodLabel: document.getElementById('moodLabel'),
    moodDot: document.getElementById('moodDot'),
    heartsRow: document.getElementById('heartsRow'),
    happinessCaption: document.getElementById('happinessCaption'),
    speechText: document.getElementById('speechText'),
    sprites: Array.from(document.querySelectorAll('.pet-sprite')),
    hwLedDot: document.getElementById('hwLedDot'),
    hwLedText: document.getElementById('hwLedText'),
    hwBuzzerIcon: document.getElementById('hwBuzzerIcon'),
    hwBuzzerText: document.getElementById('hwBuzzerText'),
    distanceText: document.getElementById('distanceText'),
    connectBtn: document.getElementById('connectBtn'),
    connectBtnText: document.getElementById('connectBtnText'),
    espStatusDot: document.getElementById('espStatusDot'),
    customizeBtn: document.getElementById('customizeBtn'),
    quickRenameBtn: document.getElementById('quickRenameBtn'),
    simModeLabel: document.getElementById('simModeLabel'),
    toggleSimBtn: document.getElementById('toggleSimBtn'),
    simBody: document.getElementById('simBody'),
    simSlider: document.getElementById('simSlider'),
    presetBtns: Array.from(document.querySelectorAll('.preset-btn')),
    customModal: document.getElementById('customModal'),
    closeModalBtn: document.getElementById('closeModalBtn'),
    doneModalBtn: document.getElementById('doneModalBtn'),
    previewStage: document.getElementById('previewStage'),
    previewImg: document.getElementById('previewImg'),
    previewAccessoryImg: document.getElementById('previewAccessoryImg'),
    previewName: document.getElementById('previewName'),
    previewTagline: document.getElementById('previewTagline'),
    previewEmotionBtns: Array.from(document.querySelectorAll('[data-preview-state]')),
    petNameInput: document.getElementById('petNameInput'),
    resetNameBtn: document.getElementById('resetNameBtn'),
    accessoryGrid: document.getElementById('accessoryGrid'),
    petGrid: document.getElementById('petGrid'),
    petAccessoryImg: document.getElementById('petAccessoryImg'),
    toast: document.getElementById('toast'),
    errorBanner: document.getElementById('errorBanner'),
    reconnectBtn: document.getElementById('reconnectBtn'),
    simErrorBtn: document.getElementById('simErrorBtn'),
    petStage: document.getElementById('petStage'),
    feedTreatBtn: document.getElementById('feedTreatBtn'),
    treatBtnIcon: document.getElementById('treatBtnIcon'),
    treatBtnLabel: document.getElementById('treatBtnLabel'),
    treatCountText: document.getElementById('treatCountText'),
    flyingTreat: document.getElementById('flyingTreat'),
    treatBurst: document.getElementById('treatBurst'),
    historyTrail: document.getElementById('historyTrail'),
    trailList: document.getElementById('trailList'),
    clearTrailBtn: document.getElementById('clearTrailBtn'),
    closeTrailBtn: document.getElementById('closeTrailBtn'),
    openTrailBtn: document.getElementById('openTrailBtn'),
    particles: Array.from(document.querySelectorAll('.particle')),
    confettiLayer: document.getElementById('confettiLayer'),
    unlockModal: document.getElementById('unlockModal'),
    equipUnicornBtn: document.getElementById('equipUnicornBtn'),
    closeUnlockBtn: document.getElementById('closeUnlockBtn'),
  };

  // ---------------------------------------------------------
  // Hearts Builder (5 sculpted SVG hearts)
  // ---------------------------------------------------------
  function initHearts() {
    els.heartsRow.innerHTML = '';
    for (let i = 0; i < 5; i++) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.classList.add('heart-svg');
      svg.innerHTML =
        '<path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>';
      els.heartsRow.appendChild(svg);
    }
  }

  function renderHearts(filledCount, happinessPct) {
    const svgs = els.heartsRow.querySelectorAll('.heart-svg');
    svgs.forEach((svg, idx) => {
      svg.classList.toggle('filled', idx < filledCount);
    });
    els.heartsRow.setAttribute('aria-label', `${filledCount} out of 5 hearts`);
    els.happinessCaption.textContent =
      filledCount === 5
        ? `Peak Happiness • ${happinessPct}%`
        : filledCount >= 3
        ? `Feeling Happy • ${happinessPct}%`
        : filledCount === 2
        ? `Awake & Curious • ${happinessPct}%`
        : `Resting Peacefully`;
  }

  // ---------------------------------------------------------
  // Pet Asset Loading (reads exclusively from pets-config.js)
  // ---------------------------------------------------------
  function isPetUnlocked(pet) {
    return !pet.unlockAtTreats || (prefs.treatsFed || 0) >= pet.unlockAtTreats;
  }

  function loadPetArtwork(petId) {
    const pet = getPetById(petId);
    document.body.dataset.species = pet.species;
    document.body.dataset.pet = pet.id;

    // Swap ambient celebration emojis for Unicorn vs Puppy/Cat
    const emojiSet =
      pet.species === 'Unicorn'
        ? ['🌈', '✨', '🦄', '💫', '🌟']
        : ['💛', '✨', '💚', '⭐', '💖'];
    els.particles.forEach((span, idx) => {
      span.textContent = emojiSet[idx % emojiSet.length];
    });

    els.sprites.forEach((img) => {
      const state = img.dataset.state;
      img.src = getPetAssetUrl(petId, state);
      img.alt = `${prefs.petName} — ${EMOTION_META[state]?.label || state}`;
    });

    const acc = getAccessoryById(prefs.accessoryId);
    if (els.petAccessoryImg) {
      if (acc.asset) {
        els.petAccessoryImg.src = acc.asset;
        els.petAccessoryImg.alt = acc.name;
        els.petAccessoryImg.hidden = false;
      } else {
        els.petAccessoryImg.hidden = true;
      }
    }
  }

  function applyPetIdentity() {
    els.petNameDisplay.textContent = prefs.petName;
    loadPetArtwork(prefs.petId);
    renderModalPreview();
    renderAccessoryGrid();
    renderPetGrid();
    // Refresh speech bubble & buzzer label for the new pet's species (e.g. Puppy vs Cat)
    if (lastValidResult && !isDisconnectedError) {
      applyEmotionResult(lastValidResult, { fromSensor: isEspConnected, forceSpeech: true });
    }
  }

  // ---------------------------------------------------------
  // Render Emotion State & Hardware Indicators
  // ---------------------------------------------------------
  function getSpeciesMeta(state) {
    const base = EMOTION_META[state];
    const pet = getPetById(prefs.petId);
    const override = base.speciesCopy?.[pet.species];
    return override ? { ...base, ...override } : base;
  }

  // ---------------------------------------------------------
  // Live Distance History Trail
  // ---------------------------------------------------------
  function getPetEmoji(state) {
    const pet = getPetById(prefs.petId);
    if (pet.species === 'Unicorn') return '🦄';
    if (pet.species === 'Cat') {
      return state === EMOTION_STATES.EXCITED ? '😼' : '🐱';
    }
    return '🐶';
  }

  function pushTrail(text, cmTag = '', dedupeKey = text) {
    if (!els.trailList) return;
    if (dedupeKey && dedupeKey === lastTrailKey) return;
    lastTrailKey = dedupeKey;

    trailEntries.push({ text, cmTag });
    if (trailEntries.length > MAX_TRAIL_ITEMS) {
      trailEntries.shift();
    }
    renderTrail();
  }

  function renderTrail() {
    if (!els.trailList) return;
    els.trailList.innerHTML = '';
    const total = trailEntries.length;
    trailEntries.forEach((entry, idx) => {
      const age = total - 1 - idx; // 0 = newest (bottom), higher = older (top)
      const li = document.createElement('li');
      li.className = `trail-item age-${Math.min(age, 4)}`;
      li.innerHTML = `
        <span>${entry.text}</span>
        ${entry.cmTag ? `<span class="trail-cm">${entry.cmTag}</span>` : ''}
      `;
      els.trailList.appendChild(li);
    });
  }

  function recordEmotionTrail(result) {
    const state = result.state;
    const cm = Math.round(result.smoothedCm);
    const cmLabel = cm >= 80 ? '>50 cm' : `${cm} cm`;
    const petIcon = getPetEmoji(state);

    if (result.direction === 'leaving') {
      if (state === EMOTION_STATES.SLEEPING) {
        pushTrail('👋 visitor left', '', 'left');
        pushTrail(`💤 ${prefs.petName} sleeping`, cmLabel, 'state:sleeping');
      } else if (state === EMOTION_STATES.WAKING) {
        pushTrail('👤 stepping back...', cmLabel, 'back:waking');
      } else if (state === EMOTION_STATES.HAPPY) {
        pushTrail('👤 moving back a bit', cmLabel, 'back:happy');
      }
      return;
    }

    // Approaching / initial states
    if (state === EMOTION_STATES.SLEEPING) {
      pushTrail(`💤 ${prefs.petName} sleeping`, cmLabel, 'state:sleeping');
    } else if (state === EMOTION_STATES.WAKING) {
      pushTrail('👤 approaching...', cmLabel, 'approach:waking');
      pushTrail(`${petIcon} ${prefs.petName} is awake!`, '', 'state:waking');
    } else if (state === EMOTION_STATES.HAPPY) {
      pushTrail('👤 getting closer!', cmLabel, 'approach:happy');
      pushTrail(`${petIcon} HAPPY!`, '', 'state:happy');
    } else if (state === EMOTION_STATES.EXCITED) {
      pushTrail('👤 very close!', cmLabel, 'approach:excited');
      pushTrail(`${petIcon} SUPER EXCITED!`, '', 'state:excited');
    }
  }

  function applyTrailVisibility() {
    if (!els.historyTrail || !els.openTrailBtn) return;
    els.historyTrail.hidden = Boolean(prefs.trailHidden);
    els.openTrailBtn.hidden = !prefs.trailHidden;
  }

  els.closeTrailBtn?.addEventListener('click', () => {
    prefs.trailHidden = true;
    savePrefs(prefs);
    applyTrailVisibility();
  });

  els.openTrailBtn?.addEventListener('click', () => {
    prefs.trailHidden = false;
    savePrefs(prefs);
    applyTrailVisibility();
  });

  els.clearTrailBtn?.addEventListener('click', () => {
    trailEntries.length = 0;
    lastTrailKey = '';
    if (lastValidResult && !isDisconnectedError) {
      recordEmotionTrail(lastValidResult);
    } else {
      renderTrail();
    }
  });

  // ---------------------------------------------------------
  // Peak Happiness Reward Treat Logic
  // ---------------------------------------------------------
  function launchConfetti() {
    if (!els.confettiLayer) return;
    els.confettiLayer.innerHTML = '';
    const colors = ['#f472b6', '#a855f7', '#fbbf24', '#38bdf8', '#34d399', '#fb7185'];
    for (let i = 0; i < 80; i++) {
      const piece = document.createElement('span');
      piece.className = 'confetti-piece';
      piece.style.left = `${Math.random() * 100}%`;
      piece.style.background = colors[i % colors.length];
      piece.style.setProperty('--dur', `${2.2 + Math.random() * 1.6}s`);
      piece.style.setProperty('--delay', `${Math.random() * 0.55}s`);
      piece.style.setProperty('--drift', `${(Math.random() - 0.5) * 220}px`);
      piece.style.setProperty('--spin', `${360 + Math.round(Math.random() * 720)}deg`);
      els.confettiLayer.appendChild(piece);
    }
    setTimeout(() => {
      if (els.confettiLayer) els.confettiLayer.innerHTML = '';
    }, 4500);
  }

  function openUnlockCelebration() {
    launchConfetti();
    if (els.unlockModal) {
      els.unlockModal.hidden = false;
    }
    pushTrail('🦄 STARLIGHT UNLOCKED!', '10 🎁', `unlock:${Date.now()}`);
  }

  function closeUnlockCelebration() {
    if (els.unlockModal) {
      els.unlockModal.hidden = true;
    }
  }

  els.closeUnlockBtn?.addEventListener('click', closeUnlockCelebration);
  els.unlockModal?.addEventListener('click', (e) => {
    if (e.target === els.unlockModal) closeUnlockCelebration();
  });

  els.equipUnicornBtn?.addEventListener('click', () => {
    const prevPet = getPetById(prefs.petId);
    const unicorn = getPetById('starlight');
    prefs.petId = unicorn.id;
    if (!prefs.petName || prefs.petName === prevPet.defaultName) {
      prefs.petName = unicorn.defaultName;
    }
    savePrefs(prefs);
    applyPetIdentity();
    closeUnlockCelebration();
    launchConfetti();
    showToast('🦄 Starlight the Unicorn is now your active pet!');
  });

  function renderTreatCounter() {
    const n = prefs.treatsFed || 0;
    const unicorn = getPetById('starlight');
    if (unicorn.unlockAtTreats && n < unicorn.unlockAtTreats) {
      els.treatCountText.textContent = `${n} / ${unicorn.unlockAtTreats} treats 🦄`;
    } else {
      els.treatCountText.textContent = n === 1 ? '1 treat' : `${n} treats`;
    }
  }

  function updateTreatButtonState() {
    if (!els.feedTreatBtn) return;

    if (isDisconnectedError) {
      els.feedTreatBtn.disabled = true;
      els.feedTreatBtn.classList.remove('unlocked', 'cooldown');
      els.treatBtnIcon.textContent = '🔒';
      els.treatBtnLabel.textContent = 'Sensor Disconnected';
      return;
    }

    if (isFeedingCooldown) {
      els.feedTreatBtn.disabled = true;
      els.feedTreatBtn.classList.remove('unlocked');
      els.feedTreatBtn.classList.add('cooldown');
      els.treatBtnIcon.textContent = '😋';
      els.treatBtnLabel.textContent = 'Yum! Munching treat...';
      return;
    }

    const isPeak = lastValidResult?.state === EMOTION_STATES.EXCITED;
    els.feedTreatBtn.classList.remove('cooldown');

    if (isPeak) {
      els.feedTreatBtn.disabled = false;
      els.feedTreatBtn.classList.add('unlocked');
      els.treatBtnIcon.textContent = '🎁';
      els.treatBtnLabel.textContent = 'Feed Mystery Reward!';
    } else {
      els.feedTreatBtn.disabled = true;
      els.feedTreatBtn.classList.remove('unlocked');
      els.treatBtnIcon.textContent = '🔒';
      els.treatBtnLabel.textContent = 'Reach 5 ❤️ to Feed Treat';
    }
  }

  function feedRewardTreat() {
    if (isDisconnectedError || isFeedingCooldown) return;
    if (lastValidResult?.state !== EMOTION_STATES.EXCITED) return;

    const pet = getPetById(prefs.petId);
    const pool = getTreatsForSpecies(pet.species);
    const treat = pool[Math.floor(Math.random() * pool.length)];

    isFeedingCooldown = true;
    prefs.treatsFed = (prefs.treatsFed || 0) + 1;
    const justUnlockedUnicorn =
      !prefs.unicornUnlockCelebrated && prefs.treatsFed >= (getPetById('starlight').unlockAtTreats || 10);
    if (justUnlockedUnicorn) {
      prefs.unicornUnlockCelebrated = true;
    }
    savePrefs(prefs);
    renderTreatCounter();
    renderPetGrid();
    updateTreatButtonState();

    // Toss the mystery treat up to the pet
    els.flyingTreat.textContent = treat.emoji;
    els.flyingTreat.classList.remove('toss');
    void els.flyingTreat.offsetWidth;
    els.flyingTreat.classList.add('toss');

    // Tell ESP32 to play a happy reward chime if connected
    if (serialBridge.connected) {
      serialBridge.send('TREAT\n');
    }

    // Trigger munch + celebration burst when treat arrives
    setTimeout(() => {
      els.petStage.classList.add('munching');
      els.treatBurst.textContent = `😋 ${treat.emoji} 💖 ✨`;
      els.treatBurst.classList.remove('pop');
      void els.treatBurst.offsetWidth;
      els.treatBurst.classList.add('pop');
      els.speechText.textContent = treat.reaction;
      pushTrail(`${treat.emoji} fed ${treat.name}!`, '❤️ MAX', `treat:${Date.now()}`);
      if (justUnlockedUnicorn) {
        setTimeout(() => openUnlockCelebration(), 450);
      } else {
        showToast(`🎁 Fed ${prefs.petName} a ${treat.name}!`);
      }
    }, 450);

    setTimeout(() => {
      els.petStage.classList.remove('munching');
      isFeedingCooldown = false;
      updateTreatButtonState();
    }, 2200);
  }

  els.feedTreatBtn?.addEventListener('click', feedRewardTreat);

  function applyEmotionResult(result, { fromSensor = false, forceSpeech = false } = {}) {
    const state = result.state;
    const meta = getSpeciesMeta(state);

    document.body.dataset.emotion = state;
    els.moodLabel.textContent = meta.label;
    els.moodDot.style.background = meta.ledColor;

    els.sprites.forEach((img) => {
      img.classList.toggle('active', img.dataset.state === state);
    });

    renderHearts(result.hearts, result.happinessPct);

    if (result.changed || forceSpeech) {
      if (result.direction === 'leaving' && meta.leavingMessage) {
        els.speechText.textContent = meta.leavingMessage;
      } else {
        const list = meta.messages;
        els.speechText.textContent = list[Math.floor(Math.random() * list.length)];
      }
    }

    els.hwLedText.textContent = meta.ledLabel;
    els.hwLedDot.style.background = meta.ledColor;
    els.hwLedDot.style.boxShadow = `0 0 10px ${meta.ledColor}`;
    els.hwLedDot.classList.toggle('flash-slow', state === EMOTION_STATES.HAPPY);
    els.hwLedDot.classList.toggle('flash-fast', state === EMOTION_STATES.EXCITED);

    els.hwBuzzerText.textContent = meta.buzzerLabel;
    els.hwBuzzerIcon.textContent =
      state === EMOTION_STATES.EXCITED ? '🔊' : state === EMOTION_STATES.HAPPY ? '🔉' : '🔇';

    if (fromSensor) {
      els.distanceText.textContent =
        result.smoothedCm >= 80 ? 'Far (> 50 cm)' : `${result.smoothedCm.toFixed(1)} cm (Live)`;
    } else {
      els.distanceText.textContent = `${Math.round(result.smoothedCm)} cm (Preview)`;
    }

    els.presetBtns.forEach((btn) => {
      const cm = Number(btn.dataset.cm);
      const match =
        (state === EMOTION_STATES.SLEEPING && cm > 50) ||
        (state === EMOTION_STATES.WAKING && cm >= 40 && cm <= 50) ||
        (state === EMOTION_STATES.HAPPY && cm >= 20 && cm < 40) ||
        (state === EMOTION_STATES.EXCITED && cm < 20);
      btn.classList.toggle('active', match);
    });

    if (result.changed) {
      recordEmotionTrail(result);
    }

    updateTreatButtonState();
  }

  // ---------------------------------------------------------
  // Disconnected / Error State Management (3-second timeout)
  // ---------------------------------------------------------
  function clearWatchdog() {
    if (watchdogTimer) {
      clearTimeout(watchdogTimer);
      watchdogTimer = null;
    }
  }

  function resetWatchdog() {
    clearWatchdog();
    if (!isEspConnected) return;
    watchdogTimer = setTimeout(() => {
      enterDisconnectedState({ showReconnect: !serialBridge.connected });
    }, SENSOR_TIMEOUT_MS);
  }

  function startHeartbeat() {
    stopHeartbeat();
    serialBridge.send('PING\n');
    heartbeatTimer = setInterval(() => {
      if (serialBridge.connected && !isDisconnectedError) {
        serialBridge.send('PING\n');
      }
    }, HEARTBEAT_INTERVAL_MS);
  }

  function stopHeartbeat() {
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
  }

  function enterDisconnectedState({ showReconnect = false } = {}) {
    isDisconnectedError = true;
    document.body.dataset.error = 'disconnected';
    els.errorBanner.hidden = false;
    els.reconnectBtn.hidden = !showReconnect;

    els.moodLabel.textContent = 'Disconnected';
    els.moodDot.style.background = '#ef4444';
    els.speechText.textContent = ERROR_MESSAGE;
    els.happinessCaption.textContent = 'Sensor signal lost';

    els.hwLedText.textContent = 'Red LED (Error)';
    els.hwLedDot.style.background = '#ef4444';
    els.hwLedDot.style.boxShadow = '0 0 10px #ef4444';
    els.hwLedDot.classList.remove('flash-slow', 'flash-fast');

    els.hwBuzzerText.textContent = 'Buzzer Stopped';
    els.hwBuzzerIcon.textContent = '🔇';
    els.distanceText.textContent = 'No sensor data';

    els.espStatusDot.className = 'status-dot error';
    els.simErrorBtn?.classList.add('active');
    pushTrail('⚠️ connection lost!', '', 'error:disconnected');
    updateTreatButtonState();

    // Tell ESP32 to switch LED to red and silence buzzer if link is still writable
    if (serialBridge.connected) {
      serialBridge.send('ERR\n');
    }
  }

  function exitDisconnectedState() {
    isSimulatedError = false;
    if (!isDisconnectedError) return;
    isDisconnectedError = false;
    delete document.body.dataset.error;
    els.errorBanner.hidden = true;
    els.reconnectBtn.hidden = true;
    els.simErrorBtn?.classList.remove('active');

    if (isEspConnected) {
      els.espStatusDot.className = 'status-dot connected';
      serialBridge.send('PING\n');
      pushTrail('✅ sensor reconnected!', '', 'status:reconnected');
    } else {
      els.espStatusDot.className = 'status-dot';
    }
    updateTreatButtonState();
  }

  // ---------------------------------------------------------
  // ESP32 Serial Bridge (independent of pet customization)
  // ---------------------------------------------------------
  const serialBridge = new Esp32SerialBridge({
    onData({ cm, state }) {
      // While the user is testing the error state manually, ignore incoming packets
      if (isSimulatedError) return;

      const wasError = isDisconnectedError;
      if (wasError) {
        exitDisconnectedState();
        showToast('Sensor data restored!');
      }
      resetWatchdog();

      const result = engine.update(cm, state);
      lastValidResult = result;
      applyEmotionResult(result, { fromSensor: true, forceSpeech: wasError });
      if (result.smoothedCm !== null) {
        els.simSlider.value = String(Math.max(5, Math.min(80, Math.round(result.smoothedCm))));
      }
    },
    onStatus(status, message, meta = {}) {
      isEspConnected = status === 'connected';
      els.connectBtnText.textContent =
        status === 'connected'
          ? 'Disconnect ESP32'
          : status === 'connecting'
          ? 'Connecting...'
          : 'Connect ESP32';
      els.simModeLabel.textContent = isEspConnected
        ? 'Live ESP32 Sensor Active'
        : 'Interactive Preview Mode';

      if (status === 'connected') {
        exitDisconnectedState();
        els.espStatusDot.className = 'status-dot connected';
        startHeartbeat();
        resetWatchdog();
      } else if (status === 'error' || meta.unexpected) {
        stopHeartbeat();
        clearWatchdog();
        enterDisconnectedState({ showReconnect: true });
      } else if (status === 'disconnected') {
        stopHeartbeat();
        clearWatchdog();
        exitDisconnectedState();
        els.espStatusDot.className = 'status-dot';
        if (lastValidResult) {
          applyEmotionResult(lastValidResult, { fromSensor: false, forceSpeech: true });
        }
      } else {
        els.espStatusDot.className = `status-dot ${status}`;
      }

      showToast(message);
    },
  });

  async function handleConnectClick() {
    if (serialBridge.connected) {
      await serialBridge.disconnect('ESP32 disconnected', false);
      return;
    }
    try {
      await serialBridge.connect();
    } catch (err) {
      if (err?.name !== 'NotFoundError') {
        showToast(err?.message || 'Could not connect to ESP32. Close Serial Monitor first.');
      }
      if (!isDisconnectedError) {
        els.espStatusDot.className = 'status-dot';
      }
      els.connectBtnText.textContent = 'Connect ESP32';
    }
  }

  els.connectBtn.addEventListener('click', handleConnectClick);
  els.reconnectBtn?.addEventListener('click', handleConnectClick);

  // ---------------------------------------------------------
  // Interactive Preview Controls
  // ---------------------------------------------------------
  els.toggleSimBtn.addEventListener('click', () => {
    const nowHidden = !els.simBody.hidden;
    els.simBody.hidden = nowHidden;
    els.toggleSimBtn.textContent = nowHidden ? 'Show Controls' : 'Hide Controls';
  });

  els.simSlider.addEventListener('input', (e) => {
    if (isEspConnected) return;
    exitDisconnectedState();
    const cm = Number(e.target.value);
    const result = engine.setSimulatedDistance(cm);
    lastValidResult = result;
    applyEmotionResult(result, { fromSensor: false, forceSpeech: true });
  });

  els.presetBtns.forEach((btn) => {
    if (btn === els.simErrorBtn) return;
    btn.addEventListener('click', () => {
      if (isEspConnected) {
        showToast('Disconnect ESP32 to use preview buttons');
        return;
      }
      exitDisconnectedState();
      const cm = Number(btn.dataset.cm);
      els.simSlider.value = String(cm);
      const result = engine.setSimulatedDistance(cm);
      lastValidResult = result;
      applyEmotionResult(result, { fromSensor: false, forceSpeech: true });
    });
  });

  els.simErrorBtn?.addEventListener('click', () => {
    if (isDisconnectedError) {
      isSimulatedError = false;
      exitDisconnectedState();
      if (isEspConnected) {
        resetWatchdog();
      }
      if (lastValidResult) {
        applyEmotionResult(lastValidResult, { fromSensor: isEspConnected, forceSpeech: true });
      }
    } else {
      isSimulatedError = true;
      clearWatchdog();
      enterDisconnectedState({ showReconnect: false });
    }
  });

  // ---------------------------------------------------------
  // Customization Modal
  // ---------------------------------------------------------
  function renderAccessoryGrid() {
    if (!els.accessoryGrid) return;
    els.accessoryGrid.innerHTML = '';

    for (const acc of ACCESSORY_CATALOG) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `acc-card ${acc.id === prefs.accessoryId ? 'selected' : ''}`;
      card.innerHTML = `
        <div class="acc-thumb">
          ${acc.asset ? `<img src="${acc.asset}" alt="${acc.name}" />` : `<span>${acc.icon}</span>`}
        </div>
        <span class="acc-name">${acc.name}</span>
      `;
      card.addEventListener('click', () => {
        prefs.accessoryId = acc.id;
        savePrefs(prefs);
        applyPetIdentity();
      });
      els.accessoryGrid.appendChild(card);
    }
  }

  function renderPetGrid() {
    els.petGrid.innerHTML = '';

    // Group pets automatically by category (e.g. Puppies, Cats, ...)
    const groups = new Map();
    for (const pet of PET_CATALOG) {
      const key = pet.category || pet.species || 'Pets';
      if (!groups.has(key)) {
        groups.set(key, { icon: pet.categoryIcon || '🐾', pets: [] });
      }
      groups.get(key).pets.push(pet);
    }

    for (const [categoryName, group] of groups.entries()) {
      const section = document.createElement('div');
      section.className = 'pet-category-section';

      const heading = document.createElement('div');
      heading.className = 'pet-category-title';
      heading.textContent = `${group.icon} ${categoryName}`;
      section.appendChild(heading);

      const grid = document.createElement('div');
      grid.className = 'pet-category-grid';

      for (const pet of group.pets) {
        const unlocked = isPetUnlocked(pet);
        const card = document.createElement('button');
        card.type = 'button';
        card.className = `pet-card ${pet.id === prefs.petId ? 'selected' : ''} ${unlocked ? '' : 'locked'}`;
        if (unlocked) {
          card.innerHTML = `
            <img src="${getPetAssetUrl(pet.id, EMOTION_STATES.HAPPY)}" alt="${pet.defaultName}" />
            <span class="pet-card-name">${pet.defaultName}</span>
            <span class="pet-card-species">${pet.species}</span>
          `;
          card.addEventListener('click', () => {
            const prevPet = getPetById(prefs.petId);
            prefs.petId = pet.id;
            if (!prefs.petName || prefs.petName === prevPet.defaultName) {
              prefs.petName = pet.defaultName;
              els.petNameInput.value = prefs.petName;
            }
            savePrefs(prefs);
            applyPetIdentity();
          });
        } else {
          const fed = prefs.treatsFed || 0;
          const needed = Math.max(0, pet.unlockAtTreats - fed);
          card.innerHTML = `
            <img src="${getPetAssetUrl(pet.id, EMOTION_STATES.HAPPY)}" alt="Mystery locked pet" />
            <span class="pet-card-name">🔒 ???</span>
            <span class="pet-lock-pill">${fed} / ${pet.unlockAtTreats} treats</span>
          `;
          card.addEventListener('click', () => {
            showToast(`🔒 Feed ${needed} more Peak Happiness treat${needed === 1 ? '' : 's'} to unlock this mythical pet!`);
          });
        }
        grid.appendChild(card);
      }

      section.appendChild(grid);
      els.petGrid.appendChild(section);
    }
  }

  function renderModalPreview() {
    const pet = getPetById(prefs.petId);
    const acc = getAccessoryById(prefs.accessoryId);

    els.previewImg.src = getPetAssetUrl(pet.id, previewState);
    if (els.previewStage) {
      els.previewStage.dataset.previewEmotion = previewState;
      els.previewStage.dataset.previewSpecies = pet.species;
      els.previewStage.dataset.previewPet = pet.id;
    }
    if (els.previewAccessoryImg) {
      if (acc.asset) {
        els.previewAccessoryImg.src = acc.asset;
        els.previewAccessoryImg.hidden = false;
      } else {
        els.previewAccessoryImg.hidden = true;
      }
    }

    els.previewName.textContent = prefs.petName;
    els.previewTagline.textContent = pet.tagline;
    els.previewEmotionBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.previewState === previewState);
    });
  }

  function openModal(focusName = false) {
    els.petNameInput.value = prefs.petName;
    renderAccessoryGrid();
    renderPetGrid();
    renderModalPreview();
    els.customModal.hidden = false;
    if (focusName) {
      setTimeout(() => {
        els.petNameInput.focus();
        els.petNameInput.select();
      }, 30);
    }
  }

  function closeModal() {
    els.customModal.hidden = true;
  }

  els.customizeBtn.addEventListener('click', () => openModal(false));
  els.quickRenameBtn.addEventListener('click', () => openModal(true));
  els.closeModalBtn.addEventListener('click', closeModal);
  els.doneModalBtn.addEventListener('click', closeModal);
  els.customModal.addEventListener('click', (e) => {
    if (e.target === els.customModal) closeModal();
  });

  els.petNameInput.addEventListener('input', (e) => {
    const pet = getPetById(prefs.petId);
    const val = e.target.value.trim();
    prefs.petName = val || pet.defaultName;
    savePrefs(prefs);
    els.petNameDisplay.textContent = prefs.petName;
    els.previewName.textContent = prefs.petName;
  });

  els.resetNameBtn.addEventListener('click', () => {
    const pet = getPetById(prefs.petId);
    prefs.petName = pet.defaultName;
    els.petNameInput.value = prefs.petName;
    savePrefs(prefs);
    els.petNameDisplay.textContent = prefs.petName;
    els.previewName.textContent = prefs.petName;
  });

  els.previewEmotionBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      previewState = btn.dataset.previewState;
      renderModalPreview();
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !els.customModal.hidden) closeModal();
  });

  // ---------------------------------------------------------
  // Toast helper
  // ---------------------------------------------------------
  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.hidden = true;
    }, 4000);
  }

  // ---------------------------------------------------------
  // Boot
  // ---------------------------------------------------------
  initHearts();
  renderTreatCounter();
  applyTrailVisibility();
  applyPetIdentity();
  const initialResult = engine.setSimulatedDistance(65);
  lastValidResult = initialResult;
  applyEmotionResult(initialResult, { fromSensor: false });
  recordEmotionTrail(initialResult);
})(window.MyVirtualPet);
