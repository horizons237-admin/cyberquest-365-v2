/**
 * Message keys returned by the API.
 * Frontend must provide translations for fr / en / de.
 */
export const I18N_KEYS = {
  'error.unauthorized': true,
  'error.forbidden': true,
  'error.notFound': true,
  'error.conflict': true,
  'error.validation': true,
  'error.labLocked': true,
  'error.alreadySubmitted': true,
  'error.rateLimited': true,
  'error.internal': true,
  'error.emailOrPseudoTaken': true,
  'grade.unranked': true,
  'grade.novice': true,
  'grade.initie': true,
  'grade.apprenti': true,
  'grade.analyste': true,
  'grade.chasseur': true,
  'grade.pentester': true,
  'grade.hacker': true,
  'grade.redteamer': true,
  'grade.expert': true,
  'grade.architecte': true,
  'grade.maitre': true,
  'grade.legende': true,
  'category.WEB': true,
  'category.IA_LLM': true,
  'category.AGENTS': true,
  'category.CICD': true,
  'category.CLOUD': true,
  'category.CRYPTO_RESEAU': true,
  'category.AUTRES': true,
} as const;

export type MessageKey = keyof typeof I18N_KEYS;
