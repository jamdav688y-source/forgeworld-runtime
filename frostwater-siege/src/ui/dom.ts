type Kid = Node | string | number | null | undefined | false | Kid[];
type Props = Record<string, unknown>;
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props?: Props | null, ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v as EventListener); else if (k === 'style' && typeof v === 'object') for (const [p, x] of Object.entries(v as Record<string, string>)) e.style.setProperty(p, x); else if (k === 'html') e.innerHTML = v as string; else if (k in e && k !== 'list' && typeof v !== 'string') (e as never as Props)[k] = v; else e.setAttribute(k === 'cls' ? 'class' : k, v === true ? '' : String(v));
  }
  const add = (x: Kid) => { if (Array.isArray(x)) x.forEach(add); else if (x !== null && x !== undefined && x !== false) e.append(x instanceof Node ? x : String(x)); }; add(kids); return e;
}
export const clear = (e: Element) => { while (e.firstChild) e.firstChild.remove(); };
/** One shared tooltip. Any element with data-tip shows it on hover or keyboard focus. */
export function installTips(root: HTMLElement) {
  const tip = h('div', { cls: 'tip', role: 'tooltip' }); root.append(tip); let cur: HTMLElement | null = null;
  const show = (t: HTMLElement) => { cur = t; tip.innerHTML = t.dataset.tip!; tip.classList.add('on'); const r = t.getBoundingClientRect(), b = tip.getBoundingClientRect(); tip.style.left = Math.max(8, Math.min(innerWidth - b.width - 8, r.left + r.width / 2 - b.width / 2)) + 'px'; tip.style.top = (r.top - b.height - 10 > 8 ? r.top - b.height - 10 : r.bottom + 10) + 'px'; }, hide = () => { cur = null; tip.classList.remove('on'); };
  document.addEventListener('pointerover', e => { const t = (e.target as HTMLElement).closest?.('[data-tip]') as HTMLElement | null; if (t && t.dataset.tip) show(t); else if (cur) hide(); }); document.addEventListener('focusin', e => { const t = e.target as HTMLElement; if (t.dataset?.tip && t.matches(':focus-visible')) show(t); }); document.addEventListener('focusout', hide); document.addEventListener('pointerdown', hide, true); new MutationObserver(() => { if (cur && !cur.isConnected) hide(); }).observe(root, { childList: true, subtree: true });
}
export const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
