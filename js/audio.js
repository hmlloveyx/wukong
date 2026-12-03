(function () {
  'use strict';

  class Soundscape {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.noiseBuffer = null;
      this.lastPlayed = {};
      this.muted = false;
      try {
        this.muted = localStorage.getItem('tw_sound_muted') === '1';
      } catch (error) {
        this.muted = false;
      }
    }

    init() {
      if (!this.ctx) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) return false;
        this.ctx = new AudioContext();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.52;
        this.master.connect(this.ctx.destination);
        this.noiseBuffer = this.makeNoiseBuffer();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(function () {});
      }
      return true;
    }

    makeNoiseBuffer() {
      const length = Math.floor(this.ctx.sampleRate * 1.2);
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) {
        data[i] = Math.random() * 2 - 1;
      }
      return buffer;
    }

    setMuted(value) {
      this.muted = Boolean(value);
      if (this.master && this.ctx) {
        this.master.gain.cancelScheduledValues(this.ctx.currentTime);
        this.master.gain.setTargetAtTime(this.muted ? 0 : 0.52, this.ctx.currentTime, 0.025);
      }
      try {
        localStorage.setItem('tw_sound_muted', this.muted ? '1' : '0');
      } catch (error) {
        /* Storage can be unavailable in private contexts. */
      }
    }

    toggle() {
      this.init();
      this.setMuted(!this.muted);
      if (!this.muted) this.play('select');
      return this.muted;
    }

    tone(options) {
      if (!this.ctx || this.muted) return;
      const now = this.ctx.currentTime + (options.delay || 0);
      const duration = options.duration || 0.15;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = options.type || 'sine';
      osc.frequency.setValueAtTime(Math.max(30, options.freq || 440), now);
      if (options.to) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, options.to), now + duration);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, options.volume || 0.1), now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + duration + 0.03);
    }

    noise(options) {
      if (!this.ctx || this.muted || !this.noiseBuffer) return;
      const now = this.ctx.currentTime + (options.delay || 0);
      const source = this.ctx.createBufferSource();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      const duration = options.duration || 0.1;
      source.buffer = this.noiseBuffer;
      filter.type = options.filter || 'bandpass';
      filter.frequency.setValueAtTime(options.freq || 900, now);
      if (options.to) {
        filter.frequency.exponentialRampToValueAtTime(options.to, now + duration);
      }
      filter.Q.value = options.q || 0.7;
      gain.gain.setValueAtTime(Math.max(0.0002, options.volume || 0.05), now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      source.connect(filter);
      filter.connect(gain);
      gain.connect(this.master);
      source.start(now);
      source.stop(now + duration + 0.02);
    }

    chord(freqs, options) {
      const settings = options || {};
      freqs.forEach((freq, index) => {
        this.tone({
          freq: freq,
          to: settings.to ? settings.to * (1 + index * 0.02) : undefined,
          type: settings.type || 'sine',
          duration: (settings.duration || 0.5) + index * 0.04,
          volume: (settings.volume || 0.05) / (1 + index * 0.18),
          delay: (settings.delay || 0) + index * (settings.stagger || 0)
        });
      });
    }

    play(name) {
      if (this.muted || !this.init()) return;
      const now = this.ctx.currentTime;
      const throttle = {
        attack: 0.075,
        hit: 0.055,
        kill: 0.045,
        select: 0.04
      }[name];
      if (throttle && now - (this.lastPlayed[name] || -10) < throttle) return;
      this.lastPlayed[name] = now;

      switch (name) {
        case 'draw':
          this.tone({ freq: 520, to: 840, type: 'triangle', duration: 0.16, volume: 0.11 });
          this.tone({ freq: 1040, type: 'sine', duration: 0.08, volume: 0.045, delay: 0.055 });
          break;
        case 'place':
          this.tone({ freq: 190, to: 128, type: 'triangle', duration: 0.1, volume: 0.12 });
          this.noise({ freq: 1200, to: 400, duration: 0.06, volume: 0.035 });
          break;
        case 'select':
          this.tone({ freq: 740, to: 880, type: 'sine', duration: 0.06, volume: 0.035 });
          break;
        case 'denied':
          this.tone({ freq: 170, to: 130, type: 'square', duration: 0.12, volume: 0.055 });
          this.tone({ freq: 142, to: 110, type: 'square', duration: 0.14, volume: 0.045, delay: 0.08 });
          break;
        case 'merge':
          this.chord([523.25, 659.25, 783.99, 1046.5], {
            type: 'triangle', duration: 0.5, volume: 0.065, stagger: 0.065
          });
          this.noise({ freq: 2200, to: 800, duration: 0.3, volume: 0.025 });
          break;
        case 'upgrade':
          this.chord([392, 523.25, 659.25, 1046.5], {
            type: 'triangle', duration: 0.42, volume: 0.06, stagger: 0.045
          });
          this.tone({ freq: 1568, type: 'sine', duration: 0.34, volume: 0.03, delay: 0.15 });
          break;
        case 'attack':
          this.noise({ freq: 1600, to: 450, duration: 0.07, volume: 0.024, filter: 'highpass' });
          break;
        case 'hit':
          this.tone({ freq: 120, to: 82, type: 'triangle', duration: 0.07, volume: 0.055 });
          break;
        case 'kill':
          this.tone({ freq: 220, to: 110, type: 'sawtooth', duration: 0.11, volume: 0.032 });
          break;
        case 'wave':
          this.tone({ freq: 126, to: 80, type: 'sine', duration: 0.52, volume: 0.12 });
          this.tone({ freq: 196, to: 130, type: 'triangle', duration: 0.35, volume: 0.05, delay: 0.08 });
          this.noise({ freq: 240, to: 120, duration: 0.32, volume: 0.035, filter: 'lowpass' });
          break;
        case 'hurt':
          this.tone({ freq: 96, to: 54, type: 'sawtooth', duration: 0.45, volume: 0.12 });
          this.noise({ freq: 380, to: 100, duration: 0.34, volume: 0.07, filter: 'lowpass' });
          break;
        case 'heal':
          this.chord([659.25, 783.99, 1046.5], {
            type: 'sine', duration: 0.55, volume: 0.045, stagger: 0.08
          });
          break;
        case 'ultimate':
          this.chord([98, 146.83, 196, 293.66], {
            type: 'sine', duration: 1.35, volume: 0.1, delay: 0.02
          });
          this.noise({ freq: 1800, to: 120, duration: 0.9, volume: 0.08, filter: 'lowpass' });
          this.tone({ freq: 72, to: 42, type: 'sine', duration: 1.5, volume: 0.12 });
          break;
        case 'win':
          this.chord([392, 523.25, 659.25, 783.99, 1046.5], {
            type: 'triangle', duration: 1.3, volume: 0.08, stagger: 0.12
          });
          break;
        case 'lose':
          this.chord([293.66, 246.94, 196, 130.81], {
            type: 'triangle', duration: 1.6, volume: 0.08, stagger: 0.18
          });
          this.tone({ freq: 65, to: 38, type: 'sine', duration: 1.7, volume: 0.09, delay: 0.25 });
          break;
        default:
          this.tone({ freq: 440, type: 'sine', duration: 0.08, volume: 0.03 });
      }
    }
  }

  window.TW = window.TW || {};
  window.TW.Audio = new Soundscape();
})();
