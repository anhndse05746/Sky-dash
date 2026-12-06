const SAMPLE_MS = 500;

export class FpsMeter {
  private frames = 0;
  private lastSample = performance.now();
  private readonly el: HTMLElement;

  constructor(el: HTMLElement) {
    this.el = el;
  }

  frame(now: number, drawCalls: number): void {
    this.frames += 1;
    const elapsed = now - this.lastSample;
    if (elapsed < SAMPLE_MS) {
      return;
    }
    const fps = (this.frames * 1000) / elapsed;
    this.el.textContent = `${Math.round(fps)} FPS · ${drawCalls} draws`;
    this.frames = 0;
    this.lastSample = now;
  }
}
