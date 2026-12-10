// Unified input: keyboard + mouse (pointer lock) + touch (virtual stick & buttons).
export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  const look = { dx: 0, dy: 0 };
  const mouse = { down: false, pressed: false };
  let pointerLocked = false;
  let sensitivity = 1.0;

  // touch state
  const touchMove = { x: 0, y: 0, active: false };
  const touchButtons = {};      // action -> bool (held)
  let joyTouchId = null, lookTouchId = null;
  let joyOrigin = null;
  let lookLast = null;

  const keyMap = {
    KeyW: 'forward', KeyS: 'back', KeyA: 'left', KeyD: 'right',
    ArrowUp: 'forward', ArrowDown: 'back', ArrowLeft: 'left', ArrowRight: 'right',
    ShiftLeft: 'sprint', ShiftRight: 'sprint',
    ControlLeft: 'crouch', ControlRight: 'crouch', KeyC: 'crouch',
    KeyF: 'interact', KeyE: 'interact',
    KeyL: 'flashlight', KeyR: 'reload', KeyQ: 'shush',
    Escape: 'pause', KeyP: 'pause', Space: 'jump',
  };

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    keys.add(e.code);
    pressed.add(e.code);
    const a = keyMap[e.code];
    if (a) pressed.add(a);
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => { keys.delete(e.code); });
  window.addEventListener('blur', () => { keys.clear(); mouse.down = false; });

  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 0) { mouse.down = true; mouse.pressed = true; pressed.add('fire'); }
    if (!pointerLocked && !('ontouchstart' in window)) canvas.requestPointerLock?.();
  });
  window.addEventListener('mouseup', (e) => { if (e.button === 0) mouse.down = false; });
  document.addEventListener('mousemove', (e) => {
    if (pointerLocked) {
      look.dx += e.movementX * 0.0022 * sensitivity;
      look.dy += e.movementY * 0.0022 * sensitivity;
    }
  });
  document.addEventListener('pointerlockchange', () => {
    pointerLocked = document.pointerLockElement === canvas;
  });

  // ---------- touch ----------
  const joystickZone = document.getElementById('joystick-zone');
  const joystickBase = document.getElementById('joystick-base');
  const joystickKnob = document.getElementById('joystick-knob');
  const lookZone = document.getElementById('look-zone');

  function setKnob(dx, dy) {
    if (!joystickKnob) return;
    joystickKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
  }

  joystickZone?.addEventListener('touchstart', (e) => {
    const t = e.changedTouches[0];
    joyTouchId = t.identifier;
    const rect = joystickBase.getBoundingClientRect();
    joyOrigin = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    touchMove.active = true;
    e.preventDefault();
  }, { passive: false });

  lookZone?.addEventListener('touchstart', (e) => {
    const t = e.changedTouches[0];
    lookTouchId = t.identifier;
    lookLast = { x: t.clientX, y: t.clientY };
    e.preventDefault();
  }, { passive: false });

  window.addEventListener('touchmove', (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === joyTouchId && joyOrigin) {
        const dx = t.clientX - joyOrigin.x, dy = t.clientY - joyOrigin.y;
        const len = Math.hypot(dx, dy) || 1;
        const cl = Math.min(len, 58);
        const nx = (dx / len) * cl, ny = (dy / len) * cl;
        setKnob(nx, ny);
        touchMove.x = nx / 58;
        touchMove.y = -ny / 58;
      } else if (t.identifier === lookTouchId && lookLast) {
        look.dx += (t.clientX - lookLast.x) * 0.0042 * sensitivity;
        look.dy += (t.clientY - lookLast.y) * 0.0042 * sensitivity;
        lookLast = { x: t.clientX, y: t.clientY };
      }
    }
    e.preventDefault();
  }, { passive: false });

  window.addEventListener('touchend', (e) => {
    for (const t of e.changedTouches) {
      if (t.identifier === joyTouchId) {
        joyTouchId = null; joyOrigin = null;
        touchMove.x = 0; touchMove.y = 0; touchMove.active = false;
        setKnob(0, 0);
      } else if (t.identifier === lookTouchId) {
        lookTouchId = null; lookLast = null;
      }
    }
  });

  const btnDefs = [
    ['btn-fire', 'fire'], ['btn-interact', 'interact'], ['btn-crouch', 'crouch'],
    ['btn-sprint', 'sprint'], ['btn-flashlight', 'flashlight'], ['btn-reload', 'reload'],
    ['btn-shush', 'shush'], ['btn-pause', 'pause'],
  ];
  for (const [id, action] of btnDefs) {
    const el = document.getElementById(id);
    if (!el) continue;
    const on = (e) => { e.preventDefault(); touchButtons[action] = true; pressed.add(action); };
    const off = (e) => { e.preventDefault(); touchButtons[action] = false; };
    el.addEventListener('touchstart', on, { passive: false });
    el.addEventListener('touchend', off, { passive: false });
    el.addEventListener('touchcancel', off, { passive: false });
    el.addEventListener('mousedown', on);
    el.addEventListener('mouseup', off);
    el.addEventListener('mouseleave', off);
  }

  function isDown(action) {
    if (touchButtons[action]) return true;
    switch (action) {
      case 'fire': return mouse.down;
      case 'forward': return keys.has('KeyW') || keys.has('ArrowUp');
      case 'back': return keys.has('KeyS') || keys.has('ArrowDown');
      case 'left': return keys.has('KeyA') || keys.has('ArrowLeft');
      case 'right': return keys.has('KeyD') || keys.has('ArrowRight');
      case 'sprint': return keys.has('ShiftLeft') || keys.has('ShiftRight');
      case 'crouch': return keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('KeyC');
      case 'jump': return keys.has('Space');
      default: return false;
    }
  }

  function wasPressed(action) {
    return pressed.has(action);
  }

  function moveVector() {
    let x = 0, y = 0;
    if (isDown('forward')) y += 1;
    if (isDown('back')) y -= 1;
    if (isDown('left')) x -= 1;
    if (isDown('right')) x += 1;
    if (touchMove.active) { x += touchMove.x; y += touchMove.y; }
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    return { x, y };
  }

  function endFrame() {
    look.dx = 0; look.dy = 0;
    pressed.clear();
    mouse.pressed = false;
  }

  return {
    isDown, wasPressed, moveVector, endFrame,
    look,
    setSensitivity(v) { sensitivity = v; },
    get pointerLocked() { return pointerLocked; },
    get isTouch() { return 'ontouchstart' in window; },
  };
}
