export type CountryCode = 'IN' | 'JP' | 'US' | 'GB' | 'OTHER';

export type Religion = 'HINDUISM' | 'BUDDHISM' | 'CHRISTIANITY' | 'ISLAM' | 'SIKHISM' | 'JAINISM' | 'SECULAR' | 'OTHER';

export type UserInterest = 
  | 'SCRIPTURES'
  | 'ASTROLOGY'
  | 'AYURVEDA'
  | 'MEDITATION'
  | 'RELATIONSHIPS'
  | 'PHILOSOPHY'
  | 'HISTORY';

export interface ConsentFlags {
  astrology: boolean;
  relationshipMatching: boolean;
  aiCounseling: boolean;
  dataCollection: boolean;
}

export interface CulturalContext {
  country: CountryCode;
  languages: string[];
  religion?: Religion;
  tradition?: string;
  culturalBackground?: string; // e.g., "Sanatana", "Zen"
  interests: UserInterest[];
  consentFlags: ConsentFlags;
}

export interface AstrologyData {
  dateOfBirth: string;
  timeOfBirth: string;
  placeOfBirth: string;
  lat?: number;
  lng?: number;
  lagna?: string;
  rashi?: string;
  nakshatra?: string;
}

export interface PsychologyData {
  dominantGuna: 'Sattva' | 'Rajas' | 'Tamas';
  gunaBalance: {
    sattva: number;
    rajas: number;
    tamas: number;
  };
  dosha: 'Vata' | 'Pitta' | 'Kapha';
  doshaBalance: {
    vata: number;
    pitta: number;
    kapha: number;
  };
  personalityTraits: string[];
}

export interface SoulID {
  astrology: AstrologyData;
  psychology: PsychologyData;
  karmicSignature: number;
  signatureHash: string;
  shortId?: string; // Short ID like @username_1234
}

export interface UserStats {
  scripturesRead?: number;
  totalReadingTime?: number;
  aiChatSessions?: number;
  favoriteScriptures?: string[];
  communitiesJoined?: string[];
  versesRead?: number;
  timeSpent?: number;
  currentStreak?: number;
  totalSessions?: number;
  [key: string]: any;
}

export interface UserPreferences {
  displayName?: string;
  theme?: 'light' | 'dark' | 'system';
  language?: string;
  notifications?: {
    email: boolean;
    push: boolean;
    dailyWisdom: boolean;
    readingReminders?: boolean;
    communityUpdates?: boolean;
  };
}

export interface UserRegistration {
  country?: string;
  language?: string;
  religion?: string;
  culturalBackground?: string;
  interests?: string[];
  [key: string]: any;
}

export interface UserSettings {
  ai?: {
    provider?: 'gemini' | 'openai' | 'claude';
    apiKey?: string;
  };
  reading?: {
    fontSize?: 'small' | 'medium' | 'large' | 'xlarge';
    lineSpacing?: 'compact' | 'normal' | 'relaxed';
    showTransliteration?: boolean;
    showWordMeanings?: boolean;
  };
  audio?: {
    ttsVoice?: string;
    playbackSpeed?: string;
  };
  privacy?: {
    showSoulIdPublicly?: boolean;
    showReadingProgress?: boolean;
    allowAiTraining?: boolean;
  };
  [key: string]: any;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName?: string;
  photoURL?: string;
  bio?: string;
  status?: 'active' | 'suspended';
  karma?: number;
  culturalContext: CulturalContext;
  registration?: UserRegistration;
  soulID?: SoulID;
  karmaMeter: {
    points: number;
    level: number;
    glowColor: string;
    activities?: any[];
  };
  stats?: UserStats;
  preferences?: UserPreferences;
  settings?: UserSettings;
  createdAt: Date | string;
  updatedAt: Date | string;
  role?: 'user' | 'admin' | 'moderator' | 'creator';
  isCreator?: boolean;
  isAdmin?: boolean; // Deprecated in favor of role, kept for backward compatibility
}
