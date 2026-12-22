/* Soul Hunt — Nurse safe-substitute ability module.
 * Isolated module: no document/window listeners, no global movement wrappers,
 * no polling, and no mutations to existing hunter state.
 *
 * This module provides mobility/visibility utility only. It intentionally does
 * not implement attacks, damage, incapacitation, or drug-themed abilities.
 */
(function (root) {
  'use strict';
  if (root.SoulHuntNurseSafe) return;

  const CONFIG = Object.freeze({
    id: 'nurse',
    name: 'ナース',
    price: 4508,
    testServerPrice: 0,
    blinkChargeSeconds: 1.2,
    blinkCooldownSeconds: 7,
    blinkChargesBase: 2,
    blinkChargesPresence2: 3,
    veilDurationSeconds: 2.5,
    veilCooldownSeconds: 12,
    blinkDistance: 220,
    signalRange: 8,
    signalCooldownSeconds: 4,
    signalRevealSeconds: 0.5
  });

  function createController(options) {
    const opts = options || {};
    if (typeof opts.moveTo !== 'function' || typeof opts.canOccupy !== 'function') {
      throw new TypeError('moveTo and canOccupy callbacks are required');
    }
    const clock = typeof opts.now === 'function' ? opts.now : () => Date.now();
    const state = {
      blinkCharges: CONFIG.blinkChargesBase,
      blinkReadyAt: 0,
      veilReadyAt: 0,
      veilUntil: 0,
      chargingSince: 0,
      signalReadyAt: 0
    };

    function maxCharges(presence) {
      return Number(presence) >= 2
        ? CONFIG.blinkChargesPresence2
        : CONFIG.blinkChargesBase;
    }

    function beginBlink() {
      if (state.blinkCharges <= 0 || clock() < state.blinkReadyAt) return false;
      state.chargingSince = clock();
      return true;
    }

    function releaseBlink(origin, direction, presence) {
      if (!state.chargingSince) return { ok: false, reason: 'not-charging' };
      const elapsed = (clock() - state.chargingSince) / 1000;
      state.chargingSince = 0;
      if (elapsed < CONFIG.blinkChargeSeconds) {
        return { ok: false, reason: 'charge-incomplete' };
      }
      const dx = Number(direction && direction.x) || 0;
      const dy = Number(direction && direction.y) || 0;
      const length = Math.hypot(dx, dy);
      if (!length) return { ok: false, reason: 'no-direction' };
      const distance = CONFIG.blinkDistance;
      const target = {
        x: Number(origin.x) + dx / length * distance,
        y: Number(origin.y) + dy / length * distance
      };
      if (!opts.canOccupy(target.x, target.y)) {
        return { ok: false, reason: 'destination-blocked' };
      }
      opts.moveTo(target.x, target.y);
      state.blinkCharges -= 1;
      if (state.blinkCharges <= 0) {
        state.blinkReadyAt = clock() + CONFIG.blinkCooldownSeconds * 1000;
      }
      state.blinkCharges = Math.min(state.blinkCharges, maxCharges(presence));
      return { ok: true, target, charges: state.blinkCharges };
    }

    // Non-damaging ranged substitute: sends a brief signal ping at a location.
    // It does not hit, slow, stun, or otherwise alter another character.
    function sendSignal(origin, target) {
      const now = clock();
      if (now < state.signalReadyAt) return { ok: false, reason: 'cooldown' };
      const dx = Number(target && target.x) - Number(origin && origin.x);
      const dy = Number(target && target.y) - Number(origin && origin.y);
      const distance = Math.hypot(dx, dy);
      if (!Number.isFinite(distance) || distance > CONFIG.signalRange) {
        return { ok: false, reason: 'out-of-range' };
      }
      if (typeof opts.emitSignal !== 'function') {
        return { ok: false, reason: 'signal-renderer-unavailable' };
      }
      opts.emitSignal({ x: Number(target.x), y: Number(target.y), durationMs: CONFIG.signalRevealSeconds * 1000 });
      state.signalReadyAt = now + CONFIG.signalCooldownSeconds * 1000;
      return { ok: true, durationMs: CONFIG.signalRevealSeconds * 1000 };
    }

    function activateVeil() {
      const now = clock();
      if (now < state.veilReadyAt) return false;
      state.veilUntil = now + CONFIG.veilDurationSeconds * 1000;
      state.veilReadyAt = now + CONFIG.veilCooldownSeconds * 1000;
      return true;
    }

    function tick(presence) {
      const now = clock();
      if (now >= state.blinkReadyAt) {
        state.blinkCharges = maxCharges(presence);
      } else {
        state.blinkCharges = Math.min(state.blinkCharges, maxCharges(presence));
      }
      return getState();
    }

    function getState() {
      const now = clock();
      return Object.freeze({
        blinkCharges: state.blinkCharges,
        blinkMaxCharges: maxCharges(opts.getPresence ? opts.getPresence() : 0),
        blinkCharging: state.chargingSince > 0,
        blinkChargeProgress: state.chargingSince
          ? Math.min(1, (now - state.chargingSince) / (CONFIG.blinkChargeSeconds * 1000))
          : 0,
        blinkCooldownMs: Math.max(0, state.blinkReadyAt - now),
        veilActive: now < state.veilUntil,
        veilCooldownMs: Math.max(0, state.veilReadyAt - now),
        signalCooldownMs: Math.max(0, state.signalReadyAt - now)
      });
    }

    return Object.freeze({ beginBlink, releaseBlink, sendSignal, activateVeil, tick, getState });
  }

  root.SoulHuntNurseSafe = Object.freeze({ CONFIG, createController });
})(typeof globalThis !== 'undefined' ? globalThis : this);
