// Starlight Salvage — keyboard and pointer input. The input layer only reports
// what is held and what was just pressed; the world decides what a key means
// (D steers right in open space, but delivers cargo while docked).
export const ACTION_CONFIRM = 1 << 0;
export const ACTION_PAUSE = 1 << 1;
export const ACTION_SCAN = 1 << 2;
export const ACTION_DELIVER = 1 << 3;
export const ACTION_REFUEL = 1 << 4;
export const ACTION_RESTART = 1 << 5;

const KEY_FLAGS = {
  Enter: ACTION_CONFIRM,
  Escape: ACTION_PAUSE,
  KeyP: ACTION_PAUSE,
  KeyE: ACTION_SCAN,
  KeyD: ACTION_DELIVER,
  KeyF: ACTION_REFUEL,
  KeyR: ACTION_RESTART,
};

export function createInput(canvas) {
  const held = new Set();
  let pressed = 0;
  let navClick = null; // last clicked screen point, or null

  function onKeyDown(event) {
    if (event.repeat) return;
    held.add(event.code);
    const flag = KEY_FLAGS[event.code];
    if (flag !== undefined) pressed |= flag;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
  }
  function onKeyUp(event) {
    held.delete(event.code);
  }
  function onPointerDown(event) {
    const rect = canvas.getBoundingClientRect();
    navClick = { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('pointerdown', onPointerDown);

  return {
    isHeld(code) {
      return held.has(code);
    },
    /** One-shot presses since the last call, as ACTION_* flags. */
    consumePressed() {
      const value = pressed;
      pressed = 0;
      return value;
    },
    /** The last clicked screen point (canvas pixels), or null. */
    takeNavClick() {
      const value = navClick;
      navClick = null;
      return value;
    },
  };
}
