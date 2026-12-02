/* Masar core constants (Phase 2). Same storage keys and formats as Phase 1/1.1; only additions. */
/* 2 = Phase 3: habits, hlog, goals, rec sections; task ids made unique; tasks may carry rid/x/c. */
export var DV_VERSION = 2;
/* 4 = adds habits, hlog, goals, rec sections. 3 = adds city + padj sections. 2 = every Phase 1 section always present. 1 = Phase 1 files (sections that were empty on the device are missing). */
export var BACKUP_FORMAT = 4;
export var CORE_V1 = ['tasks', 'notes', 'pr', 'hist']; /* the app writes these on every run, so a real Phase 1 file always has them */
export var PREFIX = 'dv_';
export var APP_ID = 'masar';
export var MAX_FILE_BYTES = 5 * 1024 * 1024;
/* user data that goes into a backup. Caches (cal, cal_next, cal_ts, ptm, nt) are not user data. */
export var BACKUP_KEYS_V2 = ['tasks', 'notes', 'pr', 'hist', 'goal', 'ad', 'wk', 'wm', 'loc', 'nen']; /* Phase 1/1.1 sections */
export var BACKUP_KEYS_V3 = BACKUP_KEYS_V2.concat(['city', 'padj']);
export var BACKUP_KEYS = BACKUP_KEYS_V3.concat(['habits', 'hlog', 'goals', 'rec']);
export var DEFAULTS = { tasks: [], notes: [], pr: {}, hist: {}, goal: '', ad: {}, wk: {}, wm: {}, loc: null, nen: null, city: '', padj: {}, habits: [], hlog: {}, goals: [], rec: [] };
export var LABELS = { tasks: 'المهام', notes: 'الملاحظات', pr: 'الصلوات', hist: 'سجل الأيام', goal: 'الهدف', ad: 'الأذكار', wk: 'الخطة الأسبوعية', wm: 'سجل الخطة الأسبوعية', loc: 'الموقع', nen: 'الإشعارات', city: 'المدينة', padj: 'تعديل الدقائق', habits: 'العادات', hlog: 'سجل العادات', goals: 'الأهداف', rec: 'المهام المتكررة' };
export var RE_DATE = /^\d{4}-\d{2}-\d{2}$/;
export var RE_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
export var PRAYER_EN = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];

var logs = [];
export { logs };
export function log(kind, detail) { var e = { t: new Date().toISOString(), kind: kind, detail: detail }; logs.push(e); if (logs.length > 50) logs.shift(); try { if (typeof console !== 'undefined' && console.warn) console.warn('[Masar]', kind, detail); } catch (x) {} }
export function clone(v) { return v === undefined ? v : JSON.parse(JSON.stringify(v)); }
