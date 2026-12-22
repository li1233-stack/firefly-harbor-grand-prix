// Keyboard and mouse input. Arrows or WASD drive, Shift/Space drifts,
// E / Enter / click fires the held item, P pauses, M mutes, R restarts.

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = new Set();
    this.mouse = { x: 0, y: 0, down: false, clicked: false };
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
      if (!e.repeat) this.pressed.add(k);
      this.keys.add(k);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = (e.clientX - r.left) * (canvas.width / r.width);
      this.mouse.y = (e.clientY - r.top) * (canvas.height / r.height);
    });
    canvas.addEventListener('mousedown', () => {
      this.mouse.down = true;
      this.mouse.clicked = true;
    });
    window.addEventListener('mouseup', () => { this.mouse.down = false; });
  }

  has(...names) { return names.some((n) => this.keys.has(n)); }
  wasPressed(...names) { return names.some((n) => this.pressed.has(n)); }

  driveInput() {
    const throttle = (this.has('arrowup', 'w') ? 1 : 0) - (this.has('arrowdown', 's') ? 1 : 0);
    const steer = (this.has('arrowright', 'd') ? 1 : 0) - (this.has('arrowleft', 'a') ? 1 : 0);
    const drift = this.has('shift', ' ');
    return { throttle, steer, drift };
  }

  endFrame() {
    this.pressed.clear();
    this.mouse.clicked = false;
  }
}
