// Les gestes sur le plateau : toucher, appui long, glisser, pincer, molette, survol. Coordonnées en pixels de page.
export interface SuiteGestes {
  toucher?(x: number, y: number): void;
  appuiLong?(x: number, y: number): void;
  glisser?(dx: number, dy: number): void;
  lacher?(vx: number, vy: number): void;
  pincer?(facteur: number, x: number, y: number): void;
  /** Souris seulement ; null quand elle quitte le plateau. */
  survol?(p: { x: number; y: number } | null): void;
  /** Un doigt vient de se poser (avant de savoir ce que c'est). */
  poser?(x: number, y: number): void;
}

const SEUIL = 9, LONG = 430;

export class Gestes {
  private readonly doigts = new Map<number, { x: number; y: number }>();
  private depart: { x: number; y: number; t: number } | null = null;
  private mode: 'attente' | 'glisse' | 'pince' | 'fini' = 'fini';
  private long: ReturnType<typeof setTimeout> | null = null;
  private vitesse = { x: 0, y: 0, t: 0 };
  private ecart = 0;
  private readonly fin = new AbortController();
  actif = true;

  constructor(private readonly toile: HTMLElement, public suite: SuiteGestes) {
    const o = { signal: this.fin.signal, passive: false } as const, on = <K extends keyof HTMLElementEventMap>(n: K, f: (e: HTMLElementEventMap[K]) => void) => toile.addEventListener(n, f as EventListener, o);
    toile.style.touchAction = 'none';
    on('pointerdown', e => this.bas(e)); on('pointermove', e => this.bouge(e)); on('pointerup', e => this.haut(e, true)); on('pointercancel', e => this.haut(e, false));
    on('pointerleave', e => { if (e.pointerType === 'mouse' && !this.doigts.size) this.suite.survol?.(null); });
    on('wheel', e => { e.preventDefault(); if (this.actif) { const p = this.point(e); this.suite.pincer?.(Math.exp(-Math.max(-120, Math.min(120, e.deltaY * (e.deltaMode ? 30 : 1))) * 0.0016), p.x, p.y); } });
    on('contextmenu', e => e.preventDefault());
  }

  private point(e: MouseEvent): { x: number; y: number } { const r = this.toile.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  private sansLong(): void { if (this.long) { clearTimeout(this.long); this.long = null; } }

  private bas(e: PointerEvent): void {
    if (!this.actif || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const p = this.point(e);
    this.doigts.set(e.pointerId, p);
    try { this.toile.setPointerCapture(e.pointerId); } catch { /* pointeur déjà parti */ }
    if (this.doigts.size === 1) {
      this.mode = 'attente'; this.depart = { ...p, t: performance.now() }; this.vitesse = { x: 0, y: 0, t: performance.now() };
      this.suite.poser?.(p.x, p.y); this.sansLong();
      this.long = setTimeout(() => { this.long = null; if (this.mode === 'attente' && this.suite.appuiLong) { this.mode = 'fini'; this.suite.appuiLong(p.x, p.y); } }, LONG);
    } else if (this.doigts.size === 2) { this.sansLong(); this.mode = 'pince'; this.ecart = this.mesure().d; }
  }
  private mesure(): { d: number; x: number; y: number } {
    const [a, b] = [...this.doigts.values()];
    return { d: Math.max(20, Math.hypot(a!.x - b!.x, a!.y - b!.y)), x: (a!.x + b!.x) / 2, y: (a!.y + b!.y) / 2 };
  }

  private bouge(e: PointerEvent): void {
    const p = this.point(e), av = this.doigts.get(e.pointerId);
    if (!av) { if (e.pointerType === 'mouse' && this.actif) this.suite.survol?.(p); return; }
    if (this.mode === 'pince' && this.doigts.size >= 2) {
      const m0 = this.mesure(); this.doigts.set(e.pointerId, p); const m = this.mesure();
      if (m.d !== this.ecart) this.suite.pincer?.(m.d / this.ecart, m.x, m.y);
      this.ecart = m.d; this.suite.glisser?.(m.x - m0.x, m.y - m0.y);
      return;
    }
    if (this.mode === 'attente' && this.depart && Math.hypot(p.x - this.depart.x, p.y - this.depart.y) > SEUIL) { this.sansLong(); this.mode = 'glisse'; this.doigts.set(e.pointerId, p); return; }
    if (this.mode === 'glisse') {
      const dx = p.x - av.x, dy = p.y - av.y, t = performance.now(), dt = Math.max(1, t - this.vitesse.t), k = Math.min(1, dt / 45);
      this.vitesse.x += (dx / dt - this.vitesse.x) * k; this.vitesse.y += (dy / dt - this.vitesse.y) * k; this.vitesse.t = t;
      this.suite.glisser?.(dx, dy);
    }
    this.doigts.set(e.pointerId, p);
  }

  private haut(e: PointerEvent, valide: boolean): void {
    if (!this.doigts.delete(e.pointerId)) return;
    this.sansLong();
    const p = this.point(e);
    if (this.mode === 'attente' && valide && this.actif) { this.mode = 'fini'; this.suite.toucher?.(p.x, p.y); }
    else if (this.mode === 'glisse') { if (performance.now() - this.vitesse.t < 70) this.suite.lacher?.(this.vitesse.x, this.vitesse.y); this.mode = 'fini'; }
    else if (this.mode === 'pince') this.mode = this.doigts.size === 1 ? 'glisse' : 'fini';
  }

  /** Oublie les doigts posés (changement d'écran, fenêtre ouverte par-dessus). */
  oublier(): void { this.sansLong(); this.doigts.clear(); this.mode = 'fini'; }
  detruire(): void { this.oublier(); this.fin.abort(); }
}
