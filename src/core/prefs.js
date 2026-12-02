/* Device preferences (Phase 4). Stored under dv_prefs, validated on load, repaired field by field.
   Device-only: like the location and prayer caches, prefs are not part of backups. */
export var SECTIONS = ['prayer', 'actions', 'habits', 'goals'];
export var DEFAULT_PREFS = { motion: 'auto', sections: { prayer: true, actions: true, habits: true, goals: true }, confirmDelete: true };
export function sanitize(v) {
  var out = { motion: 'auto', sections: {}, confirmDelete: true }, i;
  if (v && typeof v === 'object') {
    if (v.motion === 'reduce' || v.motion === 'auto') out.motion = v.motion;
    if (typeof v.confirmDelete === 'boolean') out.confirmDelete = v.confirmDelete;
  }
  for (i = 0; i < SECTIONS.length; i++) {
    var k = SECTIONS[i], s = v && v.sections && typeof v.sections === 'object' ? v.sections[k] : undefined;
    out.sections[k] = typeof s === 'boolean' ? s : true;
  }
  return out;
}
export function toggleSection(p, key) {
  if (SECTIONS.indexOf(key) === -1) return p;
  var n = sanitize(p); n.sections[key] = !n.sections[key]; return n;
}
export function reducedMotion(p, osReduce) { return p.motion === 'reduce' || !!osReduce; }
