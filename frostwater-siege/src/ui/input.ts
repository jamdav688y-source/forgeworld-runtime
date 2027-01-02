// Maps keyboard and gamepad onto one command vocabulary. Screens subscribe to commands, never to raw keys.
export type Command = 'up' | 'down' | 'left' | 'right' | 'confirm' | 'cancel' | 'end' | 'delegate' | 'undo' | 'threat' | 'next' | 'prev' | 'rotL' | 'rotR' | 'zoomIn' | 'zoomOut' | 'menu' | 'skip' | 'log' | `ability${number}` | `card${number}`;
const KEYS: Record<string, Command> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Enter: 'confirm', ' ': 'skip', Escape: 'cancel', e: 'end', d: 'delegate', u: 'undo', t: 'threat', Tab: 'next', '[': 'rotL', ']': 'rotR', '+': 'zoomIn', '=': 'zoomIn', '-': 'zoomOut', l: 'log', z: 'card1', x: 'card2', c: 'card3', v: 'card4', b: 'card5', n: 'card6' };
const PAD: Command[] = ['confirm', 'cancel', 'end', 'delegate', 'prev', 'next', 'rotL', 'rotR', 'threat', 'menu', 'undo', 'skip', 'up', 'down', 'left', 'right'];
export class Input {
  handler: ((c: Command) => boolean | void) | null = null; onAny: (() => void) | null = null; private held = new Set<number>(); private axisAt = 0;
  constructor() {
    addEventListener('keydown', e => { this.onAny?.(); const t = e.target as HTMLElement; if (t.matches?.('input,select,textarea')) { if (e.key === 'Escape') t.blur(); return; } if (e.ctrlKey || e.metaKey || e.altKey) return; let c: Command | undefined = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key]; if (/^[1-9]$/.test(e.key)) c = `ability${+e.key}`; if (e.key === 'Tab' && e.shiftKey) c = 'prev'; if (c && this.emit(c, t.matches?.('button,a,[tabindex]'))) e.preventDefault(); });
    addEventListener('pointerdown', () => this.onAny?.()); const poll = () => { this.pad(); requestAnimationFrame(poll); }; requestAnimationFrame(poll);
  }
  private emit(c: Command, onButton = false): boolean { if (onButton && (c === 'confirm' || c === 'skip')) return false; if (this.handler?.(c)) return true; return this.menuNav(c); }
  /** Spatial focus movement for menus, so they work without a mouse. */
  private menuNav(c: Command): boolean {
    if (c === 'confirm') { (document.activeElement as HTMLElement)?.click?.(); return true; } if (!['up', 'down', 'left', 'right'].includes(c)) return false;
    const top = [...document.querySelectorAll<HTMLElement>('.modal')].at(-1) ?? document.getElementById('ui')!, all = [...top.querySelectorAll<HTMLElement>('button:not([disabled]),[tabindex="0"],input,select')].filter(x => x.offsetParent); if (!all.length) return false; const cur = document.activeElement as HTMLElement; if (!all.includes(cur)) { all[0].focus(); return true; }
    const a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2; let best: HTMLElement | null = null, bd = Infinity; for (const x of all) { if (x === cur) continue; const b = x.getBoundingClientRect(), dx = b.left + b.width / 2 - ax, dy = b.top + b.height / 2 - ay, [f, s] = c === 'up' ? [-dy, dx] : c === 'down' ? [dy, dx] : c === 'left' ? [-dx, dy] : [dx, dy]; if (f < 4) continue; const d = f + Math.abs(s) * 2.2; if (d < bd) { bd = d; best = x; } } best?.focus(); best?.scrollIntoView({ block: 'nearest' }); return true;
  }
  private pad() { const g = navigator.getGamepads?.().find(Boolean); if (!g) return; g.buttons.forEach((b, i) => { if (b.pressed && !this.held.has(i)) { this.held.add(i); this.onAny?.(); if (PAD[i]) this.emit(PAD[i]); } else if (!b.pressed) this.held.delete(i); }); const [x, y] = g.axes, now = performance.now(); if (now - this.axisAt > 180 && Math.max(Math.abs(x), Math.abs(y)) > 0.6) { this.axisAt = now; this.emit(Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : y > 0 ? 'down' : 'up'); } }
}
