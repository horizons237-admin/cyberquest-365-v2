import { createHash } from 'crypto';
import { esc, flagBox, page } from '../engine.js';
import type { ChallengeCtx, ChallengeTemplate } from '../types.js';

const ADMIN_INVOICE = 1001;

function myInvoice(ctx: ChallengeCtx): number {
  return 1100 + ctx.rand(800, 'invoice');
}

function uuidFor(ctx: ChallengeCtx, n: number): string {
  const h = ctx.token(`uuid-${n}`, 32);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** How each variant turns an invoice number into the id used in URLs. */
function encodeId(ctx: ChallengeCtx, n: number): string {
  switch (ctx.variant) {
    case 0:
      return String(n);
    case 1:
      return Buffer.from(`invoice-${n}`).toString('base64');
    case 2:
      return createHash('md5').update(String(n)).digest('hex');
    default:
      return uuidFor(ctx, n);
  }
}

function decodeId(ctx: ChallengeCtx, id: string): number | null {
  for (const n of [ADMIN_INVOICE, myInvoice(ctx)]) {
    if (encodeId(ctx, n) === id) return n;
  }
  if (ctx.variant === 0 && /^\d{1,6}$/.test(id)) return Number(id);
  if (ctx.variant === 1) {
    const m = /^invoice-(\d{1,6})$/.exec(Buffer.from(id, 'base64').toString());
    if (m) return Number(m[1]);
  }
  return null;
}

export const idor: ChallengeTemplate = {
  id: 'idor',
  category: 'WEB',
  theory: {
    en: `IDOR (Insecure Direct Object Reference) happens when the server returns an object just because the client asked for its identifier, without checking that the object belongs to the requester. Changing ?id=1042 to ?id=1001 should never show someone else's data.

Encoding the id (base64), hashing it (md5 of a counter) or using random UUIDs does not fix it: encodings are reversible, hashes of small counters are predictable, and UUIDs leak through lists, logs and activity feeds.

Fix: authorise every access — query by id AND owner (WHERE id = ? AND user_id = ?), or check the owner before returning the object.`,
    fr: `Un IDOR (Insecure Direct Object Reference) survient quand le serveur renvoie un objet simplement parce que le client a demandé son identifiant, sans vérifier qu'il appartient au demandeur. Passer de ?id=1042 à ?id=1001 ne doit jamais afficher les données d'un autre.

Encoder l'id (base64), le hacher (md5 d'un compteur) ou utiliser des UUID aléatoires ne corrige rien : un encodage est réversible, le hash d'un petit compteur est prévisible, et les UUID fuitent via des listes, des logs ou des fils d'activité.

Correctif : autoriser chaque accès — requête par id ET propriétaire (WHERE id = ? AND user_id = ?), ou vérifier le propriétaire avant de renvoyer l'objet.`,
  },
  variants: [
    {
      title: { en: 'IDOR: other people\'s invoices', fr: 'IDOR : les factures des autres' },
      brief: { en: 'You can see your invoice. The administrator\'s invoice (n° 1001) holds the flag.', fr: 'Tu vois ta facture. Celle de l\'administrateur (n° 1001) contient le flag.' },
      hints: [
        { en: 'Look at the URL of your invoice.', fr: 'Regarde l\'URL de ta facture.' },
        { en: 'Replace your id with 1001.', fr: 'Remplace ton id par 1001.' },
      ],
      solution: {
        en: 'Open invoice?id=1001: the server never checks the owner. Fix: WHERE id = ? AND owner_id = currentUser.',
        fr: 'Ouvre invoice?id=1001 : le serveur ne vérifie jamais le propriétaire. Correctif : WHERE id = ? AND owner_id = utilisateurCourant.',
      },
    },
    {
      title: { en: 'IDOR: base64 is not access control', fr: 'IDOR : base64 n\'est pas un contrôle d\'accès' },
      brief: { en: 'The ids look random now. Get invoice n° 1001.', fr: 'Les ids semblent aléatoires maintenant. Récupère la facture n° 1001.' },
      hints: [
        { en: 'The id ends with "=" — a typical sign of an encoding.', fr: 'L\'id finit par « = » — signe typique d\'un encodage.' },
        { en: 'Decode it with atob(), change the number, re-encode with btoa().', fr: 'Décode-le avec atob(), change le nombre, ré-encode avec btoa().' },
      ],
      solution: {
        en: 'The id is base64("invoice-<n>"). btoa("invoice-1001") gives the admin\'s id. Fix: authorise by owner; encoding is not secrecy.',
        fr: 'L\'id est base64("invoice-<n>"). btoa("invoice-1001") donne l\'id de l\'admin. Correctif : autoriser par propriétaire ; encoder n\'est pas cacher.',
      },
    },
    {
      title: { en: 'IDOR: predictable hashes', fr: 'IDOR : des hashes prévisibles' },
      brief: { en: '32 hex characters. Surely nobody can guess those. Get invoice n° 1001.', fr: '32 caractères hexa. Impossible à deviner, sûrement. Récupère la facture n° 1001.' },
      hints: [
        { en: '32 hex chars is the length of an MD5 digest. MD5 of what?', fr: '32 caractères hexa, c\'est la taille d\'un MD5. MD5 de quoi ?' },
        { en: 'Compute md5 of your invoice number and compare (e.g. echo -n 1234 | md5sum).', fr: 'Calcule le md5 de ton numéro de facture et compare (ex. echo -n 1234 | md5sum).' },
      ],
      solution: {
        en: 'The id is md5("<invoice number>"). md5("1001") = b8c37e33defde51cf91e1e03e51657da. Fix: authorise by owner; hashing a counter keeps it guessable.',
        fr: 'L\'id est md5("<numéro>"). md5("1001") = b8c37e33defde51cf91e1e03e51657da. Correctif : autoriser par propriétaire ; hacher un compteur le laisse devinable.',
      },
    },
    {
      title: { en: 'IDOR: UUIDs leak', fr: 'IDOR : les UUID fuient' },
      brief: { en: 'Random UUIDs — unguessable. But is that enough? Get the administrator\'s invoice.', fr: 'Des UUID aléatoires — indevinables. Mais est-ce suffisant ? Récupère la facture de l\'administrateur.' },
      hints: [
        { en: 'You cannot guess a UUID, but maybe the app shows it somewhere.', fr: 'On ne devine pas un UUID, mais l\'application l\'affiche peut-être quelque part.' },
        { en: 'Check the public activity feed.', fr: 'Regarde le fil d\'activité public.' },
      ],
      solution: {
        en: 'The public activity feed lists recent invoice UUIDs, including the admin\'s. The invoice endpoint does not check the owner. Fix: authorise by owner and do not expose other users\' object ids.',
        fr: 'Le fil d\'activité public liste les UUID récents, dont celui de l\'admin. L\'endpoint facture ne vérifie pas le propriétaire. Correctif : autoriser par propriétaire et ne pas exposer les ids des autres.',
      },
    },
  ],
  handle(req, ctx) {
    const mine = myInvoice(ctx);
    const nav = `<p><a href="./">My invoices</a>${ctx.variant === 3 ? ' · <a href="activity">Activity</a>' : ''}</p>`;
    if (req.path === '/') {
      return {
        html: page(
          'BillPay',
          `${nav}<div class="card"><h2>My invoices</h2><table><tr><th>N°</th><th>Amount</th><th></th></tr>
<tr><td>${mine}</td><td>€ 49.00</td><td><a href="invoice?id=${encodeURIComponent(encodeId(ctx, mine))}">Open</a></td></tr></table></div>`
        ),
      };
    }
    if (req.path === '/activity' && ctx.variant === 3) {
      const rows = [ADMIN_INVOICE, mine, 1500 + ctx.rand(300, 'a1')]
        .map((n, i) => `<tr><td>${['admin', 'you', 'carol'][i]}</td><td><code>${uuidFor(ctx, n)}</code></td></tr>`)
        .join('');
      return { html: page('BillPay', `${nav}<div class="card"><h2>Recent activity</h2><table><tr><th>User</th><th>Invoice</th></tr>${rows}</table></div>`) };
    }
    if (req.path === '/invoice') {
      const n = decodeId(ctx, req.query.id ?? '');
      if (n === null) return { status: 404, html: page('BillPay', `${nav}<div class="card err">Invoice not found.</div>`) };
      const owner = n === ADMIN_INVOICE ? 'admin' : n === mine ? 'you' : 'another customer';
      const extra = n === ADMIN_INVOICE ? flagBox(ctx.flag) : '';
      return {
        html: page(
          'BillPay',
          `${nav}<div class="card"><h2>Invoice ${n}</h2><p>Owner: ${esc(owner)}</p><p>Reference: <code>${esc(encodeId(ctx, n))}</code></p>${extra}</div>`
        ),
      };
    }
    return { status: 404, html: page('BillPay', '<div class="card err">404</div>') };
  },
};
