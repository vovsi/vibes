const MOVE_KEYS = {
  KeyW: 'forward', ArrowUp: 'forward',
  KeyS: 'back', ArrowDown: 'back',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'fast', ShiftRight: 'fast',
  Space: 'jump',
  KeyZ: 'zoom',
};

export class Input {
  constructor(element) {
    this.element = element;
    this.enabled = false;
    this.held = new Set();
    this.lookX = 0;
    this.lookY = 0;
    this.wheel = 0;
    this.entering = true;
    this.onLockRefused = null;

    window.addEventListener('keydown', (e) => {
      const action = MOVE_KEYS[e.code];
      if (!action || !this.enabled) return;
      this.held.add(action);
      // A refused lock is asked for again on every new key press or click.
      if (!e.repeat) this.lockPointer();
      e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.held.delete(MOVE_KEYS[e.code]));
    window.addEventListener('blur', () => this.held.clear());

    element.addEventListener('mousedown', (e) => {
      if (!this.enabled) return;
      if (e.button === 2) this.held.add('zoom');
      this.lockPointer();
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 2) this.held.delete('zoom');
    });
    element.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('mousemove', (e) => {
      // The first event after the cursor returns carries the whole jump from where it left.
      const jumped = this.entering && !this.locked;
      this.entering = false;
      if (!this.enabled || jumped) return;
      this.lookX += e.movementX;
      this.lookY += e.movementY;
    });
    document.documentElement.addEventListener('mouseleave', () => {
      this.entering = true;
    });
    element.addEventListener('wheel', (e) => {
      if (!this.enabled) return;
      this.wheel += Math.sign(e.deltaY);
      e.preventDefault();
    }, { passive: false });
  }

  get locked() {
    return document.pointerLockElement === this.element;
  }

  async lockPointer() {
    if (this.locked) return;
    try {
      await this.element.requestPointerLock();
    } catch (error) {
      // Looking around with the free cursor keeps working.
      console.warn('Pointer lock refused:', error);
      if (this.enabled && !this.locked) this.onLockRefused?.(`${error.name}: ${error.message}`);
    }
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    this.element.style.cursor = enabled ? 'none' : '';
    this.held.clear();
    if (!enabled && this.locked) document.exitPointerLock();
  }

  axis(positive, negative) {
    return (this.held.has(positive) ? 1 : 0) - (this.held.has(negative) ? 1 : 0);
  }

  consumeLook() {
    const look = { x: this.lookX, y: this.lookY, wheel: this.wheel, zooming: this.held.has('zoom') };
    this.lookX = this.lookY = this.wheel = 0;
    return look;
  }
}
