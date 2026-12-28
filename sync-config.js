/* Synchronisation (facultative) : remplis les deux valeurs en suivant supabase.md.
   Les deux sont publiques. Ne mets JAMAIS ici la clé « secret » (sb_secret_…) ni « service_role ». */
(function (root) {
  'use strict';
  var config = {
    url: 'https://jkjspzcgrdoajoxdseou.supabase.co', // adresse du projet, ex. https://abcdefgh.supabase.co
    key: 'sb_publishable_gsTb0g-pFn3NniucnKyDnA_lLxbJuQu'  // clé « publishable » (sb_publishable_…) ou ancienne clé « anon »
  };
  root.SPORT_SYNC_CONFIG = config;
  if (typeof module !== 'undefined' && module.exports) module.exports = config;
})(typeof window !== 'undefined' ? window : globalThis);
