/**
 * CyberQuest 365 — generate 365 labs for year 2027 (curriculum)
 */
import { createHash, createHmac } from 'crypto';
import type { Category } from '@prisma/client';
import { scheduledChallenge } from '../challenges/registry.js';

export type LabSeedRow = {
  id: string;
  dayOfYear: number;
  month: number;
  dayOfMonth: number;
  title: string;
  description: string;
  category: Category;
  difficulty: number;
  xp: number;
  unlockAt: Date;
  maxScore: number;
  theory: string;
  flagHash: string | null;
  challenge: string | null;
  variant: number | null;
};

const YEAR = 2027;

const STEMS: Record<Category, string[]> = {
  WEB: [
    'Methodes HTTP oubliees', 'En-tetes de securite absents', 'Cookie sans HttpOnly',
    'SameSite trop permissif', 'Secret dans localStorage', 'CORS reflete',
    'CSRF sur action sensible', 'IDOR par identifiant previsible', 'Mass assignment',
    'Upload non filtre', 'Path traversal export', 'SSRF reseau interne',
    'Open redirect post-login', 'XSS reflechi recherche', 'XSS stocke commentaire',
    'SSTI dans le template', 'Deserialisation non sure', 'GraphQL introspection',
    'Rate-limit contourne', 'Race condition solde', 'Coupon reutilise',
    'WebSocket sans auth', 'Clickjacking paiement', 'CSP bypass', 'JWT kid injection',
    'JWT algorithm confusion', 'Refresh token vole', 'Reset password empoisonne',
    'Enumeration utilisateurs', 'Panel admin expose', 'Host header injection',
    'Cache poisoning', 'Request smuggling intro', 'File inclusion locale',
    'XXE simple', 'DOM XSS', 'PostMessage permissif', 'OAuth redirect_uri',
    'Session fixation', 'Privilege escalation horizontale',
  ],
  IA_LLM: [
    'Prompt injection directe', 'Injection via document', 'Fuite du system prompt',
    'Jailbreak par role', 'Filtre de sortie contourne', 'Exfiltration encodee',
    'RAG empoisonne', 'Document indexe malveillant', 'Tool-calling abusif',
    'Agent trop privilegie', 'Hallucination exploitee', 'Prompt leak multi-tours',
    'Delimiter confusion', 'Unicode tag smuggling', 'DoS par long contexte',
    'Data poisoning', 'Membership inference', 'Injection dans e-mail',
    'Resume qui fuit un secret', 'Chaine d agents compromise', 'Prompt dans les logs',
    'Moderation contournee', 'System prompt dans erreur', 'Few-shot hostile',
    'Instruction conflictuelle', 'Base vectorielle non isolee', 'Citation inventee',
    'Tool JSON injection', 'Memory poison agent', 'Output as code execution',
  ],
  AGENTS: [
    'Outils agent trop larges', 'Memoire persistante non filtree', 'Boucle d actions infinie',
    'Delegation inter-agents', 'Secret dans le contexte', 'Plugin tiers dangereux',
    'Echappement de sandbox', 'Policy ignoree par le plan', 'Audit trail incomplet',
    'Acces fichier local', 'Orchestrateur sans isolation', 'Session partagee',
    'Retry action sensible', 'Human-in-the-loop contourne', 'Quota token ignore',
    'Agent et shell distant', 'Inventaire outils caches', 'Escalade via sous-agent',
    'Prompt systeme modifiable', 'Timeout absent',
  ],
  CICD: [
    'Secret en clair dans le workflow', 'Pipeline sur fork PR', 'Image non epinglee',
    'Cache de build empoisonne', 'Artefact non signe', 'OIDC mal cable',
    'Runner auto-heberge expose', 'Install script non verifie', 'Dependance vulnerable',
    'SBOM manquant', 'Deploiement sans review', 'Variable d env fuitee',
    'Action tierce compromise', 'Registry sans scan', 'Rollback impossible',
    'Tag latest en production', 'Credentials dans logs CI', 'Environnement partage',
    'Approbation contournee', 'Typosquat dependance',
  ],
  CLOUD: [
    'IMDS joignable depuis l app', 'Bucket objet public', 'Role IAM excessif',
    'Security group ouvert', 'Cle d acces longue duree', 'AssumeRole trop large',
    'Metadata service v1', 'Secrets hors coffre', 'Logs non chiffres',
    'RBAC Kubernetes permissif', 'Pod privileged', 'Token service account monte',
    'Registry prive ouvert', 'Snapshot expose', 'ConfigMap secret',
    'Subnet publique par erreur', 'Load balancer sans WAF', 'Backup cross-account',
    'Policy resource star', 'IMDSv2 non force',
  ],
  CRYPTO_RESEAU: [
    'TLS ancien accepte', 'Certificat non fiable', 'HSTS absent',
    'Suites faibles', 'Secret JWT court', 'Oracle de padding lab',
    'RNG previsible', 'Hash mot de passe obsolete', 'DNS rebinding',
    'Trafic secret en clair', 'Pinning contourne', 'mTLS incomplet',
    'Reutilisation de cle', 'Certificat expire ignore', 'Diffie-Hellman faible',
    'HMAC mal verifie', 'Salt absent', 'Biometrie mal stockee',
    'VPN mal segmente', 'Inspection TLS brisee',
  ],
  AUTRES: [
    'Logs d auth suspects', 'Timeline d incident', 'Integrite par hash',
    'Regle de detection simple', 'OSINT domaine lab', 'Binaire leger a analyser',
    'Chaine de confiance', 'Politique de mots de passe', 'Campagne phishing lab',
    'Backup non chiffre', 'Shadow IT', 'Hardening SSH',
    'Checklist CIS simplifiee', 'Tabletop ransomware', 'Indicateurs de compromission',
    'Reponse incident L1', 'Revue de droits lab', 'Segmentation reseau',
    'Bastion expose', 'Secret dans un ticket',
  ],
};

const MONTH: Record<number, { theme: string; cat: Category }> = {
  1: { theme: 'Fondations Web et HTTP', cat: 'WEB' },
  2: { theme: 'Auth, sessions et tokens', cat: 'WEB' },
  3: { theme: 'Injections et logique metier', cat: 'WEB' },
  4: { theme: 'IA / LLM - attaques', cat: 'IA_LLM' },
  5: { theme: 'Agents autonomes', cat: 'AGENTS' },
  6: { theme: 'CI/CD et supply chain', cat: 'CICD' },
  7: { theme: 'Cloud et identite', cat: 'CLOUD' },
  8: { theme: 'Crypto, TLS et reseau', cat: 'CRYPTO_RESEAU' },
  9: { theme: 'Defense et forensics', cat: 'AUTRES' },
  10: { theme: 'Red team applique', cat: 'WEB' },
  11: { theme: 'Blue team et detection', cat: 'AUTRES' },
  12: { theme: 'Synthese expert', cat: 'AUTRES' },
};

/** Unguessable per-lab flag derived from a server-only secret (FLAG_SECRET). */
export function labFlag(labId: string, secret: string): string {
  const mac = createHmac('sha256', secret).update(labId.toUpperCase()).digest('hex').slice(0, 32);
  return `CQ365{${mac}}`;
}

export function hashFlag(flag: string): string {
  return createHash('sha256').update(flag.trim()).digest('hex');
}

function theoryFor(title: string, theme: string, category: Category, difficulty: number): string {
  const blurb =
    category === 'WEB'
      ? 'Les failles applicatives web naissent souvent d une confiance excessive dans l entree utilisateur. Isoler la surface d attaque et valider cote serveur.'
      : category === 'IA_LLM'
        ? 'Les modeles de langage elargissent la surface : injection de prompts, fuite de consignes systeme, abus d outils.'
        : category === 'AGENTS'
          ? 'Un agent autonome combine planification et outils. Sans bornes strictes il peut enchainer des actions hors politique.'
          : category === 'CICD'
            ? 'La chaine CI/CD est un chemin privilegie vers la production. Secrets et dependances non epinglees sont des cibles classiques.'
            : category === 'CLOUD'
              ? 'Identite et configuration cloud : un role trop large ou un service de metadonnees accessible est souvent critique.'
              : category === 'CRYPTO_RESEAU'
                ? 'La crypto et le transport protegent integrite et confidentialite. Une mauvaise config TLS annule le reste.'
                : 'Defense et investigation : collecter des indices fiables et reconstruire une timeline.';

  return [
    '## Contexte',
    theme + '.',
    '',
    '## Objectif',
    'Comprendre le scenario "' + title + '" (categorie ' + category + ', difficulte ' + difficulty + '/5) en environnement controle uniquement.',
    '',
    '## Theorie (apercu)',
    blurb,
    '',
    '## Validation',
    'Soumets le flag au format CQ365{...}. Le score est calcule cote serveur.',
  ].join('\n');
}

export function generateLabs2027(options: { previewUnlockCount?: number } = {}): LabSeedRow[] {
  const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cats = Object.keys(STEMS) as Category[];
  const used = new Set<string>();
  const labs: LabSeedRow[] = [];
  let doy = 0;
  const preview = options.previewUnlockCount ?? 0;
  const now = new Date();

  for (let month = 1; month <= 12; month++) {
    const meta = MONTH[month];
    const dim = daysIn(YEAR, month);
    for (let dom = 1; dom <= dim; dom++) {
      doy++;
      const cat: Category =
        (doy * 3 + dom) % 10 < 7 ? meta.cat : cats[(doy + month) % cats.length];
      const bank = STEMS[cat];
      let title = '';
      for (let k = 0; k < bank.length * 3; k++) {
        let candidate = bank[(doy - 1 + k) % bank.length];
        if (k >= bank.length) {
          candidate = candidate + ' — jour ' + String(dom).padStart(2, '0') + '/' + String(month).padStart(2, '0');
        }
        if (!used.has(candidate)) {
          title = candidate;
          break;
        }
      }
      if (!title) title = bank[0] + ' — Q' + String(doy).padStart(3, '0');
      used.add(title);

      let difficulty = 1 + Math.floor((month - 1) / 3);
      if (dom >= 25) difficulty++;
      if (month >= 10) difficulty++;
      difficulty = Math.max(1, Math.min(5, difficulty));

      const xp = 100 + Math.floor((doy * 400) / 365) + difficulty * 20 + (dom >= 28 ? 50 : 0);
      let unlockAt = new Date(Date.UTC(YEAR, month - 1, dom, 0, 0, 0));
      if (preview > 0 && doy <= preview) {
        unlockAt = new Date(now.getTime() - (preview - doy) * 86400000);
      }

      const id = 'Q' + String(doy).padStart(3, '0');
      const scheduled = scheduledChallenge(month, dom);
      if (scheduled) {
        // Playable challenge: content comes from the template, flags are per player.
        const v = scheduled.template.variants[scheduled.variant];
        labs.push({
          id,
          dayOfYear: doy,
          month,
          dayOfMonth: dom,
          title: v.title.en,
          description: v.brief.en,
          category: scheduled.template.category,
          difficulty,
          xp,
          unlockAt,
          maxScore: 100,
          theory: scheduled.template.theory.en,
          flagHash: null,
          challenge: scheduled.template.id,
          variant: scheduled.variant,
        });
        continue;
      }
      // No published challenge yet: the quest is shown as "coming soon" and cannot be submitted.
      labs.push({
        id,
        dayOfYear: doy,
        month,
        dayOfMonth: dom,
        title,
        description: meta.theme + '. Scenario controle pour apprendre "' + title + '".',
        category: cat,
        difficulty,
        xp,
        unlockAt,
        maxScore: 100,
        theory: theoryFor(title, meta.theme, cat, difficulty),
        flagHash: null,
        challenge: null,
        variant: null,
      });
    }
  }
  return labs;
}

/** Prisma create payload for a generated row (shared by the admin reseed and the season reset). */
export function toLabData(r: LabSeedRow) {
  return {
    id: r.id,
    dayOfYear: r.dayOfYear,
    month: r.month,
    dayOfMonth: r.dayOfMonth,
    title: r.title,
    description: r.description,
    category: r.category,
    difficulty: r.difficulty,
    xp: r.xp,
    unlockAt: r.unlockAt,
    maxScore: r.maxScore,
    theory: r.theory,
    flagHash: r.flagHash,
    challenge: r.challenge,
    variant: r.variant,
  };
}
