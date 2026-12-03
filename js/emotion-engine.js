/**
 * Emotion Engine with Smoothing + Hysteresis
 * ------------------------------------------
 * Distance ranges:
 *   Above 50 cm  -> sleeping
 *   40 - 50 cm   -> waking
 *   20 - 40 cm   -> happy
 *   Below 20 cm  -> excited
 */

window.MyVirtualPet = window.MyVirtualPet || {};

(function (ns) {
  const { EMOTION_STATES } = ns;

  const STATE_ORDER = [
    EMOTION_STATES.SLEEPING,
    EMOTION_STATES.WAKING,
    EMOTION_STATES.HAPPY,
    EMOTION_STATES.EXCITED,
  ];

  class EmotionEngine {
    constructor(options = {}) {
      this.hysteresisCm = options.hysteresisCm ?? 2.5;
      this.emaAlpha = options.emaAlpha ?? 0.35;
      this.windowSize = options.windowSize ?? 5;

      this.samples = [];
      this.smoothedCm = null;
      this.currentState = EMOTION_STATES.SLEEPING;
      this.previousState = EMOTION_STATES.SLEEPING;
      this.lastDirection = 'steady';
      this.noEchoCount = 0;
    }

    update(rawCm, forcedEspState = null) {
      let effectiveCm;

      if (rawCm === null || rawCm === undefined || Number.isNaN(rawCm) || rawCm < 0) {
        this.noEchoCount++;
        if (this.noEchoCount < 3 && this.smoothedCm !== null) {
          effectiveCm = this.smoothedCm;
        } else {
          effectiveCm = 85;
        }
      } else {
        this.noEchoCount = 0;
        const clamped = Math.max(2, Math.min(rawCm, 120));
        this.samples.push(clamped);
        if (this.samples.length > this.windowSize) {
          this.samples.shift();
        }
        const sorted = [...this.samples].sort((a, b) => a - b);
        const median = sorted[Math.floor(sorted.length / 2)];

        if (this.smoothedCm === null) {
          this.smoothedCm = median;
        } else {
          this.smoothedCm = this.emaAlpha * median + (1 - this.emaAlpha) * this.smoothedCm;
        }
        effectiveCm = this.smoothedCm;
      }

      const nextState = forcedEspState && STATE_ORDER.includes(forcedEspState)
        ? forcedEspState
        : this._evaluateWithHysteresis(effectiveCm);

      const prevIdx = STATE_ORDER.indexOf(this.currentState);
      const nextIdx = STATE_ORDER.indexOf(nextState);
      const changed = nextState !== this.currentState;

      if (changed) {
        this.previousState = this.currentState;
        this.currentState = nextState;
        this.lastDirection = nextIdx > prevIdx ? 'approaching' : 'leaving';
      }

      const happinessPct = this._computeHappiness(effectiveCm, this.currentState);
      const hearts = this._computeHearts(this.currentState, happinessPct);

      return {
        state: this.currentState,
        previousState: this.previousState,
        changed,
        direction: this.lastDirection,
        smoothedCm: Math.round(effectiveCm * 10) / 10,
        happinessPct,
        hearts,
      };
    }

    setSimulatedDistance(cm) {
      this.samples = [cm, cm, cm];
      this.smoothedCm = cm;
      this.noEchoCount = 0;
      return this.update(cm);
    }

    _evaluateWithHysteresis(cm) {
      const h = this.hysteresisCm;
      const s = this.currentState;

      if (s === EMOTION_STATES.SLEEPING) {
        if (cm < 20 - h) return EMOTION_STATES.EXCITED;
        if (cm < 40 - h) return EMOTION_STATES.HAPPY;
        if (cm < 50 - h) return EMOTION_STATES.WAKING;
        return EMOTION_STATES.SLEEPING;
      }

      if (s === EMOTION_STATES.WAKING) {
        if (cm > 50 + h) return EMOTION_STATES.SLEEPING;
        if (cm < 20 - h) return EMOTION_STATES.EXCITED;
        if (cm < 40 - h) return EMOTION_STATES.HAPPY;
        return EMOTION_STATES.WAKING;
      }

      if (s === EMOTION_STATES.HAPPY) {
        if (cm > 50 + h) return EMOTION_STATES.SLEEPING;
        if (cm > 40 + h) return EMOTION_STATES.WAKING;
        if (cm < 20 - h) return EMOTION_STATES.EXCITED;
        return EMOTION_STATES.HAPPY;
      }

      if (cm > 50 + h) return EMOTION_STATES.SLEEPING;
      if (cm > 40 + h) return EMOTION_STATES.WAKING;
      if (cm > 20 + h) return EMOTION_STATES.HAPPY;
      return EMOTION_STATES.EXCITED;
    }

    _computeHappiness(cm, state) {
      if (state === EMOTION_STATES.SLEEPING) return 15;
      if (state === EMOTION_STATES.WAKING) {
        const t = Math.max(0, Math.min(1, (50 - cm) / 10));
        return Math.round(30 + t * 20);
      }
      if (state === EMOTION_STATES.HAPPY) {
        const t = Math.max(0, Math.min(1, (40 - cm) / 20));
        return Math.round(55 + t * 25);
      }
      const t = Math.max(0, Math.min(1, (20 - cm) / 15));
      return Math.round(85 + t * 15);
    }

    _computeHearts(state, pct) {
      if (state === EMOTION_STATES.SLEEPING) return 1;
      if (state === EMOTION_STATES.WAKING) return 2;
      if (state === EMOTION_STATES.HAPPY) return pct >= 70 ? 4 : 3;
      return 5;
    }
  }

  ns.EmotionEngine = EmotionEngine;
})(window.MyVirtualPet);
