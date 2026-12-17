import { esc, flagBox, page } from '../engine.js';
import type { ChallengeTemplate } from '../types.js';

/** Recon: secrets left in places the UI never shows. */
export const recon: ChallengeTemplate = {
  id: 'recon',
  category: 'WEB',
  theory: {
    en: `Before attacking anything, look at what the application already gives away. The browser receives much more than what is rendered: HTML comments, response headers, and files meant for robots (robots.txt, sitemap.xml) often reveal hidden paths, debug data or secrets.

Tools: "View page source" (Ctrl+U), the Network tab of the developer tools (F12) to read response headers, and simply requesting well-known files.

Fix: never ship secrets to the client, strip debug output in production, and remember that robots.txt is public — it is a list of interesting places, not a protection.`,
    fr: `Avant d'attaquer quoi que ce soit, regarde ce que l'application révèle déjà. Le navigateur reçoit bien plus que ce qui est affiché : commentaires HTML, en-têtes de réponse, fichiers destinés aux robots (robots.txt, sitemap.xml) qui dévoilent souvent des chemins cachés, des données de debug ou des secrets.

Outils : « Afficher le code source » (Ctrl+U), l'onglet Réseau des outils de développement (F12) pour lire les en-têtes, et la simple requête de fichiers bien connus.

Correctif : ne jamais envoyer de secret au client, retirer le debug en production, et se rappeler que robots.txt est public — c'est une liste d'endroits intéressants, pas une protection.`,
  },
  variants: [
    {
      title: { en: 'Recon: what the page source says', fr: 'Reconnaissance : ce que dit le code source' },
      brief: {
        en: 'The developers of this landing page left something behind. Find the flag without guessing any URL.',
        fr: 'Les développeurs de cette page ont oublié quelque chose. Trouve le flag sans deviner d\'URL.',
      },
      hints: [
        { en: 'What the browser renders is not everything it received.', fr: 'Ce que le navigateur affiche n\'est pas tout ce qu\'il a reçu.' },
        { en: 'Open the sandbox in a new tab and view the page source (Ctrl+U). Look for HTML comments.', fr: 'Ouvre le sandbox dans un nouvel onglet et affiche le code source (Ctrl+U). Cherche les commentaires HTML.' },
      ],
      solution: {
        en: 'The flag is in an HTML comment (<!-- TODO ... -->) in the page source. Fix: remove comments and debug notes from production builds (minifiers can strip them).',
        fr: 'Le flag est dans un commentaire HTML (<!-- TODO ... -->) du code source. Correctif : retirer commentaires et notes de debug des builds de production (les minifieurs le font).',
      },
    },
    {
      title: { en: 'Recon: talking headers', fr: 'Reconnaissance : des en-têtes bavards' },
      brief: {
        en: 'The status page looks harmless. The server, however, says more than the page does.',
        fr: 'La page de statut semble anodine. Le serveur, lui, en dit plus que la page.',
      },
      hints: [
        { en: 'HTTP responses have headers you never see on screen.', fr: 'Les réponses HTTP ont des en-têtes invisibles à l\'écran.' },
        { en: 'Open devtools (F12) → Network, click the "status" request and read the response headers.', fr: 'Ouvre les devtools (F12) → Réseau, clique sur la requête « status » et lis les en-têtes de réponse.' },
      ],
      solution: {
        en: 'The /status response carries a custom header X-Debug-Token containing the flag. Fix: never put secrets or debug data in headers; review headers added by frameworks and proxies.',
        fr: 'La réponse /status contient un en-tête X-Debug-Token avec le flag. Correctif : jamais de secret ni de debug dans les en-têtes ; auditer ceux ajoutés par frameworks et proxies.',
      },
    },
    {
      title: { en: 'Recon: robots.txt is not a lock', fr: 'Reconnaissance : robots.txt n\'est pas un cadenas' },
      brief: {
        en: 'The company asked search engines not to index a few directories. Ask the site where they are.',
        fr: 'L\'entreprise a demandé aux moteurs de recherche de ne pas indexer certains dossiers. Demande au site lesquels.',
      },
      hints: [
        { en: 'Crawlers read a well-known text file at the root of every site.', fr: 'Les robots lisent un fichier texte bien connu à la racine de chaque site.' },
        { en: 'Request robots.txt (relative to the sandbox root) and visit the disallowed path.', fr: 'Demande robots.txt (à la racine du sandbox) et visite le chemin interdit.' },
      ],
      solution: {
        en: 'robots.txt lists "Disallow: /backup-<id>". That page is not protected and shows the flag. Fix: protect sensitive pages with authentication; robots.txt only advertises them.',
        fr: 'robots.txt liste « Disallow: /backup-<id> ». Cette page n\'est pas protégée et affiche le flag. Correctif : protéger les pages sensibles par authentification ; robots.txt ne fait que les annoncer.',
      },
    },
    {
      title: { en: 'Recon: the forgotten sitemap', fr: 'Reconnaissance : le sitemap oublié' },
      brief: {
        en: 'Every page is linked from the menu — or is it? Find the page nobody links to.',
        fr: 'Toutes les pages sont dans le menu — vraiment ? Trouve la page que personne ne lie.',
      },
      hints: [
        { en: 'Search engines also get a full list of pages, in XML.', fr: 'Les moteurs de recherche reçoivent aussi une liste complète des pages, en XML.' },
        { en: 'Request sitemap.xml and compare it with the menu.', fr: 'Demande sitemap.xml et compare avec le menu.' },
      ],
      solution: {
        en: 'sitemap.xml lists an unlinked page /internal-<id> which displays the flag. Fix: generate sitemaps from public routes only and require auth for internal pages.',
        fr: 'sitemap.xml liste une page non liée /internal-<id> qui affiche le flag. Correctif : générer les sitemaps depuis les routes publiques uniquement et protéger les pages internes.',
      },
    },
  ],
  handle(req, ctx) {
    const hidden = ctx.token('recon-path', 8);
    const menu = `<p><a href="./">Home</a> · <a href="status">Status</a> · <a href="about">About</a></p>`;
    switch (req.path) {
      case '/':
        return {
          html: page(
            'Nimbus Corp',
            `${menu}<div class="card"><h1>Welcome to Nimbus Corp</h1><p>We build clouds. Nothing to see here.</p></div>${
              ctx.variant === 0 ? `\n<!-- TODO before launch: remove debug flag ${esc(ctx.flag)} -->\n` : '<!-- nothing interesting in this comment -->'
            }`
          ),
        };
      case '/status':
        return {
          headers: (ctx.variant === 1 ? { 'X-Debug-Token': ctx.flag } : { 'X-Powered-By': 'NimbusOS' }) as Record<string, string>,
          html: page('Nimbus Corp', `${menu}<div class="card"><h2>Status</h2><p class="ok">All systems operational.</p></div>`),
        };
      case '/about':
        return { html: page('Nimbus Corp', `${menu}<div class="card"><h2>About</h2><p>Founded in 2027.</p></div>`) };
      case '/robots.txt':
        return { text: `User-agent: *\n${ctx.variant === 2 ? `Disallow: /backup-${hidden}\n` : 'Disallow:\n'}` };
      case '/sitemap.xml':
        return {
          headers: { 'Content-Type': 'application/xml; charset=utf-8' },
          text: `<?xml version="1.0"?>\n<urlset><url><loc>./</loc></url><url><loc>./status</loc></url><url><loc>./about</loc></url>${
            ctx.variant === 3 ? `<url><loc>./internal-${hidden}</loc></url>` : ''
          }</urlset>`,
        };
      default:
        if ((ctx.variant === 2 && req.path === `/backup-${hidden}`) || (ctx.variant === 3 && req.path === `/internal-${hidden}`)) {
          return { html: page('Nimbus Corp', `<div class="card"><h2>Internal</h2>${flagBox(ctx.flag)}</div>`) };
        }
        return { status: 404, html: page('Nimbus Corp', `${menu}<div class="card err">404 — not found</div>`) };
    }
  },
};
