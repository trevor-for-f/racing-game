// Keyboard and mouse: arrows or WASD to drive, Space to confirm, P or Esc
// to pause, M to mute. The same object also answers "which way is the player
// steering" for the world step, and reports one-shot actions (confirm/pause)
// that the screens consume.
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_LEFT = 4;
export const ACTION_RIGHT = 8;

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  let muted = false;

  function down(event) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) {
      event.preventDefault();
    }
    keys.add(event.key.toLowerCase());
    if (event.key === ' ' || event.key === 'Enter') actions |= ACTION_CONFIRM;
    if (event.key === 'p' || event.key === 'P' || event.key === 'Escape') actions |= ACTION_PAUSE;
    if (event.key === 'm' || event.key === 'M') muted = !muted;
  }
  function up(event) {
    keys.delete(event.key.toLowerCase());
  }
  function blur() {
    keys.clear();
  }
  function click() {
    actions |= ACTION_CONFIRM;
  }

  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('blur', blur);
  canvas.addEventListener('pointerdown', click);

  return {
    /** -1 (left) .. 1 (right) from the keys held down right now. */
    steer() {
      const left = keys.has('arrowleft') || keys.has('a') ? 1 : 0;
      const right = keys.has('arrowright') || keys.has('d') ? 1 : 0;
      return right - left;
    },
    /** 0..1 throttle from Up / W. */
    throttle() {
      return keys.has('arrowup') || keys.has('w') ? 1 : 0;
    },
    /** 0..1 brake from Down / S. */
    brake() {
      return keys.has('arrowdown') || keys.has('s') ? 1 : 0;
    },
    /** One-shot actions since the last call; clears them. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** True while the player has muted the sound. */
    isMuted() {
      return muted;
    },
    /** True while the player holds the left or right key (title car select). */
    nudge() {
      if (keys.has('arrowleft') || keys.has('a')) return -1;
      if (keys.has('arrowright') || keys.has('d')) return 1;
      return 0;
    },
  };
}
