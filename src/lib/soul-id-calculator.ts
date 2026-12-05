import { SoulID, AstrologyData, PsychologyData } from '@/types/user';
import {
  computeAstronomicalState,
  computeSiderealAscendant,
  NAKSHATRAS,
  RASHIS,
  resolvePlaceCoordinates,
} from '@/lib/panchang-calculator';

const NAKSHATRA_TRAITS: Record<string, string[]> = {
  Ketu: ['Seeker', 'Detached', 'Intuitive', 'Spiritual'],
  Venus: ['Creative', 'Compassionate', 'Harmonious', 'Refined'],
  Sun: ['Radiant', 'Truthful', 'Courageous', 'Luminous'],
  Moon: ['Nurturing', 'Empathic', 'Reflective', 'Receptive'],
  Mars: ['Focused', 'Resilient', 'Dynamic', 'Protective'],
  Rahu: ['Curious', 'Visionary', 'Innovative', 'Unconventional'],
  Jupiter: ['Wise', 'Devoted', 'Expansive', 'Dharmic'],
  Saturn: ['Disciplined', 'Enduring', 'Patient', 'Grounded'],
  Mercury: ['Articulate', 'Analytical', 'Adaptable', 'Studious'],
};

function parseBirthDateUTC(dateStr?: string, timeStr?: string, tzOffsetMinutes = 330): Date {
  const safeDate = dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? dateStr : '2000-01-01';
  const safeTime = timeStr && /^\d{2}:\d{2}/.test(timeStr) ? timeStr.slice(0, 5) : '12:00';
  const [y, m, d] = safeDate.split('-').map(Number);
  const [hh, mm] = safeTime.split(':').map(Number);
  const utcMs = Date.UTC(y, m - 1, d, hh, mm, 0) - tzOffsetMinutes * 60_000;
  return new Date(utcMs);
}

export function buildShortIdCandidate(displayName?: string | null, seedNumber?: number): string {
  const base = (displayName || 'seeker')
    .split(/\s+/)[0]
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '') || 'seeker';
  const suffix = seedNumber ? String(seedNumber).slice(-4) : String(Math.floor(100 + Math.random() * 899));
  return `@${base}_${suffix}`;
}

export function calculateSoulID(
  data: Partial<AstrologyData>,
  psychologyOverride?: Partial<PsychologyData>
): SoulID {
  const coords = resolvePlaceCoordinates(data.placeOfBirth);
  const lat = typeof data.lat === 'number' ? data.lat : coords.lat;
  const lng = typeof data.lng === 'number' ? data.lng : coords.lng;
  const birthDate = parseBirthDateUTC(data.dateOfBirth, data.timeOfBirth, coords.tzOffsetMinutes);

  const astro = computeAstronomicalState(birthDate);
  const ascDeg = computeSiderealAscendant(birthDate, lat, lng);

  const rashiIndex = Math.floor(astro.moonSidereal / 30) % 12;
  const nakshatraIndex = Math.floor(astro.moonSidereal / (360 / 27)) % 27;
  const lagnaIndex = Math.floor(ascDeg / 30) % 12;

  const rashi = RASHIS[rashiIndex];
  const nakshatraMeta = NAKSHATRAS[nakshatraIndex];
  const lagna = RASHIS[lagnaIndex];

  // Deterministic karmic signature derived from sidereal longitudes + birth input string
  const signatureSeed = Math.abs(
    Math.round(astro.moonSidereal * 100) * 13 +
      Math.round(astro.sunSidereal * 100) * 7 +
      Math.round(ascDeg * 100) * 19
  );
  const karmicSignature = (signatureSeed % 8999) + 1000;

  // Derive balanced default Guna profile from Nakshatra lord & element
  const ruler = nakshatraMeta.ruler;
  const isSattvaRuler = ruler === 'Moon' || ruler === 'Jupiter' || ruler === 'Sun';
  const isRajasRuler = ruler === 'Venus' || ruler === 'Mars' || ruler === 'Mercury';

  const defaultGuna: 'Sattva' | 'Rajas' | 'Tamas' = isSattvaRuler
    ? 'Sattva'
    : isRajasRuler
      ? 'Rajas'
      : 'Tamas';

  const gunaBalance = psychologyOverride?.gunaBalance || {
    sattva: isSattvaRuler ? 48 + (rashiIndex % 15) : 34 + (rashiIndex % 10),
    rajas: isRajasRuler ? 44 + (nakshatraIndex % 12) : 28 + (lagnaIndex % 10),
    tamas: 0,
  };
  if (!psychologyOverride?.gunaBalance) {
    gunaBalance.tamas = Math.max(10, 100 - gunaBalance.sattva - gunaBalance.rajas);
  }

  // Ayurveda element mapping by Rashi element (Fire->Pitta, Earth/Water->Kapha, Air->Vata)
  const elemIdx = rashiIndex % 4; // 0: Fire, 1: Earth, 2: Air, 3: Water
  const defaultDosha: 'Vata' | 'Pitta' | 'Kapha' =
    elemIdx === 0 ? 'Pitta' : elemIdx === 2 ? 'Vata' : 'Kapha';

  const doshaBalance = psychologyOverride?.doshaBalance || {
    vata: defaultDosha === 'Vata' ? 45 : 28,
    pitta: defaultDosha === 'Pitta' ? 45 : 30,
    kapha: defaultDosha === 'Kapha' ? 45 : 27,
  };

  const psychology: PsychologyData = {
    dominantGuna: psychologyOverride?.dominantGuna || defaultGuna,
    gunaBalance,
    dosha: psychologyOverride?.dosha || defaultDosha,
    doshaBalance,
    personalityTraits:
      psychologyOverride?.personalityTraits || NAKSHATRA_TRAITS[ruler] || ['Seeker', 'Reflective', 'Mindful', 'Steady'],
  };

  return {
    astrology: {
      dateOfBirth: data.dateOfBirth || '',
      timeOfBirth: data.timeOfBirth || '',
      placeOfBirth: data.placeOfBirth || coords.label,
      lat,
      lng,
      rashi,
      nakshatra: nakshatraMeta.name,
      lagna,
    },
    psychology,
    karmicSignature,
    signatureHash: `soul_${signatureSeed.toString(36)}`,
  };
}

export function getKarmicGlowColor(psychology: PsychologyData): string {
  if (psychology.dominantGuna === 'Sattva') return '#fbbf24';
  if (psychology.dominantGuna === 'Rajas') return '#ef4444';
  return '#3b82f6';
}
