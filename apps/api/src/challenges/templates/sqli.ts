import { esc, flagBox, page } from '../engine.js';
import { selectWhere, SqlError } from '../miniSql.js';
import type { ChallengeCtx, ChallengeTemplate } from '../types.js';

function users(ctx: ChallengeCtx) {
  return [
    { id: 1, username: 'admin', password: ctx.token('admin-pw', 20), role: 'admin' },
    { id: 2, username: 'alice', password: ctx.token('alice-pw', 20), role: 'user' },
    { id: 3, username: 'guest', password: 'guest', role: 'user' },
  ];
}

const stripComments = (s: string) => s.replace(/--|#|\/\*|\*\//g, '');

/** Per-variant "security" applied to both inputs before they are concatenated into SQL. */
function sanitize(variant: number, s: string): string {
  switch (variant) {
    case 0:
      return s;
    case 1:
      return stripComments(s);
    case 2:
      return stripComments(s).replace(/or/gi, '');
    default: {
      let out = stripComments(s).replace(/\|\|/g, '');
      while (/or/i.test(out)) out = out.replace(/or/gi, '');
      return out;
    }
  }
}

export const sqli: ChallengeTemplate = {
  id: 'sqli',
  category: 'WEB',
  theory: {
    en: `SQL injection happens when user input is pasted into a query string. A quote ends the string literal early, and everything after it becomes SQL: comments (-- or #) cut off the password check, OR '1'='1' makes the condition always true, and operator tricks bypass keyword filters. Blacklists ("remove OR", "remove --") are always incomplete.

The login query here is:
SELECT id, username, role FROM users WHERE username = '<username>' AND password = '<password>'

Fix: parameterised queries / prepared statements (WHERE username = ? AND password_hash = ?), passwords stored as slow hashes and compared in code, least-privileged database users.`,
    fr: `Une injection SQL survient quand une saisie est collée dans une requête. Une apostrophe termine la chaîne trop tôt et tout ce qui suit devient du SQL : les commentaires (-- ou #) coupent la vérification du mot de passe, OR '1'='1' rend la condition toujours vraie, et des astuces d'opérateurs contournent les filtres de mots-clés. Les listes noires (« retirer OR », « retirer -- ») sont toujours incomplètes.

La requête de connexion ici est :
SELECT id, username, role FROM users WHERE username = '<username>' AND password = '<password>'

Correctif : requêtes paramétrées / préparées (WHERE username = ? AND password_hash = ?), mots de passe stockés en hachage lent et comparés dans le code, utilisateurs de base aux privilèges minimaux.`,
  },
  variants: [
    {
      title: { en: 'SQL injection: logging in without a password', fr: 'Injection SQL : se connecter sans mot de passe' },
      brief: { en: 'Log in as admin. You do not know the password — you do not need it.', fr: 'Connecte-toi en admin. Tu ne connais pas le mot de passe — inutile.' },
      hints: [
        { en: 'Try a single quote in the username and read the error.', fr: 'Essaie une apostrophe dans le nom d\'utilisateur et lis l\'erreur.' },
        { en: 'Close the string after admin and comment out the rest: admin\'--', fr: 'Ferme la chaîne après admin et commente la suite : admin\'--' },
      ],
      solution: {
        en: "Username admin'-- gives WHERE username = 'admin'-- … : the password check becomes a comment. Fix: prepared statements.",
        fr: "Nom admin'-- donne WHERE username = 'admin'-- … : la vérification du mot de passe devient un commentaire. Correctif : requêtes préparées.",
      },
    },
    {
      title: { en: 'SQL injection: no comments allowed', fr: 'Injection SQL : commentaires interdits' },
      brief: { en: 'Comments (--, #, /* */) are now removed. Log in as admin (the first user in the table).', fr: 'Les commentaires (--, #, /* */) sont retirés. Connecte-toi en admin (le premier utilisateur de la table).' },
      hints: [
        { en: 'Without comments, make the whole WHERE condition true instead.', fr: 'Sans commentaire, rends plutôt toute la condition WHERE vraie.' },
        { en: "AND binds tighter than OR. Password: ' OR '1'='1", fr: "AND est prioritaire sur OR. Mot de passe : ' OR '1'='1" },
      ],
      solution: {
        en: "Password ' OR '1'='1 gives … AND password = '' OR '1'='1' — true for every row; the app logs you in as the first row, admin. Fix: prepared statements.",
        fr: "Mot de passe ' OR '1'='1 donne … AND password = '' OR '1'='1' — vrai pour chaque ligne ; l'app te connecte avec la première, admin. Correctif : requêtes préparées.",
      },
    },
    {
      title: { en: 'SQL injection: the OR filter', fr: 'Injection SQL : le filtre OR' },
      brief: { en: 'Comments and the word OR are removed. Log in as admin.', fr: 'Les commentaires et le mot OR sont retirés. Connecte-toi en admin.' },
      hints: [
        { en: 'The filter removes "or" once, case-insensitively. What if removing it creates a new one?', fr: 'Le filtre retire « or » une fois, sans tenir compte de la casse. Et si le retirer en recrée un ?' },
        { en: "Password: ' OORR '1'='1 — or use MySQL's || operator.", fr: "Mot de passe : ' OORR '1'='1 — ou l'opérateur || de MySQL." },
      ],
      solution: {
        en: "' OORR '1'='1 becomes ' OR '1'='1 after the filter (|| works too). Removing keywords is not a defence. Fix: prepared statements.",
        fr: "' OORR '1'='1 devient ' OR '1'='1 après le filtre (|| marche aussi). Retirer des mots-clés n'est pas une défense. Correctif : requêtes préparées.",
      },
    },
    {
      title: { en: 'SQL injection: exactly one user', fr: 'Injection SQL : exactement un utilisateur' },
      brief: {
        en: 'No comments, no OR (even nested), no ||. And the login only succeeds if exactly one row matches. Log in as admin.',
        fr: 'Pas de commentaire, pas de OR (même imbriqué), pas de ||. Et la connexion n\'aboutit que si une seule ligne correspond. Connecte-toi en admin.',
      },
      hints: [
        { en: 'Keep username = admin so only one row can match. Attack the password comparison itself.', fr: 'Garde username = admin pour qu\'une seule ligne corresponde. Attaque la comparaison du mot de passe elle-même.' },
        { en: "In MySQL a = b = c means (a = b) = c, and '' converts to 0. Password: '='", fr: "En MySQL a = b = c signifie (a = b) = c, et '' vaut 0. Mot de passe : '='" },
      ],
      solution: {
        en: "Username admin, password '=' gives password = ''='' → (password = '') = '' → 0 = 0 → true, only for admin. Fix: prepared statements; filters cannot enumerate SQL.",
        fr: "Nom admin, mot de passe '=' donne password = ''='' → (password = '') = '' → 0 = 0 → vrai, seulement pour admin. Correctif : requêtes préparées ; un filtre ne peut pas énumérer le SQL.",
      },
    },
  ],
  handle(req, ctx) {
    const form = (msg = '') =>
      page(
        'StaffPortal',
        `<div class="card"><h2>Staff login</h2><form method="post" action="login">
<p><input name="username" placeholder="Username" autocomplete="off"></p><p><input name="password" placeholder="Password" autocomplete="off"></p>
<button>Log in</button></form><p class="err">${msg}</p><p><small>Demo account: guest / guest</small></p></div>`
      );
    if (req.path === '/' && req.method === 'GET') return { html: form() };
    if (req.path === '/login' && req.method === 'POST') {
      const u = sanitize(ctx.variant, String(req.body.username ?? '').slice(0, 200));
      const p = sanitize(ctx.variant, String(req.body.password ?? '').slice(0, 200));
      const where = `username = '${u}' AND password = '${p}'`;
      const query = `SELECT id, username, role FROM users WHERE ${where}`;
      const debug = `<p><small>Executed query:</small></p><pre>${esc(query)}</pre>`;
      let rows;
      try {
        rows = selectWhere(users(ctx), where);
      } catch (e) {
        if (!(e instanceof SqlError)) throw e;
        return { status: 500, html: page('StaffPortal', `<div class="card"><p class="err">${esc(e.message)}</p>${debug}<a href="./">Back</a></div>`) };
      }
      const ok = ctx.variant === 3 ? rows.length === 1 : rows.length > 0;
      if (!ok) return { status: 401, html: page('StaffPortal', `<div class="card"><p class="err">Invalid credentials.</p>${debug}<a href="./">Back</a></div>`) };
      const user = rows[0];
      return {
        html: page(
          'StaffPortal',
          `<div class="card"><h2>Welcome, ${esc(user.username)}</h2>${debug}${
            user.role === 'admin' ? flagBox(ctx.flag) : '<p>Nothing for regular staff here. Only admin sees the secret.</p>'
          }<a href="./">Log out</a></div>`
        ),
      };
    }
    return { status: 404, html: page('StaffPortal', '<div class="card err">404</div>') };
  },
};
