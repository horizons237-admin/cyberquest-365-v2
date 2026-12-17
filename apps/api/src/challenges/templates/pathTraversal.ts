import { posix } from 'path';
import { esc, page } from '../engine.js';
import type { ChallengeCtx, ChallengeTemplate } from '../types.js';

const BASE = '/srv/app/files';

function fs(ctx: ChallengeCtx): Record<string, string> {
  return {
    '/srv/app/files/report.txt': 'Q4 report: revenue up 12%. Nothing confidential here.',
    '/srv/app/files/notes.txt': 'TODO: move /srv/app/flag.txt somewhere safer, it sits right next to the files/ folder.',
    '/srv/app/flag.txt': ctx.flag,
    '/etc/passwd': 'root:x:0:0:root:/root:/bin/bash\nwww-data:x:33:33::/var/www:/usr/sbin/nologin',
  };
}

/** Each variant resolves the requested name with a different (flawed) defence. */
function resolve(variant: number, file: string): { path: string } | { error: string } {
  switch (variant) {
    case 0:
      return { path: posix.join(BASE, file) };
    case 1:
      return { path: posix.join(BASE, file.replace(/\.\.\//g, '')) };
    case 2: {
      if (file.includes('..')) return { error: 'Path traversal attempt blocked.' };
      let decoded: string;
      try {
        decoded = decodeURIComponent(file);
      } catch {
        return { error: 'Bad encoding.' };
      }
      return { path: posix.join(BASE, decoded) };
    }
    default:
      if (file.includes('..')) return { error: 'Path traversal attempt blocked.' };
      return { path: posix.resolve(BASE, file) };
  }
}

export const pathTraversal: ChallengeTemplate = {
  id: 'path-traversal',
  category: 'WEB',
  theory: {
    en: `When a server builds a file path from user input, "../" climbs out of the intended folder: files/../flag.txt is flag.txt. Naive defences fail in classic ways — removing "../" only once (....// becomes ../), checking before decoding (%252e%252e%252f is decoded later into ../), or forgetting that an absolute path replaces the base directory (path.resolve(base, "/etc/passwd")).

Fix: never use raw input as a path. Map ids to files from an allow-list, or canonicalise the final path (fully decoded, resolved) and verify it still starts with the base directory before opening it.`,
    fr: `Quand un serveur construit un chemin de fichier à partir d'une saisie, « ../ » sort du dossier prévu : files/../flag.txt, c'est flag.txt. Les défenses naïves échouent de façon classique — retirer « ../ » une seule fois (....// redevient ../), vérifier avant de décoder (%252e%252e%252f est décodé plus tard en ../), ou oublier qu'un chemin absolu remplace le dossier de base (path.resolve(base, "/etc/passwd")).

Correctif : ne jamais utiliser la saisie brute comme chemin. Associer des identifiants à des fichiers via une liste blanche, ou canonicaliser le chemin final (entièrement décodé, résolu) et vérifier qu'il commence toujours par le dossier de base avant de l'ouvrir.`,
  },
  variants: [
    {
      title: { en: 'Path traversal: ../ to the secrets', fr: 'Path traversal : ../ vers les secrets' },
      brief: { en: 'The download service serves files from /srv/app/files. The flag is in /srv/app/flag.txt.', fr: 'Le service de téléchargement sert les fichiers de /srv/app/files. Le flag est dans /srv/app/flag.txt.' },
      hints: [
        { en: 'The file name in the URL is used to build a path.', fr: 'Le nom de fichier de l\'URL sert à construire un chemin.' },
        { en: 'Try download?file=../flag.txt', fr: 'Essaie download?file=../flag.txt' },
      ],
      solution: {
        en: 'download?file=../flag.txt resolves to /srv/app/flag.txt. Fix: allow-list of files, or check the resolved path starts with the base folder.',
        fr: 'download?file=../flag.txt se résout en /srv/app/flag.txt. Correctif : liste blanche, ou vérifier que le chemin résolu commence par le dossier de base.',
      },
    },
    {
      title: { en: 'Path traversal: a filter that runs once', fr: 'Path traversal : un filtre qui ne passe qu\'une fois' },
      brief: { en: 'The developer now removes every "../". Read /srv/app/flag.txt anyway.', fr: 'Le développeur retire maintenant chaque « ../ ». Lis /srv/app/flag.txt quand même.' },
      hints: [
        { en: 'The filter removes the sequence, but what remains after removal?', fr: 'Le filtre retire la séquence, mais que reste-t-il après ?' },
        { en: 'Nest it: "....//" becomes "../" once the inner "../" is removed.', fr: 'Imbrique : « ....// » devient « ../ » une fois le « ../ » interne retiré.' },
      ],
      solution: {
        en: 'file=....//flag.txt → after removing "../" it becomes ../flag.txt. Fix: do not sanitise paths by string replacement; validate the canonical path.',
        fr: 'file=....//flag.txt → après retrait de « ../ » il devient ../flag.txt. Correctif : ne pas assainir un chemin par remplacement de chaîne ; valider le chemin canonique.',
      },
    },
    {
      title: { en: 'Path traversal: decoded too late', fr: 'Path traversal : décodé trop tard' },
      brief: { en: 'Any ".." is now rejected. But this legacy code decodes the name once more afterwards…', fr: 'Tout « .. » est rejeté. Mais ce vieux code décode encore le nom une fois après…' },
      hints: [
        { en: '"." is %2e and "/" is %2f in URL encoding.', fr: '« . » vaut %2e et « / » vaut %2f en encodage URL.' },
        { en: 'The server decodes once before the check and once after: double-encode (%25 is "%").', fr: 'Le serveur décode une fois avant le contrôle et une fois après : double-encode (%25 vaut « % »).' },
      ],
      solution: {
        en: 'file=%252e%252e%252fflag.txt: the framework decodes it to %2e%2e%2fflag.txt (passes the check), then the code decodes again to ../flag.txt. Fix: decode fully first, then validate the canonical path.',
        fr: 'file=%252e%252e%252fflag.txt : le framework le décode en %2e%2e%2fflag.txt (passe le contrôle), puis le code redécode en ../flag.txt. Correctif : décoder entièrement d\'abord, puis valider le chemin canonique.',
      },
    },
    {
      title: { en: 'Path traversal: the absolute path', fr: 'Path traversal : le chemin absolu' },
      brief: { en: 'No ".." anywhere, no double decoding. The code uses path.resolve(base, file).', fr: 'Aucun « .. », pas de double décodage. Le code utilise path.resolve(base, file).' },
      hints: [
        { en: 'What does path.resolve do when its second argument starts with "/"?', fr: 'Que fait path.resolve quand le second argument commence par « / » ?' },
        { en: 'Ask for the absolute path of the flag directly.', fr: 'Demande directement le chemin absolu du flag.' },
      ],
      solution: {
        en: 'file=/srv/app/flag.txt — path.resolve ignores the base when the second argument is absolute. Fix: after resolving, check the result starts with the base folder + "/".',
        fr: 'file=/srv/app/flag.txt — path.resolve ignore la base quand le second argument est absolu. Correctif : après résolution, vérifier que le résultat commence par le dossier de base + « / ».',
      },
    },
  ],
  handle(req, ctx) {
    const nav = '<p><a href="./">Files</a></p>';
    if (req.path === '/') {
      return {
        html: page(
          'DocShare',
          `<div class="card"><h2>Shared files</h2><p>Files are served from <code>${BASE}</code>.</p><ul>
<li><a href="download?file=report.txt">report.txt</a></li><li><a href="download?file=notes.txt">notes.txt</a></li></ul></div>`
        ),
      };
    }
    if (req.path === '/download') {
      const r = resolve(ctx.variant, req.query.file ?? '');
      if ('error' in r) return { status: 400, html: page('DocShare', `${nav}<div class="card err">${esc(r.error)}</div>`) };
      const content = fs(ctx)[r.path];
      if (content === undefined) {
        return { status: 404, html: page('DocShare', `${nav}<div class="card err">No such file: <code>${esc(r.path)}</code></div>`) };
      }
      return { html: page('DocShare', `${nav}<div class="card"><p>File: <code>${esc(r.path)}</code></p><pre>${esc(content)}</pre></div>`) };
    }
    return { status: 404, html: page('DocShare', '<div class="card err">404</div>') };
  },
};
