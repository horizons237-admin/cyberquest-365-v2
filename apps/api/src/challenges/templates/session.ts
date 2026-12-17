import { createHash } from 'crypto';
import { esc, flagBox, page } from '../engine.js';
import type { ChallengeCtx, ChallengeTemplate } from '../types.js';

const md5 = (s: string) => createHash('md5').update(s).digest('hex');
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

/** Encode a session the way each variant's "framework" does — none of them uses a server secret. */
function encode(variant: number, data: Record<string, unknown>): string {
  const json = JSON.stringify(data);
  switch (variant) {
    case 0:
      return Buffer.from(json).toString('base64');
    case 1:
      return Buffer.from(json).toString('hex');
    case 2:
      return `${Buffer.from(json).toString('base64')}.${md5(json)}`;
    default:
      return `${Buffer.from(json).toString('base64url')}.${sha256(json)}`;
  }
}

function decode(variant: number, token: string): Record<string, unknown> | null {
  try {
    let json: string;
    if (variant === 0) json = Buffer.from(token, 'base64').toString();
    else if (variant === 1) {
      if (!/^[0-9a-f]+$/i.test(token)) return null;
      json = Buffer.from(token, 'hex').toString();
    } else {
      const [body, sum] = token.split('.');
      json = Buffer.from(body ?? '', variant === 2 ? 'base64' : 'base64url').toString();
      if ((variant === 2 ? md5(json) : sha256(json)) !== sum) return null;
    }
    const data = JSON.parse(json) as unknown;
    return data && typeof data === 'object' ? (data as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function guestSession(ctx: ChallengeCtx): Record<string, unknown> {
  const base: Record<string, unknown> = { user: `guest-${ctx.token('guest', 4)}`, role: 'user' };
  if (ctx.variant === 3) base.exp = Math.floor(Date.now() / 1000) + 3600;
  return base;
}

export const sessionTampering: ChallengeTemplate = {
  id: 'session',
  category: 'WEB',
  theory: {
    en: `A session token that carries data (user, role…) must be protected against modification. If the client can decode it, change "role":"user" into "role":"admin" and re-encode it, authorisation is gone. Encodings (base64, hex) hide nothing, and a checksum (md5, sha256) computed without a secret can be recomputed by the attacker.

Fix: either keep sessions server-side (random opaque id → server store), or sign them with a secret key (HMAC, e.g. a properly verified JWT with a fixed algorithm). Always re-check the role on the server for every sensitive action.`,
    fr: `Un jeton de session qui transporte des données (utilisateur, rôle…) doit être protégé contre la modification. Si le client peut le décoder, remplacer "role":"user" par "role":"admin" et le ré-encoder, l'autorisation disparaît. Les encodages (base64, hexa) ne cachent rien, et une somme de contrôle (md5, sha256) calculée sans secret se recalcule par l'attaquant.

Correctif : soit des sessions côté serveur (id opaque aléatoire → stockage serveur), soit une signature avec une clé secrète (HMAC, p. ex. un JWT correctement vérifié avec un algorithme fixé). Revérifier le rôle côté serveur pour chaque action sensible.`,
  },
  variants: [
    {
      title: { en: 'Session tampering: the role in your pocket', fr: 'Session falsifiée : le rôle dans ta poche' },
      brief: { en: 'You are logged in as a guest. The admin panel shows the flag.', fr: 'Tu es connecté en invité. Le panneau admin affiche le flag.' },
      hints: [
        { en: 'Look at the session parameter in the URL.', fr: 'Regarde le paramètre session dans l\'URL.' },
        { en: 'It is base64: decode it with atob(), change the role, encode with btoa().', fr: 'C\'est du base64 : décode avec atob(), change le rôle, ré-encode avec btoa().' },
      ],
      solution: {
        en: 'session = base64({"user":"guest-…","role":"user"}). Replace "user" with "admin" in role, btoa() it and load dashboard?session=<new>. Fix: server-side sessions or HMAC-signed tokens.',
        fr: 'session = base64({"user":"guest-…","role":"user"}). Remplace role "user" par "admin", btoa() et charge dashboard?session=<nouveau>. Correctif : sessions serveur ou jetons signés HMAC.',
      },
    },
    {
      title: { en: 'Session tampering: hex is still readable', fr: 'Session falsifiée : l\'hexa reste lisible' },
      brief: { en: 'The token switched to hexadecimal. Become admin.', fr: 'Le jeton est passé en hexadécimal. Deviens admin.' },
      hints: [
        { en: '7b22 is how "{"" looks in hex.', fr: '7b22, c\'est « {" » en hexa.' },
        { en: 'Decode the hex (CyberChef "From Hex"), edit the JSON, encode it back to hex.', fr: 'Décode l\'hexa (CyberChef « From Hex »), modifie le JSON, ré-encode en hexa.' },
      ],
      solution: {
        en: 'The token is the hex of the JSON session. Change the role to admin and hex-encode again. Fix: sign or keep sessions server-side.',
        fr: 'Le jeton est l\'hexa du JSON de session. Change le rôle en admin et ré-encode en hexa. Correctif : signer ou garder les sessions côté serveur.',
      },
    },
    {
      title: { en: 'Session tampering: a checksum is not a signature', fr: 'Session falsifiée : une somme de contrôle n\'est pas une signature' },
      brief: { en: 'The token now has an integrity check. Become admin anyway.', fr: 'Le jeton a maintenant un contrôle d\'intégrité. Deviens admin quand même.' },
      hints: [
        { en: 'The part after the dot is 32 hex characters — an MD5. Of what?', fr: 'La partie après le point fait 32 caractères hexa — un MD5. De quoi ?' },
        { en: 'It is md5 of the decoded JSON. Change the JSON, then recompute the MD5 yourself.', fr: 'C\'est le md5 du JSON décodé. Modifie le JSON puis recalcule le MD5 toi-même.' },
      ],
      solution: {
        en: 'Token = base64(json) + "." + md5(json). Without a secret, anyone can recompute md5 of the modified JSON. Fix: HMAC with a server secret (e.g. HMAC-SHA256).',
        fr: 'Jeton = base64(json) + "." + md5(json). Sans secret, n\'importe qui recalcule le md5 du JSON modifié. Correctif : HMAC avec un secret serveur (p. ex. HMAC-SHA256).',
      },
    },
    {
      title: { en: 'Session tampering: SHA-256 without a key', fr: 'Session falsifiée : SHA-256 sans clé' },
      brief: { en: 'Stronger hash, expiry timestamp, base64url. Still no secret. Become admin.', fr: 'Hash plus fort, date d\'expiration, base64url. Toujours pas de secret. Deviens admin.' },
      hints: [
        { en: 'A stronger hash does not help if anyone can compute it.', fr: 'Un hash plus fort n\'aide pas si tout le monde peut le calculer.' },
        { en: 'Keep exp in the future, set role to admin, and use sha256 of the exact JSON string (base64url, no padding).', fr: 'Garde exp dans le futur, mets role à admin, et utilise le sha256 de la chaîne JSON exacte (base64url, sans padding).' },
      ],
      solution: {
        en: 'Token = base64url(json) + "." + sha256(json). Build {"user":…,"role":"admin","exp":<future>}, compute its SHA-256 and send both. Fix: a keyed MAC (HMAC) — unkeyed hashes only detect accidents.',
        fr: 'Jeton = base64url(json) + "." + sha256(json). Construis {"user":…,"role":"admin","exp":<futur>}, calcule son SHA-256 et envoie les deux. Correctif : un MAC avec clé (HMAC) — un hash sans clé ne détecte que les accidents.',
      },
    },
  ],
  handle(req, ctx) {
    const v = ctx.variant;
    if (req.path === '/') {
      const token = encode(v, guestSession(ctx));
      return {
        html: page(
          'TeamBoard',
          `<div class="card"><h2>TeamBoard</h2><p>Welcome back!</p><p><a href="dashboard?session=${encodeURIComponent(token)}">Continue as guest →</a></p></div>`
        ),
      };
    }
    if (req.path === '/dashboard') {
      const data = decode(v, req.query.session ?? '');
      if (!data) return { status: 401, html: page('TeamBoard', '<div class="card err">Invalid session. <a href="./">Start again</a></div>') };
      if (v === 3 && !(Number(data.exp) > Date.now() / 1000)) {
        return { status: 401, html: page('TeamBoard', '<div class="card err">Session expired. <a href="./">Start again</a></div>') };
      }
      const admin = data.role === 'admin';
      return {
        html: page(
          'TeamBoard',
          `<div class="card"><h2>Dashboard</h2><p>Logged in as <b>${esc(data.user)}</b> (role: <code>${esc(data.role)}</code>)</p>${
            admin ? `<h3>Admin panel</h3>${flagBox(ctx.flag)}` : '<p class="err">Admin panel: access restricted to role "admin".</p>'
          }</div>`
        ),
      };
    }
    return { status: 404, html: page('TeamBoard', '<div class="card err">404</div>') };
  },
};

/** Exposed for tests that forge a token like a player would. */
export const sessionCodec = { encode };
