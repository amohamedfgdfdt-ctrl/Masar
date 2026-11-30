/* Aladhan monthly calendar (method 5). Cached per month + coordinates. Never cached by the service worker. */
import * as MC from '../core/index.js';
import { fetchJSON } from './network.js';
var NAMES = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
export function fetchMonth(year, month, lat, lon) {
  var url = 'https://api.aladhan.com/v1/calendar/' + year + '/' + month + '?latitude=' + lat + '&longitude=' + lon + '&method=5';
  return fetchJSON(url, 8000).then(function (j) {
    var o = {};
    j.data.forEach(function (e) {
      var g = {}, ok = true;
      NAMES.forEach(function (n) { var c = MC.cleanTime(e.timings[n]); if (!c) ok = false; g[n] = c; });
      if (ok) o[+e.date.gregorian.day] = g;
    });
    if (Object.keys(o).length < 28) throw new Error('incomplete');
    return { k: year + '-' + month, lat: lat, lon: lon, d: o };
  });
}
