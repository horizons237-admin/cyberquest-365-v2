import { flagBox, page } from '../engine.js';
import type { ChallengeCtx, ChallengeTemplate } from '../types.js';

const WORDS = ['falcon', 'quartz', 'ember', 'harbor', 'nebula', 'cobalt', 'willow', 'saffron', 'glacier', 'orbit'];

function password(ctx: ChallengeCtx): string {
  return `${WORDS[ctx.rand(WORDS.length, 'pw1')]}-${WORDS[ctx.rand(WORDS.length, 'pw2')]}-${100 + ctx.rand(900, 'pw3')}`;
}

/** The secret is checked in JavaScript, so it ships to every visitor. */
function checkScript(ctx: ChallengeCtx, pw: string): string {
  switch (ctx.variant) {
    case 0:
      return `const ok = (v) => v === ${JSON.stringify(pw)};`;
    case 1:
      return `const ok = (v) => btoa(v) === ${JSON.stringify(Buffer.from(pw).toString('base64'))};`;
    case 2: {
      const codes = [...pw].reverse().map((c) => c.charCodeAt(0));
      return `const ok = (v) => v === String.fromCharCode(${codes.join(',')}).split('').reverse().join('');`;
    }
    default: {
      const key = [19, 77, 5, 42];
      const enc = [...pw].map((c, i) => c.charCodeAt(0) ^ key[i % key.length]);
      return `const K = [${key.join(',')}], E = [${enc.join(',')}];
const ok = (v) => v.length === E.length && [...v].every((c, i) => (c.charCodeAt(0) ^ K[i % K.length]) === E[i]);`;
    }
  }
}

export const clientAuth: ChallengeTemplate = {
  id: 'client-auth',
  category: 'WEB',
  theory: {
    en: `Anything that runs in the browser belongs to the user. JavaScript, its constants and its "checks" are downloaded in clear text and can be read, modified or skipped. A password compared in client-side code is a password published to every visitor — encoding (base64), reversing or XOR-ing only slows a reader down for a few seconds.

Fix: authentication decisions and secrets live on the server. The client only sends credentials; the server verifies them (with a slow hash such as argon2id) and returns a session.`,
    fr: `Tout ce qui s'exécute dans le navigateur appartient à l'utilisateur. Le JavaScript, ses constantes et ses « vérifications » sont téléchargés en clair : on peut les lire, les modifier ou les contourner. Un mot de passe comparé côté client est un mot de passe publié à chaque visiteur — l'encodage (base64), l'inversion ou le XOR ne ralentissent le lecteur que quelques secondes.

Correctif : les décisions d'authentification et les secrets restent côté serveur. Le client envoie les identifiants ; le serveur les vérifie (avec un hachage lent comme argon2id) et renvoie une session.`,
  },
  variants: [
    {
      title: { en: 'Client-side login: the password in plain sight', fr: 'Login côté client : le mot de passe à la vue de tous' },
      brief: { en: 'The admin vault asks for a password. Where is that password checked?', fr: 'Le coffre admin demande un mot de passe. Où est-il vérifié ?' },
      hints: [
        { en: 'Read the JavaScript of the page.', fr: 'Lis le JavaScript de la page.' },
        { en: 'The ok() function compares your input with a string literal.', fr: 'La fonction ok() compare ta saisie à une chaîne littérale.' },
      ],
      solution: {
        en: 'View the source: ok() compares the input to the password literal. Enter it to open the vault. Fix: verify credentials on the server only.',
        fr: 'Affiche le source : ok() compare la saisie au mot de passe en clair. Saisis-le pour ouvrir le coffre. Correctif : vérifier les identifiants côté serveur uniquement.',
      },
    },
    {
      title: { en: 'Client-side login: base64 is not encryption', fr: 'Login côté client : base64 n\'est pas du chiffrement' },
      brief: { en: 'This time the password is "encrypted" in the page. Is it?', fr: 'Cette fois le mot de passe est « chiffré » dans la page. Vraiment ?' },
      hints: [
        { en: 'btoa() encodes to base64, atob() decodes it.', fr: 'btoa() encode en base64, atob() décode.' },
        { en: 'Run atob("…") on the constant in the developer console.', fr: 'Exécute atob("…") sur la constante dans la console.' },
      ],
      solution: {
        en: 'The constant is the base64 of the password; atob() reveals it. Encoding is reversible by design. Fix: server-side verification.',
        fr: 'La constante est le base64 du mot de passe ; atob() le révèle. Un encodage est réversible par nature. Correctif : vérification serveur.',
      },
    },
    {
      title: { en: 'Client-side login: obfuscated, not hidden', fr: 'Login côté client : obscurci, pas caché' },
      brief: { en: 'Character codes, reversed. The developer was proud of this one.', fr: 'Codes de caractères, inversés. Le développeur en était fier.' },
      hints: [
        { en: 'The expression on the right of === can simply be evaluated.', fr: 'L\'expression à droite du === peut simplement être évaluée.' },
        { en: 'Copy String.fromCharCode(…).split(\'\').reverse().join(\'\') into the console.', fr: 'Copie String.fromCharCode(…).split(\'\').reverse().join(\'\') dans la console.' },
      ],
      solution: {
        en: 'Evaluating the expression in the console prints the password. Any value the client can compute, the user can compute. Fix: server-side verification.',
        fr: 'Évaluer l\'expression dans la console affiche le mot de passe. Tout ce que le client calcule, l\'utilisateur peut le calculer. Correctif : vérification serveur.',
      },
    },
    {
      title: { en: 'Client-side login: XOR "encryption"', fr: 'Login côté client : « chiffrement » XOR' },
      brief: { en: 'The password is XOR-ed with a key. Both are in the page.', fr: 'Le mot de passe est XORé avec une clé. Les deux sont dans la page.' },
      hints: [
        { en: 'XOR is its own inverse: (a ^ k) ^ k === a.', fr: 'Le XOR est son propre inverse : (a ^ k) ^ k === a.' },
        { en: 'In the console: E.map((c, i) => String.fromCharCode(c ^ K[i % K.length])).join(\'\')', fr: 'Dans la console : E.map((c, i) => String.fromCharCode(c ^ K[i % K.length])).join(\'\')' },
      ],
      solution: {
        en: 'XOR each value of E with the key K to recover the password. A key shipped with the ciphertext protects nothing. Fix: server-side verification.',
        fr: 'XOR chaque valeur de E avec la clé K pour retrouver le mot de passe. Une clé livrée avec le chiffré ne protège rien. Correctif : vérification serveur.',
      },
    },
  ],
  handle(req, ctx) {
    const pw = password(ctx);
    if (req.path === '/vault') {
      if (req.query.k === pw) return { html: page('Admin vault', `<div class="card"><h2>Vault</h2>${flagBox(ctx.flag)}</div>`) };
      return { status: 403, html: page('Admin vault', '<div class="card err">Access denied.</div>') };
    }
    if (req.path !== '/') return { status: 404, html: page('Admin vault', '<div class="card err">404</div>') };
    return {
      html: page(
        'Admin vault',
        `<div class="card"><h2>Admin vault</h2><form id="f"><input id="pw" type="password" placeholder="Password" autocomplete="off"> <button>Unlock</button></form><p id="msg"></p></div>
<script>
${checkScript(ctx, pw)}
document.getElementById('f').addEventListener('submit', (e) => {
  e.preventDefault();
  const v = document.getElementById('pw').value;
  if (ok(v)) location.href = 'vault?k=' + encodeURIComponent(v);
  else document.getElementById('msg').innerHTML = '<span class="err">Wrong password</span>';
});
</script>`
      ),
    };
  },
};

/** Exposed for tests that solve the challenge like a player would. */
export const clientAuthPassword = password;
