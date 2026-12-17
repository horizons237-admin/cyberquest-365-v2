import { esc, page } from '../engine.js';
import type { ChallengeTemplate } from '../types.js';

const CALL = String.raw`(?:alert|confirm|prompt|print)\s*(?:\(|\x60)`;
const HTML_CONTEXT = [
  new RegExp(String.raw`<script\b[^>]*>[\s\S]*?${CALL}`, 'i'),
  new RegExp(String.raw`<[a-z][\w-]*\b[^>]*\son[a-z]+\s*=\s*[^>]*${CALL}`, 'i'),
  new RegExp(String.raw`<a\b[^>]*href\s*=\s*["']?\s*javascript:[^>]*${CALL}`, 'i'),
];
// Inside value="…" the payload must close the quote before adding a handler.
const ATTR_CONTEXT = new RegExp(String.raw`"[^>]*?(?:\s|")on[a-z]+\s*=[^>]*${CALL}`, 'i');

/** How each variant "sanitises" the search term and where it is reflected. */
function reflect(variant: number, q: string): { html: string; executes: boolean } {
  switch (variant) {
    case 0:
      return { html: `<p>Results for: <b>${q}</b></p>`, executes: HTML_CONTEXT.some((r) => r.test(q)) };
    case 1: {
      const out = q.replace('<script>', '').replace('</script>', '');
      return { html: `<p>Results for: <b>${out}</b></p>`, executes: HTML_CONTEXT.some((r) => r.test(out)) };
    }
    case 2: {
      let out = q;
      while (/<script/i.test(out)) out = out.replace(/<script/gi, '');
      return { html: `<p>Results for: <b>${out}</b></p>`, executes: HTML_CONTEXT.some((r) => r.test(out)) };
    }
    default: {
      const out = q.replace(/</g, '&lt;').replace(/>/g, '&gt;');
      return {
        html: `<p><input name="q" value="${out}" size="40"> <button>Search again</button></p>`,
        executes: ATTR_CONTEXT.test(out),
      };
    }
  }
}

/** Hook installed before reflected content: proves execution and reveals the flag. */
function hook(flag: string): string {
  return `<script>(function(){var f=${JSON.stringify(flag)};function win(){var d=document.createElement('div');d.className='card';d.innerHTML='<p class="ok">XSS executed! Your flag:</p><p class="flag"></p>';d.querySelector('.flag').textContent=f;(document.querySelector('main')||document.body).prepend(d);}
['alert','confirm','prompt','print'].forEach(function(n){window[n]=function(){win();};});})();</script>`;
}

export const xss: ChallengeTemplate = {
  id: 'xss',
  category: 'WEB',
  theory: {
    en: `Cross-site scripting (XSS) happens when a page puts user input into HTML without encoding it. The browser cannot tell the developer's markup from the attacker's, so <script>, event handlers (onerror, onload, onfocus…) or javascript: links run as if the site wrote them — with access to the user's session and data.

Filters that remove "<script>" once, or block one keyword, are easy to bypass: other tags have event handlers, case changes, and input reflected inside an attribute only needs a quote to break out.

Goal in this sandbox: make the page call alert() (or confirm/prompt/print) through your injected input.

Fix: context-aware output encoding (HTML body, attribute, JS, URL), templating engines that escape by default, and a strict Content-Security-Policy as a second layer.`,
    fr: `Le cross-site scripting (XSS) survient quand une page insère une saisie dans le HTML sans l'encoder. Le navigateur ne distingue pas le balisage du développeur de celui de l'attaquant : <script>, gestionnaires d'événements (onerror, onload, onfocus…) ou liens javascript: s'exécutent comme si le site les avait écrits — avec accès à la session et aux données de l'utilisateur.

Les filtres qui retirent « <script> » une fois, ou bloquent un mot-clé, se contournent facilement : d'autres balises ont des gestionnaires d'événements, la casse change, et une saisie reflétée dans un attribut n'a besoin que d'un guillemet pour en sortir.

Objectif dans ce sandbox : faire appeler alert() (ou confirm/prompt/print) par la page via ta saisie injectée.

Correctif : encodage de sortie adapté au contexte (corps HTML, attribut, JS, URL), moteurs de templates qui échappent par défaut, et une Content-Security-Policy stricte en seconde couche.`,
  },
  variants: [
    {
      title: { en: 'XSS: when your text becomes code', fr: 'XSS : quand ton texte devient du code' },
      brief: { en: 'The search page repeats what you type. Make it run alert().', fr: 'La page de recherche répète ce que tu tapes. Fais-lui exécuter alert().' },
      hints: [
        { en: 'Search for <b>bold</b>. Is it rendered as HTML?', fr: 'Cherche <b>gras</b>. Est-ce rendu en HTML ?' },
        { en: 'Search for <script>alert(1)</script>', fr: 'Cherche <script>alert(1)</script>' },
      ],
      solution: {
        en: 'q=<script>alert(1)</script> is inserted verbatim and executes. Fix: HTML-encode output (&lt; &gt; &amp; &quot; &#39;).',
        fr: 'q=<script>alert(1)</script> est inséré tel quel et s\'exécute. Correctif : encoder la sortie HTML (&lt; &gt; &amp; &quot; &#39;).',
      },
    },
    {
      title: { en: 'XSS: the <script> filter', fr: 'XSS : le filtre <script>' },
      brief: { en: 'The developer now removes <script> and </script>. Run alert() anyway.', fr: 'Le développeur retire maintenant <script> et </script>. Exécute alert() quand même.' },
      hints: [
        { en: 'Is the filter case-sensitive? Does it run more than once?', fr: 'Le filtre est-il sensible à la casse ? Passe-t-il plusieurs fois ?' },
        { en: 'Other tags run code too: <img src=x onerror=alert(1)>', fr: 'D\'autres balises exécutent du code : <img src=x onerror=alert(1)>' },
      ],
      solution: {
        en: '<img src=x onerror=alert(1)> (or <ScRiPt>alert(1)</ScRiPt>) bypasses the filter. Fix: encode output instead of removing tags.',
        fr: '<img src=x onerror=alert(1)> (ou <ScRiPt>alert(1)</ScRiPt>) contourne le filtre. Correctif : encoder la sortie au lieu de retirer des balises.',
      },
    },
    {
      title: { en: 'XSS: no script tags at all', fr: 'XSS : plus aucune balise script' },
      brief: { en: 'Every "<script" is removed, in any case, repeatedly. Run alert() anyway.', fr: 'Chaque « <script » est retiré, toutes casses, en boucle. Exécute alert() quand même.' },
      hints: [
        { en: 'You do not need a script tag to run JavaScript.', fr: 'Pas besoin de balise script pour exécuter du JavaScript.' },
        { en: 'Event handlers: <svg onload=alert(1)> or <img src=x onerror=alert(1)>', fr: 'Gestionnaires d\'événements : <svg onload=alert(1)> ou <img src=x onerror=alert(1)>' },
      ],
      solution: {
        en: '<svg onload=alert(1)> runs without any script tag. Blocking tags one by one never ends. Fix: output encoding + CSP.',
        fr: '<svg onload=alert(1)> s\'exécute sans balise script. Bloquer les balises une à une ne finit jamais. Correctif : encodage de sortie + CSP.',
      },
    },
    {
      title: { en: 'XSS: breaking out of an attribute', fr: 'XSS : sortir d\'un attribut' },
      brief: { en: '< and > are encoded now. Your term is reflected inside value="…". Run alert() anyway.', fr: '< et > sont encodés. Ton terme est reflété dans value="…". Exécute alert() quand même.' },
      hints: [
        { en: 'You are inside an attribute. Which character ends it?', fr: 'Tu es dans un attribut. Quel caractère le termine ?' },
        { en: 'Close the value with " and add an event handler: " autofocus onfocus="alert(1)', fr: 'Ferme la valeur avec " et ajoute un gestionnaire : " autofocus onfocus="alert(1)' },
      ],
      solution: {
        en: 'q=" autofocus onfocus="alert(1) closes value and adds an onfocus handler that fires immediately. Fix: attribute encoding must include quotes (&quot;).',
        fr: 'q=" autofocus onfocus="alert(1) ferme value et ajoute un onfocus déclenché immédiatement. Correctif : l\'encodage d\'attribut doit inclure les guillemets (&quot;).',
      },
    },
  ],
  handle(req, ctx) {
    if (req.path !== '/' && req.path !== '/search') return { status: 404, html: page('FindIt', '<div class="card err">404</div>') };
    const q = req.query.q;
    const form = `<form action="search"><input name="q" placeholder="Search…" size="40"> <button>Search</button></form>`;
    if (q === undefined) return { html: page('FindIt', `<div class="card"><h2>FindIt search</h2>${form}</div>`) };
    const r = reflect(ctx.variant, q.slice(0, 500));
    const body = ctx.variant === 3 ? `<form action="search">${r.html}</form>` : `${form}${r.html}<p>No results.</p>`;
    return { html: page('FindIt', `<div class="card"><h2>FindIt search</h2>${body}</div><p><small>Searched: <code>${esc(q.slice(0, 80))}</code></small></p>`, r.executes ? hook(ctx.flag) : '') };
  },
};
