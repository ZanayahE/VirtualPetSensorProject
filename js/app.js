(function (ns) {
  const {
    PET_CATALOG,
    EMOTION_STATES,
    EMOTION_META,
    getPetById,
    getPetAssetUrl,
    EmotionEngine,
    Esp32SerialBridge,
  } = ns;

  const STORAGE_KEY = 'pawpulse_pet_prefs_v1';

  // ---------------------------------------------------------
  // State & Persistence (localStorage)
  // ---------------------------------------------------------
  function loadPrefs() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const pet = getPetById(parsed.petId);
        return {
          petId: pet.id,
          petName:
            typeof parsed.petName === 'string' && parsed.petName.trim()
              ? parsed.petName.trim()
              : pet.defaultName,
        };
      }
    } catch {
      // fallback to defaults
    }
    return { petId: PET_CATALOG[0].id, petName: PET_CATALOG[0].defaultName };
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
    previewImg: document.getElementById('previewImg'),
    previewName: document.getElementById('previewName'),
    previewTagline: document.getElementById('previewTagline'),
    previewEmotionBtns: Array.from(document.querySelectorAll('[data-preview-state]')),
    petNameInput: document.getElementById('petNameInput'),
    resetNameBtn: document.getElementById('resetNameBtn'),
    petGrid: document.getElementById('petGrid'),
    toast: document.getElementById('toast'),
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
        ? `Curious & Waking • ${happinessPct}%`
        : `Resting Peacefully`;
  }

  // ---------------------------------------------------------
  // Pet Asset Loading (reads exclusively from pets-config.js)
  // ---------------------------------------------------------
  function loadPetArtwork(petId) {
    els.sprites.forEach((img) => {
      const state = img.dataset.state;
      img.src = getPetAssetUrl(petId, state);
      img.alt = `${prefs.petName} — ${EMOTION_META[state]?.label || state}`;
    });
  }

  function applyPetIdentity() {
    els.petNameDisplay.textContent = prefs.petName;
    loadPetArtwork(prefs.petId);
    renderModalPreview();
    renderPetGrid();
  }

  // ---------------------------------------------------------
  // Render Emotion State & Hardware Indicators
  // ---------------------------------------------------------
  function applyEmotionResult(result, { fromSensor = false } = {}) {
    const state = result.state;
    const meta = EMOTION_META[state];

    document.body.dataset.emotion = state;
    els.moodLabel.textContent = meta.label;
    els.moodDot.style.background = meta.ledColor;

    els.sprites.forEach((img) => {
      img.classList.toggle('active', img.dataset.state === state);
    });

    renderHearts(result.hearts, result.happinessPct);

    if (result.changed) {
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
  }

  // ---------------------------------------------------------
  // ESP32 Serial Bridge (independent of pet customization)
  // ---------------------------------------------------------
  const serialBridge = new Esp32SerialBridge({
    onData({ cm, state }) {
      const result = engine.update(cm, state);
      applyEmotionResult(result, { fromSensor: true });
      if (result.smoothedCm !== null) {
        els.simSlider.value = String(Math.max(5, Math.min(80, Math.round(result.smoothedCm))));
      }
    },
    onStatus(status, message) {
      isEspConnected = status === 'connected';
      els.espStatusDot.className = `status-dot ${status}`;
      els.connectBtnText.textContent =
        status === 'connected'
          ? 'Disconnect ESP32'
          : status === 'connecting'
          ? 'Connecting...'
          : 'Connect ESP32';
      els.simModeLabel.textContent = isEspConnected
        ? 'Live ESP32 Sensor Active'
        : 'Interactive Preview Mode';
      showToast(message);
    },
  });

  els.connectBtn.addEventListener('click', async () => {
    if (serialBridge.connected) {
      await serialBridge.disconnect('ESP32 disconnected');
      return;
    }
    try {
      await serialBridge.connect();
    } catch (err) {
      if (err?.name !== 'NotFoundError') {
        showToast(err?.message || 'Could not connect to ESP32. Close Serial Monitor first.');
      }
      els.espStatusDot.className = 'status-dot';
      els.connectBtnText.textContent = 'Connect ESP32';
    }
  });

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
    const cm = Number(e.target.value);
    const result = engine.setSimulatedDistance(cm);
    applyEmotionResult(result, { fromSensor: false });
  });

  els.presetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (isEspConnected) {
        showToast('Disconnect ESP32 to use preview buttons');
        return;
      }
      const cm = Number(btn.dataset.cm);
      els.simSlider.value = String(cm);
      const result = engine.setSimulatedDistance(cm);
      applyEmotionResult(result, { fromSensor: false });
    });
  });

  // ---------------------------------------------------------
  // Customization Modal
  // ---------------------------------------------------------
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
        const card = document.createElement('button');
        card.type = 'button';
        card.className = `pet-card ${pet.id === prefs.petId ? 'selected' : ''}`;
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
        grid.appendChild(card);
      }

      section.appendChild(grid);
      els.petGrid.appendChild(section);
    }
  }

  function renderModalPreview() {
    const pet = getPetById(prefs.petId);
    els.previewImg.src = getPetAssetUrl(pet.id, previewState);
    els.previewName.textContent = prefs.petName;
    els.previewTagline.textContent = pet.tagline;
    els.previewEmotionBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.previewState === previewState);
    });
  }

  function openModal(focusName = false) {
    els.petNameInput.value = prefs.petName;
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
  applyPetIdentity();
  const initialResult = engine.setSimulatedDistance(65);
  applyEmotionResult(initialResult, { fromSensor: false });
})(window.PawPulse);
