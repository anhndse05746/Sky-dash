/**
 * Level input for flight, plus one-frame edges for restart and pause.
 * Listeners are registered once. The game clears edges at the end of each frame.
 */
export const input = {
  fly: false,
  restart: false,
  pause: false,
  toggleHitboxes: false,
  toggleDev: false,
};

const pointers = new Set<number>();
let spaceHeld = false;

function syncFly(): void {
  input.fly = spaceHeld || pointers.size > 0;
}

function onKeyDown(event: KeyboardEvent): void {
  if (event.repeat) {
    return;
  }
  if (event.code === 'Space') {
    event.preventDefault();
    spaceHeld = true;
    input.restart = true;
    syncFly();
  } else if (event.code === 'KeyR') {
    input.restart = true;
  } else if (event.code === 'Escape' || event.code === 'KeyP') {
    input.pause = true;
  } else if (event.code === 'KeyH') {
    input.toggleHitboxes = true;
  } else if (event.code === 'KeyO') {
    input.toggleDev = true;
  }
}

function onKeyUp(event: KeyboardEvent): void {
  if (event.code === 'Space') {
    spaceHeld = false;
    syncFly();
  }
}

function onPointerDown(event: PointerEvent): void {
  if (event.pointerType === 'mouse' && event.button !== 0) {
    return;
  }
  pointers.add(event.pointerId);
  input.restart = true;
  syncFly();
}

function onPointerUp(event: PointerEvent): void {
  pointers.delete(event.pointerId);
  syncFly();
}

function releaseAll(): void {
  pointers.clear();
  spaceHeld = false;
  syncFly();
}

window.addEventListener('contextmenu', (event) => {
  event.preventDefault();
});
window.addEventListener('keydown', onKeyDown);
window.addEventListener('keyup', onKeyUp);
window.addEventListener('pointerdown', onPointerDown);
window.addEventListener('pointerup', onPointerUp);
window.addEventListener('pointercancel', onPointerUp);
window.addEventListener('blur', releaseAll);

export function consumeEdges(): void {
  input.restart = false;
  input.pause = false;
  input.toggleHitboxes = false;
  input.toggleDev = false;
}
