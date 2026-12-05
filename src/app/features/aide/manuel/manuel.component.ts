// manuel.component.ts — manuel d'utilisation (page publique, sans connexion)
import { Component, HostListener, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Meta, Title } from '@angular/platform-browser';
import { Subscription } from 'rxjs';
import { environment } from 'src/environments/environment';
import { Bloc, GROUPES, MANUEL_VERSION, RoleMin } from './manuel.content';

const norm = (s: string) => (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const NIVEAU: Record<RoleMin, number> = { CAISSIER: 1, GERANT: 2, ADMIN: 3 };
const blocTexte = (b: Bloc) => [b.v ?? '', ...(b.items ?? []), ...(b.cols ?? []), ...(b.rows ?? []).flat()].join(' ');

// Index de recherche et numérotation, calculés une seule fois
const INDEX = new Map<string, string>();
const NUMERO = new Map<string, number>();
let n = 0;
for (const g of GROUPES) for (const s of g.sections) {
  INDEX.set(s.id, norm([s.titre, s.resume, ...s.blocs.map(blocTexte)].join(' ')));
  NUMERO.set(s.id, ++n);
}

@Component({
  selector: 'app-manuel',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <header class="man-hero">
      <div class="man-wrap">
        <div class="man-hero-top">
          <span class="man-brand"><i class="fa-solid fa-store me-2"></i>{{ appName }}</span>
          <a routerLink="/" class="man-btn man-btn-ghost man-noprint">
            <i class="fa-solid fa-arrow-left me-1"></i>Retour à l'application
          </a>
        </div>
        <h1>Manuel d'utilisation</h1>
        <p class="man-lead">Caisse, catalogue, stocks, approvisionnements, inventaires et suivi de l'activité — pour tablette et ordinateur.</p>
        <div class="man-meta">Version {{ version }}</div>

        <div class="man-cards man-noprint">
          @for (c of cartes; track c.v) {
            <button type="button" class="man-card" (click)="choisirProfil(c.v)">
              <i class="fa-solid {{ c.icone }}"></i>
              <span><strong>{{ c.titre }}</strong><small>{{ c.texte }}</small></span>
              <i class="fa-solid fa-chevron-right man-card-go"></i>
            </button>
          }
        </div>
      </div>
    </header>

    <div class="man-toolbar man-noprint">
      <div class="man-wrap man-toolbar-in">
        <button type="button" class="man-btn man-menu-btn" (click)="navOuvert.set(!navOuvert())">
          <i class="fa-solid fa-list me-1"></i>Sommaire
        </button>
        <div class="man-search">
          <i class="fa-solid fa-magnifying-glass"></i>
          <input type="search" placeholder="Rechercher dans le manuel (ex. conditionnement, inventaire, F9)…"
                 [value]="q()" (input)="q.set($any($event.target).value)" />
        </div>
        <div class="man-chips" role="group" aria-label="Profil">
          @for (p of profils; track p.v) {
            <button type="button" class="man-chip" [class.on]="profil() === p.v" (click)="profil.set(p.v)">{{ p.l }}</button>
          }
        </div>
        <button type="button" class="man-btn" (click)="imprimer()"
                title="Pour un manuel complet, choisissez « Tous » et videz la recherche">
          <i class="fa-solid fa-print me-1"></i>Imprimer / PDF
        </button>
      </div>
    </div>

    <div class="man-wrap man-body">

      <nav class="man-nav man-noprint" [class.open]="navOuvert()" aria-label="Sommaire">
        @for (g of groupes(); track g.titre) {
          <div class="man-nav-group">{{ g.titre }}</div>
          @for (s of g.sections; track s.id) {
            <button type="button" class="man-nav-link" [class.actif]="actif() === s.id" (click)="aller(s.id)">
              <span class="man-nav-n">{{ numero(s.id) }}</span>{{ s.titre }}
            </button>
          }
        }
      </nav>

      <main>
        <div class="man-count man-noprint">
          {{ nbSections() }} section(s) affichée(s)
          @if (q() || profil() !== 'TOUS') {
            · <button type="button" class="man-link" (click)="reinitialiser()">Tout afficher</button>
          }
        </div>

        @for (g of groupes(); track g.titre) {
          @for (s of g.sections; track s.id) {
            <section class="man-section" [id]="s.id">
              <div class="man-sec-head">
                <span class="man-ico"><i class="fa-solid {{ s.icone }}"></i></span>
                <div class="man-sec-t">
                  <div class="man-sec-g">{{ g.titre }} · {{ numero(s.id) }}</div>
                  <h2>{{ s.titre }}</h2>
                </div>
                <span class="man-role r-{{ s.role }}">{{ roleLabel(s.role) }}</span>
              </div>
              <p class="man-resume" [innerHTML]="fmt(s.resume)"></p>

              @for (b of s.blocs; track $index) {
                @switch (b.t) {
                  @case ('p') { <p class="man-p" [innerHTML]="fmt(b.v ?? '')"></p> }
                  @case ('h') { <h3 class="man-h">{{ b.v }}</h3> }
                  @case ('steps') {
                    <ol class="man-steps">
                      @for (i of b.items ?? []; track $index) { <li [innerHTML]="fmt(i)"></li> }
                    </ol>
                  }
                  @case ('list') {
                    <ul class="man-list">
                      @for (i of b.items ?? []; track $index) { <li [innerHTML]="fmt(i)"></li> }
                    </ul>
                  }
                  @case ('table') {
                    <div class="man-table">
                      <table>
                        <thead><tr>@for (c of b.cols ?? []; track $index) { <th>{{ c }}</th> }</tr></thead>
                        <tbody>
                          @for (r of b.rows ?? []; track $index) {
                            <tr>@for (c of r; track $index) { <td [innerHTML]="fmt(c)"></td> }</tr>
                          }
                        </tbody>
                      </table>
                    </div>
                  }
                  @default {
                    <div class="man-callout c-{{ b.t }}">
                      <div class="man-callout-t">{{ callout(b.t) }}</div>
                      <div [innerHTML]="fmt(b.v ?? '')"></div>
                    </div>
                  }
                }
              }
            </section>
          }
        } @empty {
          <div class="man-vide">
            <i class="fa-solid fa-magnifying-glass"></i>
            <p>Aucune section ne correspond à votre recherche.</p>
            <button type="button" class="man-btn" (click)="reinitialiser()">Tout afficher</button>
          </div>
        }

        <footer class="man-foot">
          {{ appName }} · Manuel d'utilisation · Version {{ version }}
          @if (appTel) { <br />Assistance : {{ appTel }} }
        </footer>
      </main>
    </div>

    @if (hautVisible()) {
      <button type="button" class="man-top man-noprint" (click)="haut()" aria-label="Haut de page">
        <i class="fa-solid fa-arrow-up"></i>
      </button>
    }
  `,
  styles: [`
    :host { display:block; --p: var(--sm-primary, #0F6E56); --pl: var(--sm-primary-lt, #E1F5EE); --pd: var(--sm-primary-dk, #085041);
            --txt:#1f2937; --mut:#6b7280; --bord:#e5e7eb; background:#f6f8f7; color:var(--txt); min-height:100vh;
            font-size:15px; line-height:1.65; }
    .man-wrap { max-width:1240px; margin:0 auto; padding:0 20px; }

    /* En-tête */
    .man-hero { background:linear-gradient(135deg, var(--pd), var(--p)); color:#fff; padding:22px 0 30px; }
    .man-hero-top { display:flex; justify-content:space-between; align-items:center; margin-bottom:26px; }
    .man-brand { font-weight:600; font-size:1.05rem; }
    .man-hero h1 { font-size:2.1rem; font-weight:700; margin:0 0 6px; }
    .man-lead { max-width:720px; opacity:.92; margin:0 0 6px; font-size:1.05rem; }
    .man-meta { opacity:.75; font-size:.85rem; }
    .man-cards { display:grid; grid-template-columns:repeat(auto-fit,minmax(250px,1fr)); gap:12px; margin-top:22px; }
    .man-card { display:flex; align-items:center; gap:14px; text-align:left; background:rgba(255,255,255,.12); color:#fff;
                border:1px solid rgba(255,255,255,.28); border-radius:12px; padding:14px 16px; cursor:pointer; min-height:64px; }
    .man-card:hover { background:rgba(255,255,255,.2); }
    .man-card > i:first-child { font-size:1.4rem; width:28px; text-align:center; }
    .man-card span { display:flex; flex-direction:column; flex:1; }
    .man-card small { opacity:.85; }
    .man-card-go { opacity:.7; }

    /* Boutons */
    .man-btn { display:inline-flex; align-items:center; min-height:42px; padding:0 14px; border-radius:8px; border:1px solid var(--bord);
               background:#fff; color:var(--txt); font-size:.9rem; cursor:pointer; text-decoration:none; white-space:nowrap; }
    .man-btn:hover { border-color:var(--p); color:var(--pd); }
    .man-btn-ghost { background:rgba(255,255,255,.14); color:#fff; border-color:rgba(255,255,255,.35); }
    .man-btn-ghost:hover { background:rgba(255,255,255,.24); color:#fff; border-color:#fff; }
    .man-link { background:none; border:0; color:var(--p); text-decoration:underline; cursor:pointer; padding:0; }

    /* Barre d'outils */
    .man-toolbar { position:sticky; top:0; z-index:30; background:#fff; border-bottom:1px solid var(--bord); box-shadow:0 1px 4px rgba(0,0,0,.05); }
    .man-toolbar-in { display:flex; flex-wrap:wrap; gap:10px; align-items:center; padding-top:10px; padding-bottom:10px; }
    .man-search { position:relative; flex:1 1 280px; }
    .man-search i { position:absolute; left:12px; top:50%; transform:translateY(-50%); color:var(--mut); }
    .man-search input { width:100%; min-height:42px; padding:0 12px 0 36px; border:1px solid var(--bord); border-radius:8px; font-size:.92rem; }
    .man-search input:focus { outline:2px solid var(--pl); border-color:var(--p); }
    .man-chips { display:flex; gap:6px; flex-wrap:wrap; }
    .man-chip { min-height:42px; padding:0 12px; border-radius:20px; border:1px solid var(--bord); background:#fff; cursor:pointer; font-size:.86rem; }
    .man-chip.on { background:var(--p); border-color:var(--p); color:#fff; }
    .man-menu-btn { display:none; }

    /* Corps */
    .man-body { display:grid; grid-template-columns:270px minmax(0,1fr); gap:28px; padding-top:22px; padding-bottom:40px; }
    .man-nav { position:sticky; top:78px; align-self:start; max-height:calc(100vh - 96px); overflow:auto; background:#fff;
               border:1px solid var(--bord); border-radius:12px; padding:12px 8px; }
    .man-nav-group { font-size:.72rem; text-transform:uppercase; letter-spacing:.06em; color:var(--mut); font-weight:600; padding:12px 10px 4px; }
    .man-nav-link { display:flex; align-items:center; gap:8px; width:100%; text-align:left; background:none; border:0; border-radius:8px;
                    padding:8px 10px; min-height:38px; cursor:pointer; font-size:.88rem; color:var(--txt); }
    .man-nav-link:hover { background:#f3f4f6; }
    .man-nav-link.actif { background:var(--pl); color:var(--pd); font-weight:600; }
    .man-nav-n { flex:0 0 22px; font-size:.75rem; color:var(--mut); }
    .man-count { color:var(--mut); font-size:.85rem; margin-bottom:12px; }

    /* Sections */
    .man-section { background:#fff; border:1px solid var(--bord); border-radius:12px; padding:22px 26px; margin-bottom:18px; scroll-margin-top:92px; }
    .man-sec-head { display:flex; align-items:center; gap:14px; margin-bottom:10px; }
    .man-ico { flex:0 0 44px; height:44px; border-radius:12px; background:var(--pl); color:var(--pd); display:flex; align-items:center; justify-content:center; font-size:1.15rem; }
    .man-sec-t { flex:1; min-width:0; }
    .man-sec-g { font-size:.72rem; text-transform:uppercase; letter-spacing:.05em; color:var(--mut); }
    .man-sec-head h2 { font-size:1.3rem; font-weight:700; margin:0; }
    .man-role { font-size:.72rem; padding:3px 10px; border-radius:20px; white-space:nowrap; font-weight:600; }
    .r-CAISSIER { background:#dcfce7; color:#166534; }
    .r-GERANT { background:#e0e7ff; color:#3730a3; }
    .r-ADMIN { background:#fee2e2; color:#991b1b; }
    .man-resume { color:var(--mut); font-size:1rem; margin:0 0 14px; padding-bottom:14px; border-bottom:1px solid var(--bord); }
    .man-p { margin:0 0 12px; }
    .man-h { font-size:1.02rem; font-weight:700; color:var(--pd); margin:20px 0 8px; }
    .man-list, .man-steps { margin:0 0 14px; padding-left:22px; }
    .man-list li, .man-steps li { margin-bottom:6px; }
    .man-steps { counter-reset:s; list-style:none; padding-left:0; }
    .man-steps li { counter-increment:s; position:relative; padding-left:38px; min-height:28px; }
    .man-steps li::before { content:counter(s); position:absolute; left:0; top:0; width:26px; height:26px; border-radius:50%;
                            background:var(--p); color:#fff; font-size:.8rem; font-weight:600; display:flex; align-items:center; justify-content:center; }

    /* Tableaux */
    .man-table { overflow-x:auto; margin:6px 0 16px; border:1px solid var(--bord); border-radius:10px; }
    .man-table table { width:100%; border-collapse:collapse; font-size:.9rem; }
    .man-table th { background:#f3f4f6; text-align:left; padding:9px 12px; font-weight:600; white-space:nowrap; }
    .man-table td { padding:9px 12px; border-top:1px solid var(--bord); vertical-align:top; }
    .man-table tbody tr:nth-child(even) td { background:#fafafa; }

    /* Encadrés */
    .man-callout { border-left:4px solid; border-radius:8px; padding:10px 14px; margin:12px 0 16px; font-size:.93rem; }
    .man-callout-t { font-weight:700; font-size:.78rem; text-transform:uppercase; letter-spacing:.05em; margin-bottom:2px; }
    .c-tip  { background:#ecfdf5; border-color:#059669; } .c-tip  .man-callout-t { color:#047857; }
    .c-info { background:#eff6ff; border-color:#2563eb; } .c-info .man-callout-t { color:#1d4ed8; }
    .c-warn { background:#fffbeb; border-color:#d97706; } .c-warn .man-callout-t { color:#b45309; }
    .c-ex   { background:#f5f3ff; border-color:#7c3aed; } .c-ex   .man-callout-t { color:#6d28d9; }

    :host ::ng-deep kbd { font-family:ui-monospace, Consolas, monospace; font-size:.82em; background:#f3f4f6; border:1px solid #d1d5db;
                          border-bottom-width:2px; border-radius:5px; padding:1px 6px; white-space:nowrap; }

    .man-vide { text-align:center; color:var(--mut); padding:48px 0; }
    .man-vide i { font-size:2rem; opacity:.4; }
    .man-foot { text-align:center; color:var(--mut); font-size:.82rem; padding:20px 0 0; }
    .man-top { position:fixed; right:20px; bottom:20px; width:48px; height:48px; border-radius:50%; border:0; background:var(--p); color:#fff;
               box-shadow:0 4px 12px rgba(0,0,0,.25); cursor:pointer; z-index:40; }

    /* Tablette et mobile */
    @media (max-width: 991.98px) {
      .man-body { grid-template-columns:1fr; }
      .man-nav { display:none; position:static; max-height:none; }
      .man-nav.open { display:block; }
      .man-menu-btn { display:inline-flex; }
      .man-hero h1 { font-size:1.7rem; }
      .man-section { padding:18px 16px; }
      .man-sec-head { flex-wrap:wrap; }
    }

    /* Impression / PDF */
    @media print {
      :host { background:#fff; font-size:11pt; }
      .man-noprint { display:none !important; }
      .man-hero { background:none; color:#000; padding:0 0 10px; border-bottom:2px solid #000; }
      .man-body { display:block; padding-top:10px; }
      .man-wrap { max-width:none; padding:0; }
      .man-section { border:0; padding:0; margin-bottom:16px; border-radius:0; }
      .man-callout, .man-table tr, .man-steps li { break-inside:avoid; }
      .man-h { break-after:avoid; }
    }
  `],
})
export class ManuelComponent implements OnInit, OnDestroy {
  private meta = inject(Meta);
  private titre = inject(Title);
  private route = inject(ActivatedRoute);
  private sub?: Subscription;
  private raf = 0;
  private memo = new Map<string, string>();

  readonly appName = environment.app_name;
  readonly appTel = environment.app_tel;
  readonly version = MANUEL_VERSION;

  q = signal('');
  profil = signal<'TOUS' | RoleMin>('TOUS');
  actif = signal('');
  navOuvert = signal(false);
  hautVisible = signal(false);

  readonly profils: { v: 'TOUS' | RoleMin; l: string }[] = [
    { v: 'TOUS', l: 'Tous' }, { v: 'CAISSIER', l: 'Caissier' }, { v: 'GERANT', l: 'Gérant' }, { v: 'ADMIN', l: 'Administrateur' },
  ];
  readonly cartes: { v: RoleMin; icone: string; titre: string; texte: string }[] = [
    { v: 'CAISSIER', icone: 'fa-cash-register', titre: 'Caissier', texte: 'Encaisser, scanner, imprimer un reçu' },
    { v: 'GERANT', icone: 'fa-boxes-stacked', titre: 'Gérant', texte: 'Articles, stocks, approvisionnements, inventaires' },
    { v: 'ADMIN', icone: 'fa-user-shield', titre: 'Administrateur', texte: "Comptes, journal d'activité, marges" },
  ];

  groupes = computed(() => {
    const mots = norm(this.q()).split(/\s+/).filter(Boolean);
    const pf = this.profil();
    return GROUPES
      .map(g => ({
        ...g,
        sections: g.sections.filter(s =>
          (pf === 'TOUS' || NIVEAU[s.role] <= NIVEAU[pf]) &&
          mots.every(m => INDEX.get(s.id)!.includes(m))),
      }))
      .filter(g => g.sections.length);
  });
  nbSections = computed(() => this.groupes().reduce((t, g) => t + g.sections.length, 0));

  ngOnInit(): void {
    this.titre.setTitle(`Manuel d'utilisation · ${this.appName}`);
    this.meta.addTag({ name: 'robots', content: 'noindex, nofollow' });   // page publique, non référencée
    this.sub = this.route.fragment.subscribe(f => { if (f) setTimeout(() => this.aller(f), 200); });
  }
  ngOnDestroy(): void {
    this.sub?.unsubscribe();
    this.meta.removeTag("name='robots'");
    if (this.raf) cancelAnimationFrame(this.raf);
  }

  numero(id: string): number { return NUMERO.get(id) ?? 0; }
  roleLabel(r: RoleMin): string { return r === 'CAISSIER' ? 'Tous les profils' : r === 'GERANT' ? 'Gérant · Admin' : 'Administrateur'; }
  callout(t: string): string { return t === 'tip' ? 'Astuce' : t === 'info' ? 'À savoir' : t === 'warn' ? 'Attention' : 'Exemple'; }

  // **gras** et `touche` : le texte est échappé avant la mise en forme
  fmt(s: string): string {
    const m = this.memo.get(s);
    if (m !== undefined) return m;
    const html = s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/`(.+?)`/g, '<kbd>$1</kbd>');
    this.memo.set(s, html);
    return html;
  }

  choisirProfil(p: RoleMin): void {
    this.q.set('');
    this.profil.set(p);
    setTimeout(() => this.aller('demarrage'), 50);
  }
  reinitialiser(): void { this.q.set(''); this.profil.set('TOUS'); }

  aller(id: string): void {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    this.actif.set(id);
    this.navOuvert.set(false);
  }
  haut(): void { window.scrollTo({ top: 0, behavior: 'smooth' }); }
  imprimer(): void { window.print(); }

  // Section active du sommaire pendant le défilement
  @HostListener('window:scroll')
  onScroll(): void {
    if (this.raf) return;
    this.raf = requestAnimationFrame(() => {
      this.raf = 0;
      this.hautVisible.set(window.scrollY > 600);
      let cur = '';
      for (const g of this.groupes()) for (const s of g.sections) {
        const el = document.getElementById(s.id);
        if (el && el.getBoundingClientRect().top <= 140) cur = s.id;
      }
      if (cur && cur !== this.actif()) this.actif.set(cur);
    });
  }
}