export interface PanchangData {
  dateISO: string;
  locationLabel: string;
  vara: string;
  sunrise: string;
  sunset: string;
  rashi: string;
  sunRashi: string;
  tithi: {
    name: string;
    number: number;
    paksha: 'Shukla' | 'Krishna';
    percentageCompleted: number;
  };
  nakshatra: {
    name: string;
    deity: string;
    ruler: string;
    pada: number;
  };
  yoga: {
    name: string;
    meaning: string;
  };
  karana: {
    name: string;
    category: string;
  };
  rahuKalam: {
    start: string;
    end: string;
  };
  auspiciousTime: {
    abhijitMuhurta: string;
  };
  ephemeris: {
    ayanamsaDeg: number;
    sunSiderealDeg: number;
    moonSiderealDeg: number;
  };
}

export interface PlaceCoordinate {
  label: string;
  lat: number;
  lng: number;
  tzOffsetMinutes: number;
}

export const PLACE_PRESETS: PlaceCoordinate[] = [
  { label: 'Kashi (Varanasi), India', lat: 25.3176, lng: 82.9739, tzOffsetMinutes: 330 },
  { label: 'Ujjain, India', lat: 23.1765, lng: 75.7885, tzOffsetMinutes: 330 },
  { label: 'New Delhi, India', lat: 28.6139, lng: 77.2090, tzOffsetMinutes: 330 },
  { label: 'Mumbai, India', lat: 19.0760, lng: 72.8777, tzOffsetMinutes: 330 },
  { label: 'Bengaluru, India', lat: 12.9716, lng: 77.5946, tzOffsetMinutes: 330 },
  { label: 'Chennai, India', lat: 13.0827, lng: 80.2707, tzOffsetMinutes: 330 },
  { label: 'Kolkata, India', lat: 22.5726, lng: 88.3639, tzOffsetMinutes: 330 },
  { label: 'London, UK', lat: 51.5074, lng: -0.1278, tzOffsetMinutes: 0 },
  { label: 'New York, USA', lat: 40.7128, lng: -74.0060, tzOffsetMinutes: -300 },
  { label: 'San Francisco, USA', lat: 37.7749, lng: -122.4194, tzOffsetMinutes: -480 },
  { label: 'Tokyo, Japan', lat: 35.6762, lng: 139.6503, tzOffsetMinutes: 540 },
];

export const RASHIS = [
  'Mesha (Aries)',
  'Vrishabha (Taurus)',
  'Mithuna (Gemini)',
  'Karka (Cancer)',
  'Simha (Leo)',
  'Kanya (Virgo)',
  'Tula (Libra)',
  'Vrishchika (Scorpio)',
  'Dhanu (Sagittarius)',
  'Makara (Capricorn)',
  'Kumbha (Aquarius)',
  'Meena (Pisces)',
] as const;

export const NAKSHATRAS = [
  { name: 'Ashwini', deity: 'Ashwini Kumaras', ruler: 'Ketu' },
  { name: 'Bharani', deity: 'Yama', ruler: 'Venus' },
  { name: 'Krittika', deity: 'Agni', ruler: 'Sun' },
  { name: 'Rohini', deity: 'Brahma', ruler: 'Moon' },
  { name: 'Mrigashira', deity: 'Soma', ruler: 'Mars' },
  { name: 'Ardra', deity: 'Rudra', ruler: 'Rahu' },
  { name: 'Punarvasu', deity: 'Aditi', ruler: 'Jupiter' },
  { name: 'Pushya', deity: 'Brihaspati', ruler: 'Saturn' },
  { name: 'Ashlesha', deity: 'Nagas', ruler: 'Mercury' },
  { name: 'Magha', deity: 'Pitrs', ruler: 'Ketu' },
  { name: 'Purva Phalguni', deity: 'Bhaga', ruler: 'Venus' },
  { name: 'Uttara Phalguni', deity: 'Aryaman', ruler: 'Sun' },
  { name: 'Hasta', deity: 'Savitar', ruler: 'Moon' },
  { name: 'Chitra', deity: 'Vishwakarma', ruler: 'Mars' },
  { name: 'Swati', deity: 'Vayu', ruler: 'Rahu' },
  { name: 'Vishakha', deity: 'Indragni', ruler: 'Jupiter' },
  { name: 'Anuradha', deity: 'Mitra', ruler: 'Saturn' },
  { name: 'Jyeshtha', deity: 'Indra', ruler: 'Mercury' },
  { name: 'Mula', deity: 'Nirriti', ruler: 'Ketu' },
  { name: 'Purva Ashadha', deity: 'Apas', ruler: 'Venus' },
  { name: 'Uttara Ashadha', deity: 'Vishwadevas', ruler: 'Sun' },
  { name: 'Shravana', deity: 'Vishnu', ruler: 'Moon' },
  { name: 'Dhanishta', deity: 'Eight Vasus', ruler: 'Mars' },
  { name: 'Shatabhisha', deity: 'Varuna', ruler: 'Rahu' },
  { name: 'Purva Bhadrapada', deity: 'Aja Ekapada', ruler: 'Jupiter' },
  { name: 'Uttara Bhadrapada', deity: 'Ahirbudhnya', ruler: 'Saturn' },
  { name: 'Revati', deity: 'Pushan', ruler: 'Mercury' },
] as const;

const TITHI_NAMES = [
  'Pratipada',
  'Dwitiya',
  'Tritiya',
  'Chaturthi',
  'Panchami',
  'Shasthi',
  'Saptami',
  'Ashtami',
  'Navami',
  'Dashami',
  'Ekadashi',
  'Dwadashi',
  'Trayodashi',
  'Chaturdashi',
];

const YOGAS = [
  { name: 'Vishkambha', meaning: 'Overcoming obstacles' },
  { name: 'Priti', meaning: 'Joy and affection' },
  { name: 'Ayushman', meaning: 'Longevity and vitality' },
  { name: 'Saubhagya', meaning: 'Good fortune' },
  { name: 'Shobhana', meaning: 'Splendor and harmony' },
  { name: 'Atiganda', meaning: 'Transformative challenges' },
  { name: 'Sukarma', meaning: 'Noble action' },
  { name: 'Dhriti', meaning: 'Steadfast patience' },
  { name: 'Shula', meaning: 'Piercing focus' },
  { name: 'Ganda', meaning: 'Deep introspection' },
  { name: 'Vriddhi', meaning: 'Growth and flourishing' },
  { name: 'Dhruva', meaning: 'Cosmic stillness' },
  { name: 'Vyaghata', meaning: 'Dynamic power' },
  { name: 'Harshana', meaning: 'Radiant delight' },
  { name: 'Vajra', meaning: 'Diamond resolve' },
  { name: 'Siddhi', meaning: 'Attainment and mastery' },
  { name: 'Vyatipata', meaning: 'Karmic recalibration' },
  { name: 'Variyan', meaning: 'Sublime excellence' },
  { name: 'Parigha', meaning: 'Inner boundaries' },
  { name: 'Shiva', meaning: 'Auspicious grace' },
  { name: 'Siddha', meaning: 'Creative perfection' },
  { name: 'Sadhya', meaning: 'Accomplished aim' },
  { name: 'Shubha', meaning: 'Sattvic wellness' },
  { name: 'Shukla', meaning: 'Luminous clarity' },
  { name: 'Brahma', meaning: 'Creative wisdom' },
  { name: 'Indra', meaning: 'Sovereign leadership' },
  { name: 'Vaidhriti', meaning: 'Self-restraint' },
] as const;

const MOVABLE_KARANAS = ['Bava', 'Balava', 'Kaulava', 'Taitila', 'Garija', 'Vanija', 'Vishti'] as const;
const VARAS = ['Ravivara (Sun)', 'Somavara (Moon)', 'Mangalavara (Mars)', 'Budhavara (Mercury)', 'Guruvara (Jupiter)', 'Shukravara (Venus)', 'Shanivara (Saturn)'] as const;

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;

export function normDeg(deg: number): number {
  const m = deg % 360;
  return m < 0 ? m + 360 : m;
}

/** Resolve city string to approximate geographic coordinates without external geocoding calls. */
export function resolvePlaceCoordinates(place?: string): PlaceCoordinate {
  const q = (place || '').trim().toLowerCase();
  if (!q) return PLACE_PRESETS[0];

  const aliases: Array<[string[], PlaceCoordinate]> = [
    [['kashi', 'varanasi', 'banaras'], PLACE_PRESETS[0]],
    [['ujjain', 'indore', 'bhopal'], PLACE_PRESETS[1]],
    [['delhi', 'ncr', 'noida', 'gurgaon', 'haridwar', 'rishikesh', 'ayodhya', 'mathura', 'india'], PLACE_PRESETS[2]],
    [['mumbai', 'pune', 'nashik', 'gujarat', 'ahmedabad', 'surat'], PLACE_PRESETS[3]],
    [['bengaluru', 'bangalore', 'mysuru', 'mysore', 'hubli', 'dharwad', 'karnataka'], PLACE_PRESETS[4]],
    [['chennai', 'madras', 'tirupati', 'madurai', 'coimbatore', 'kochi'], PLACE_PRESETS[5]],
    [['kolkata', 'calcutta', 'bhubaneswar', 'puri', 'patna'], PLACE_PRESETS[6]],
    [['london', 'uk', 'united kingdom', 'manchester', 'england'], PLACE_PRESETS[7]],
    [['new york', 'nyc', 'boston', 'toronto', 'washington', 'usa', 'us'], PLACE_PRESETS[8]],
    [['san francisco', 'los angeles', 'california', 'seattle', 'vancouver'], PLACE_PRESETS[9]],
    [['tokyo', 'kyoto', 'osaka', 'japan'], PLACE_PRESETS[10]],
  ];

  for (const [keys, coord] of aliases) {
    if (keys.some((k) => q.includes(k))) {
      return { ...coord, label: place?.trim() || coord.label };
    }
  }

  return {
    label: place?.trim() || PLACE_PRESETS[0].label,
    lat: PLACE_PRESETS[0].lat,
    lng: PLACE_PRESETS[0].lng,
    tzOffsetMinutes: PLACE_PRESETS[0].tzOffsetMinutes,
  };
}

/**
 * Lahiri (Chitrapaksha) Ayanamsa anchored at Indian Calendar Reform Committee epoch
 * JD 2435553.5 (21 March 1956, 23d 15m 00s), matching @prisri/jyotish.
 */
export function getLahiriAyanamsa(date: Date): number {
  const jd = date.getTime() / 86400000 + 2440587.5;
  const t = (jd - 2451545.0) / 36525.0;
  const offsetSec = 5029.0966 * t + 1.11161 * t * t;
  const anchorSec = 23 * 3600 + 51 * 60 + 41.643;
  return (anchorSec + offsetSec) / 3600;
}

/** Compute apparent tropical Sun & Moon ecliptic longitudes + solar declination & equation of time. */
export function computeAstronomicalState(date: Date) {
  const jd = date.getTime() / 86400000 + 2440587.5;
  const d = jd - 2451545.0;
  const t = d / 36525.0;

  // Mean anomaly and mean longitude of the Sun (Meeus Ch. 25)
  const g = normDeg(357.5291092 + 35999.0502909 * t - 0.0001536 * t * t);
  const L0 = normDeg(280.46646 + 36000.76983 * t + 0.0003032 * t * t);
  const cSun =
    (1.914602 - 0.004817 * t - 0.000014 * t * t) * Math.sin(g * DEG) +
    (0.019993 - 0.000101 * t) * Math.sin(2 * g * DEG) +
    0.000289 * Math.sin(3 * g * DEG);
  const omega = normDeg(125.04 - 1934.136 * t);
  const sunTropical = normDeg(L0 + cSun - 0.00569 - 0.00478 * Math.sin(omega * DEG));

  // Mean obliquity of the ecliptic
  const epsDeg = 23.439291 - 0.0130042 * t;
  const sunRA = Math.atan2(
    Math.cos(epsDeg * DEG) * Math.sin(sunTropical * DEG),
    Math.cos(sunTropical * DEG)
  ) * RAD;
  const sunDeclDeg = Math.asin(Math.sin(epsDeg * DEG) * Math.sin(sunTropical * DEG)) * RAD;
  const eotMinutes = 4 * normSignedDeg(L0 - normDeg(sunRA));

  // Moon mean elements & principal perturbations (Meeus Ch. 47)
  const Lp = normDeg(218.3164477 + 481267.88123421 * t);
  const D = normDeg(297.8501921 + 445267.1114034 * t);
  const Mp = normDeg(134.9633964 + 477198.8675055 * t);
  const F = normDeg(93.272095 + 483202.0175233 * t);
  const M = normDeg(357.5291092 + 35999.0502909 * t);

  const moonCorr =
    6.288774 * Math.sin(Mp * DEG) +
    1.274027 * Math.sin((2 * D - Mp) * DEG) +
    0.658314 * Math.sin(2 * D * DEG) +
    0.213618 * Math.sin(2 * Mp * DEG) -
    0.185116 * Math.sin(M * DEG) -
    0.114332 * Math.sin(2 * F * DEG) +
    0.058793 * Math.sin((2 * D - 2 * Mp) * DEG) +
    0.057066 * Math.sin((2 * D - M - Mp) * DEG) +
    0.053322 * Math.sin((2 * D + Mp) * DEG) +
    0.045758 * Math.sin((2 * D - M) * DEG) -
    0.040923 * Math.sin((M - Mp) * DEG) -
    0.03472 * Math.sin(D * DEG) -
    0.030383 * Math.sin((M + Mp) * DEG);

  const moonTropical = normDeg(Lp + moonCorr);
  const ayanamsa = getLahiriAyanamsa(date);
  const sunSidereal = normDeg(sunTropical - ayanamsa);
  const moonSidereal = normDeg(moonTropical - ayanamsa);

  return {
    jd,
    epsDeg,
    sunDeclDeg,
    eotMinutes,
    ayanamsa,
    sunTropical,
    moonTropical,
    sunSidereal,
    moonSidereal,
  };
}

function normSignedDeg(deg: number): number {
  let d = normDeg(deg);
  if (d > 180) d -= 360;
  return d;
}

/** Compute sidereal Lagna (Ascendant degree 0..360) for a UTC timestamp & geographic coordinates. */
export function computeSiderealAscendant(date: Date, latDeg: number, lngDeg: number): number {
  const astro = computeAstronomicalState(date);
  const t = (astro.jd - 2451545.0) / 36525.0;
  const gmstDeg = normDeg(
    280.46061837 + 360.98564736629 * (astro.jd - 2451545.0) + 0.000387933 * t * t
  );
  const lstRad = normDeg(gmstDeg + lngDeg) * DEG;
  const epsRad = astro.epsDeg * DEG;
  const latRad = latDeg * DEG;

  // Standard ecliptic ascendant formula
  const y = -Math.cos(lstRad);
  const x = Math.sin(lstRad) * Math.cos(epsRad) + Math.tan(latRad) * Math.sin(epsRad);
  const tropAsc = normDeg(Math.atan2(y, x) * RAD);
  return normDeg(tropAsc - astro.ayanamsa);
}

function formatClockMinutes(totalMinutes: number): string {
  const mins = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function format12HourClock(totalMinutes: number): string {
  const mins = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function getRealTimePanchang(
  date: Date = new Date(),
  place?: string | PlaceCoordinate
): PanchangData {
  const loc = typeof place === 'object' && place ? place : resolvePlaceCoordinates(place);
  const astro = computeAstronomicalState(date);

  // Solar zenith angle 90.833 deg (standard refraction + solar radius)
  const cosH0 =
    (Math.cos(90.833 * DEG) - Math.sin(loc.lat * DEG) * Math.sin(astro.sunDeclDeg * DEG)) /
    (Math.cos(loc.lat * DEG) * Math.cos(astro.sunDeclDeg * DEG));
  const clampedH0 = Math.max(-1, Math.min(1, cosH0));
  const haDeg = Math.acos(clampedH0) * RAD;

  const solarNoonMinutes = 720 - 4 * loc.lng - astro.eotMinutes + loc.tzOffsetMinutes;
  const halfDayMinutes = haDeg * 4;
  const sunriseMinutes = solarNoonMinutes - halfDayMinutes;
  const sunsetMinutes = solarNoonMinutes + halfDayMinutes;

  // Tithi from elongation Moon - Sun (0..360 -> 30 tithis of 12 deg each)
  const elongation = normDeg(astro.moonTropical - astro.sunTropical);
  const tithiFloat = elongation / 12;
  const tithiIndex0 = Math.floor(tithiFloat); // 0..29
  const paksha: 'Shukla' | 'Krishna' = tithiIndex0 < 15 ? 'Shukla' : 'Krishna';
  const pakshaNum = (tithiIndex0 % 15) + 1; // 1..15
  const tithiName =
    pakshaNum === 15 ? (paksha === 'Shukla' ? 'Purnima' : 'Amavasya') : TITHI_NAMES[pakshaNum - 1];
  const tithiPct = Math.round((tithiFloat - tithiIndex0) * 100);

  // Nakshatra & Pada from Sidereal Moon (27 nakshatras of 13.3333 deg each)
  const nakSpan = 360 / 27;
  const nakIndex = Math.floor(astro.moonSidereal / nakSpan) % 27;
  const nakOffset = astro.moonSidereal - nakIndex * nakSpan;
  const pada = Math.min(4, Math.floor(nakOffset / (nakSpan / 4)) + 1);
  const nakshatraData = NAKSHATRAS[nakIndex];

  // Rashi
  const rashi = RASHIS[Math.floor(astro.moonSidereal / 30) % 12];
  const sunRashi = RASHIS[Math.floor(astro.sunSidereal / 30) % 12];

  // Yoga: Sidereal Sun + Sidereal Moon
  const yogaIndex = Math.floor(normDeg(astro.sunSidereal + astro.moonSidereal) / nakSpan) % 27;
  const yogaData = YOGAS[yogaIndex];

  // Karana: 60 half-tithis of 6 deg each
  const halfTithi = Math.floor(elongation / 6) % 60;
  let karanaName: string;
  let karanaCategory: string;
  if (halfTithi === 0) {
    karanaName = 'Kimstughna';
    karanaCategory = 'Sthira (Fixed)';
  } else if (halfTithi === 57) {
    karanaName = 'Shakuni';
    karanaCategory = 'Sthira (Fixed)';
  } else if (halfTithi === 58) {
    karanaName = 'Chatushpada';
    karanaCategory = 'Sthira (Fixed)';
  } else if (halfTithi === 59) {
    karanaName = 'Naga';
    karanaCategory = 'Sthira (Fixed)';
  } else {
    karanaName = MOVABLE_KARANAS[(halfTithi - 1) % 7];
    karanaCategory = 'Chara (Movable)';
  }

  // Rahu Kalam is 1/8th of local daylight hours, ordered by weekday [Sun=8, Mon=2, Tue=7, Wed=5, Thu=6, Fri=4, Sat=3] (1-based segments)
  const segmentMap = [7, 1, 6, 4, 5, 3, 2]; // 0-based segments
  const dayOfWeek = date.getDay();
  const segLen = (sunsetMinutes - sunriseMinutes) / 8;
  const segIdx = segmentMap[dayOfWeek];
  const rahuStart = sunriseMinutes + segIdx * segLen;
  const rahuEnd = rahuStart + segLen;

  // Abhijit Muhurta: centered on local solar noon (48 mins total)
  const abhijitStart = solarNoonMinutes - 24;
  const abhijitEnd = solarNoonMinutes + 24;

  return {
    dateISO: date.toISOString().slice(0, 10),
    locationLabel: loc.label,
    vara: VARAS[dayOfWeek],
    sunrise: formatClockMinutes(sunriseMinutes),
    sunset: formatClockMinutes(sunsetMinutes),
    rashi,
    sunRashi,
    tithi: {
      name: tithiName,
      number: pakshaNum,
      paksha,
      percentageCompleted: Math.max(0, Math.min(99, tithiPct)),
    },
    nakshatra: {
      name: nakshatraData.name,
      deity: nakshatraData.deity,
      ruler: nakshatraData.ruler,
      pada,
    },
    yoga: {
      name: yogaData.name,
      meaning: yogaData.meaning,
    },
    karana: {
      name: karanaName,
      category: karanaCategory,
    },
    rahuKalam: {
      start: formatClockMinutes(rahuStart),
      end: formatClockMinutes(rahuEnd),
    },
    auspiciousTime: {
      abhijitMuhurta: `${format12HourClock(abhijitStart)} - ${format12HourClock(abhijitEnd)}`,
    },
    ephemeris: {
      ayanamsaDeg: Number(astro.ayanamsa.toFixed(4)),
      sunSiderealDeg: Number(astro.sunSidereal.toFixed(2)),
      moonSiderealDeg: Number(astro.moonSidereal.toFixed(2)),
    },
  };
}
