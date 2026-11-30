/* Egyptian cities with verified city-center coordinates (WGS84).
   Used for prayer-time calculation when the user picks a city manually. GPS stays optional. */
export var CITIES = [
  { id: 'cairo', n: 'القاهرة', lat: 30.0444, lon: 31.2357 },
  { id: 'giza', n: 'الجيزة', lat: 30.0131, lon: 31.2089 },
  { id: 'alexandria', n: 'الإسكندرية', lat: 31.2001, lon: 29.9187 },
  { id: 'mansoura', n: 'المنصورة', lat: 31.0409, lon: 31.3785 },
  { id: 'tanta', n: 'طنطا', lat: 30.7865, lon: 31.0004 },
  { id: 'zagazig', n: 'الزقازيق', lat: 30.5877, lon: 31.5020 },
  { id: 'ismailia', n: 'الإسماعيلية', lat: 30.5965, lon: 32.2715 },
  { id: 'portsaid', n: 'بورسعيد', lat: 31.2653, lon: 32.3019 },
  { id: 'suez', n: 'السويس', lat: 29.9668, lon: 32.5498 },
  { id: 'damietta', n: 'دمياط', lat: 31.4165, lon: 31.8133 },
  { id: 'fayoum', n: 'الفيوم', lat: 29.3084, lon: 30.8428 },
  { id: 'benisuef', n: 'بني سويف', lat: 29.0661, lon: 31.0994 },
  { id: 'minya', n: 'المنيا', lat: 28.1099, lon: 30.7503 },
  { id: 'asyut', n: 'أسيوط', lat: 27.1809, lon: 31.1837 },
  { id: 'sohag', n: 'سوهاج', lat: 26.5569, lon: 31.6948 },
  { id: 'qena', n: 'قنا', lat: 26.1551, lon: 32.7160 },
  { id: 'luxor', n: 'الأقصر', lat: 25.6872, lon: 32.6396 },
  { id: 'aswan', n: 'أسوان', lat: 24.0889, lon: 32.8998 },
  { id: 'hurghada', n: 'الغردقة', lat: 27.2579, lon: 33.8116 },
  { id: 'sharm', n: 'شرم الشيخ', lat: 27.9158, lon: 34.3300 },
  { id: 'marsamatruh', n: 'مرسى مطروح', lat: 31.3543, lon: 27.2373 }
];
export var DEFAULT_CITY = CITIES[0]; /* القاهرة */
export function findCity(id) {
  for (var i = 0; i < CITIES.length; i++) if (CITIES[i].id === id) return CITIES[i];
  return null;
}
/* City whose coordinates match a stored loc (within ~0.02 deg), for labeling existing GPS-less setups. */
export function cityNear(loc) {
  if (!loc) return null;
  for (var i = 0; i < CITIES.length; i++) {
    if (Math.abs(CITIES[i].lat - loc.lat) < 0.02 && Math.abs(CITIES[i].lon - loc.lon) < 0.02) return CITIES[i];
  }
  return null;
}
