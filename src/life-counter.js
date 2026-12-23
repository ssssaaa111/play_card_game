// The HUD's text and accessibility label always contain the authoritative LP.
// Animate only a visual copy, starting at the last visible number on interruption.
export function createLifeCounter(element, playSound, reducedMotion) {
  let run, target, visible, frame, clearDelta;
  const panel = element.closest(".player-card");
  return function update(value, runId, enabled) {
    if (run === runId && value === target && (enabled || !frame)) return;
    cancelAnimationFrame(frame);
    frame = undefined;
    clearTimeout(clearDelta);
    delete panel.dataset.delta;
    delete panel.dataset.direction;
    const delta = value - target;
    const animate = enabled && run === runId && target !== value && !document.hidden;
    run = runId;
    target = value;
    delete element.dataset.count;
    delete element.dataset.change;
    if (!animate) {
      visible = value;
      return;
    }
    const from = visible;
    panel.dataset.delta = delta > 0 ? `+${delta}` : `−${-delta}`;
    panel.dataset.direction = delta > 0 ? "gain" : "loss";
    clearDelta = setTimeout(() => {
      delete panel.dataset.delta;
      delete panel.dataset.direction;
    }, 1050);
    const change = target - from;
    if (!change) return;
    const start = performance.now();
    const duration = Math.min(620, 280 + Math.abs(change) / 5);
    const steps = Math.round(duration / 70);
    let lastStep = -1;
    element.dataset.change = delta > 0 ? "gain" : "loss";
    function tick(now) {
      const progress = Math.min(1, Math.max(0, (now - start) / duration));
      const step = Math.floor(progress * steps);
      if (step !== lastStep && !document.hidden) {
        playSound(delta > 0 ? "lp-up" : "lp-down", step / steps);
        lastStep = step;
      }
      visible = reducedMotion.matches ? value : Math.round(from + change * progress);
      if (progress < 1 && !document.hidden) {
        element.dataset.count = String(visible);
        frame = requestAnimationFrame(tick);
      } else {
        frame = undefined;
        visible = value;
        delete element.dataset.count;
        delete element.dataset.change;
      }
    }
    tick(start);
  };
}
