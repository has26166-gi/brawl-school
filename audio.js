// Modern Brawl-Style Punchy Web Audio SFX Engine
(function () {
  class BrawlAudio {
    constructor() {
      this.ctx = null;
      this.muted = false;
    }

    init() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
    }

    toggleMute() {
      this.muted = !this.muted;
      return this.muted;
    }

    tone(freq, dur, type = 'sine', vol = 0.08, delay = 0, slideTo = null) {
      if (this.muted) return;
      this.init();
      if (!this.ctx) return;

      const t = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (slideTo !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
      }
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    }

    sfxSonicWave() {
      this.tone(420, 0.14, 'triangle', 0.1, 0, 760);
      this.tone(640, 0.12, 'sine', 0.07, 0.02, 320);
    }

    sfxBasketball() {
      this.tone(180, 0.09, 'triangle', 0.12, 0, 95);
      this.tone(360, 0.08, 'sine', 0.08, 0.02, 220);
    }

    sfxPhysicsShot() {
      this.tone(720, 0.12, 'sine', 0.08, 0, 1280);
      this.tone(520, 0.10, 'triangle', 0.06, 0.03, 920);
    }

    sfxHit() {
      this.tone(160, 0.07, 'triangle', 0.1, 0, 80);
    }

    sfxBalloonSuper() {
      [440, 554, 659, 880].forEach((f, i) => this.tone(f, 0.12, 'sine', 0.09, i * 0.04));
    }

    sfxBalloonBoom() {
      this.tone(150, 0.24, 'sawtooth', 0.11, 0, 42);
      this.tone(320, 0.16, 'triangle', 0.09, 0, 90);
    }

    sfxDunk() {
      this.tone(240, 0.18, 'triangle', 0.12, 0, 55);
      this.tone(480, 0.15, 'sine', 0.09, 0.05, 110);
    }

    sfxBlackHole() {
      this.tone(110, 0.35, 'sine', 0.11, 0, 260);
      this.tone(220, 0.3, 'triangle', 0.08, 0.05, 90);
    }

    sfxGadget() {
      this.tone(587, 0.08, 'sine', 0.09, 0, 880);
      this.tone(880, 0.14, 'triangle', 0.08, 0.06, 1175);
    }

    sfxPickup() {
      this.tone(659, 0.07, 'sine', 0.08, 0);
      this.tone(987, 0.11, 'sine', 0.08, 0.06);
    }

    sfxKO() {
      this.tone(320, 0.1, 'triangle', 0.1, 0, 140);
      this.tone(520, 0.15, 'sine', 0.09, 0.07, 780);
    }

    sfxVictory() {
      [[523, 0.12], [659, 0.12], [784, 0.12], [1046, 0.35]].forEach(([f, d], i) => {
        this.tone(f, d, 'triangle', 0.1, i * 0.11);
      });
    }

    sfxDefeat() {
      [[392, 0.15], [349, 0.15], [294, 0.35]].forEach(([f, d], i) => {
        this.tone(f, d, 'sawtooth', 0.07, i * 0.15);
      });
    }

    sfxKick(isSuper = false) {
      this.tone(isSuper ? 220 : 160, 0.11, 'triangle', 0.12, 0, 70);
      if (isSuper) this.tone(540, 0.14, 'sine', 0.09, 0.02, 920);
    }

    sfxGoal() {
      [523, 659, 784, 1046].forEach((f, i) => {
        this.tone(f, 0.16, 'triangle', 0.11, i * 0.08);
      });
    }
  }

  window.BrawlAudio = new BrawlAudio();
})();
