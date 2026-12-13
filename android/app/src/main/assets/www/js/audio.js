(function () {
  'use strict';

  const KION = (window.KION = window.KION || {});

  let ctx = null;
  let muted = false;
  let lastLiftAt = 0;
  let lastDropAt = 0;
  let lastBeepAt = 0;

  try {
    muted = localStorage.getItem('kion_audio_muted') === '1';
  } catch (_) {
    muted = false;
  }

  let iosBufferUnlocked = false;

  function ensureContext() {
    if (muted) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(function () {});
    }
    if (!iosBufferUnlocked && ctx) {
      try {
        const buf = ctx.createBuffer(1, 1, 22050);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(ctx.destination);
        src.start(0);
        iosBufferUnlocked = true;
      } catch (_) {}
    }
    return ctx;
  }

  function unlock() {
    ensureContext();
  }

  function tone(freq, duration, type, volume, delay, freqEnd) {
    const c = ensureContext();
    if (!c) return;
    const t0 = c.currentTime + (delay || 0);
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (freqEnd) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + duration);
    }
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(volume || 0.08, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  function haptic(kind) {
    if (muted) return;
    try {
      if (window.AppleHost && typeof window.AppleHost.haptic === 'function') {
        window.AppleHost.haptic(kind || 'light');
        return;
      }
      if (window.AndroidHost && typeof window.AndroidHost.haptic === 'function') {
        window.AndroidHost.haptic(kind || 'light');
        return;
      }
      if (navigator.vibrate) {
        navigator.vibrate(kind === 'success' ? [15, 30, 20] : 10);
      }
    } catch (_) {}
  }

  const Audio = {
    unlock: unlock,
    haptic: haptic,
    isMuted: function () {
      return muted;
    },
    setMuted: function (next) {
      muted = Boolean(next);
      try {
        localStorage.setItem('kion_audio_muted', muted ? '1' : '0');
      } catch (_) {}
      return muted;
    },
    toggleMute: function () {
      return Audio.setMuted(!muted);
    },
    playBuy: function () {
      tone(320, 0.09, 'triangle', 0.08, 0, 480);
      tone(540, 0.12, 'triangle', 0.07, 0.07, 680);
      haptic('light');
    },
    playCash: function () {
      tone(740, 0.08, 'sine', 0.07, 0, 920);
      tone(1046, 0.16, 'sine', 0.08, 0.06, 1280);
      haptic('light');
    },
    playPalletLift: function () {
      const now = performance.now();
      if (now - lastLiftAt < 280) return;
      lastLiftAt = now;
      tone(145, 0.11, 'sawtooth', 0.022, 0, 235);
    },
    playPalletDrop: function () {
      const now = performance.now();
      if (now - lastDropAt < 280) return;
      lastDropAt = now;
      tone(180, 0.09, 'triangle', 0.035, 0, 95);
    },
    playBackupBeep: function () {
      const now = performance.now();
      if (now - lastBeepAt < 1800) return;
      lastBeepAt = now;
      tone(1260, 0.08, 'square', 0.015, 0);
      tone(1260, 0.08, 'square', 0.015, 0.16);
    },
    playAlert: function () {
      tone(440, 0.12, 'sawtooth', 0.055, 0, 360);
      tone(350, 0.18, 'sawtooth', 0.055, 0.13, 280);
    },
    playMilestone: function () {
      tone(523.25, 0.12, 'triangle', 0.08, 0);
      tone(659.25, 0.12, 'triangle', 0.08, 0.1);
      tone(783.99, 0.16, 'triangle', 0.08, 0.2);
      tone(1046.5, 0.28, 'triangle', 0.09, 0.32);
      haptic('success');
    }
  };

  KION.Audio = Audio;
})();
