// Keep the accessible LP and the rules state exact while stepping the visual copy.
export function lifeRhythm(delta) {
  const amount = Math.abs(delta);
  const steps = Math.min(amount, 8, 3 + Math.ceil(amount / 300));
  const hold = delta < 0 ? 180 : 90;
  const interval = delta < 0 ? 170 : 145;
  return { steps, hold, interval, duration: hold + interval * steps };
}

export function createLifeCounter(element, playSound, reducedMotion) {
  let run, target, visible, frame, clearDelta, pulse;
  const panel = element.closest(".player-card");

  function resetDelta() {
    delete panel.dataset.delta;
    delete panel.dataset.direction;
  }

  function update(value, runId, enabled) {
    if (run === runId && value === target && (enabled || !frame)) return;
    cancelAnimationFrame(frame);
    frame = undefined;
    pulse?.cancel();
    clearTimeout(clearDelta);
    resetDelta();
    const delta = value - target;
    const animate = enabled && run === runId && delta !== 0 && !document.hidden;
    run = runId;
    target = value;
    delete element.dataset.count;
    delete element.dataset.change;
    if (!animate) {
      visible = value;
      return;
    }

    // When a heal interrupts damage, never count down to the new healed value.
    const from = Math.sign(value - visible) === Math.sign(delta) ? visible : value - delta;
    const gain = delta > 0;
    const { steps, hold, interval, duration } = lifeRhythm(delta);
    const start = performance.now();
    panel.dataset.delta = gain ? `+${delta}` : `−${-delta}`;
    panel.dataset.direction = element.dataset.change = gain ? "gain" : "loss";
    clearDelta = setTimeout(resetDelta, duration + 480);
    visible = reducedMotion.matches ? value : from;
    element.dataset.count = String(visible);
    let lastStep = 0;
    function tick(now) {
      // Skip missed beats instead of playing a burst after a slow frame.
      const step = Math.min(steps, Math.floor((now - start - hold) / interval));
      if (step > lastStep && !document.hidden) {
        lastStep = step;
        visible = reducedMotion.matches ? value : Math.round(from + (value - from) * step / steps);
        element.dataset.count = String(visible);
        playSound(gain ? "lp-up" : "lp-down", steps === 1 ? 1 : (step - 1) / (steps - 1));
        if (!reducedMotion.matches) {
          pulse = element.animate?.([
            { scale: gain ? "1.08" : "1.13", filter:"brightness(1.55)" },
            { scale:"1", filter:"brightness(1)" }
          ], { duration:step === steps ? 240 : 125, easing:"ease-out" });
        }
      }
      if (step < steps && !document.hidden) {
        frame = requestAnimationFrame(tick);
      } else {
        frame = undefined;
        visible = value;
        delete element.dataset.count;
        delete element.dataset.change;
      }
    }
    frame = requestAnimationFrame(tick);
  }
  update.isCounting = () => frame !== undefined;
  return update;
}
