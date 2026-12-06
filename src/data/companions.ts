export interface AiCompanionCharacter {
  id: 'aria' | 'kavi' | 'mira';
  name: string;
  role: string;
  chapterIndex: number;
  quote: string;
  specialty: string;
  image: string;
  accentHex: string;
}

export const AI_COMPANIONS: readonly AiCompanionCharacter[] = [
  {
    id: 'aria',
    name: 'Aria',
    role: 'Socratic AI Mentor',
    chapterIndex: 0,
    quote: 'Tell me what happens at index mid — I guide your reasoning without spoiling the answer.',
    specialty: '3-Turn Socratic Traces & Holistic CS',
    image: '/src/assets/images/companion_mentor_aria_1796551826456.jpg',
    accentHex: '#A8E27C',
  },
  {
    id: 'kavi',
    name: 'Kavi',
    role: '3D Algorithm Architect',
    chapterIndex: 1,
    quote: 'Watch every comparison split the array in half across living 3D twilight monoliths.',
    specialty: '3D Binary Search & Halving Invariants',
    image: '/src/assets/images/companion_architect_kavi_1796551829966.jpg',
    accentHex: '#5BA4F5',
  },
  {
    id: 'mira',
    name: 'Mira',
    role: 'Mastery & Quiz Strategist',
    chapterIndex: 3,
    quote: 'Build real streaks, unlock all 6 badges, and turn visual intuition into lasting mastery.',
    specialty: 'Adaptive Quizzes, Streaks & Badges',
    image: '/src/assets/images/companion_strategist_mira_1796551829806.jpg',
    accentHex: '#A8E27C',
  },
] as const;

export interface PresetAvatarOption {
  id: string;
  label: string;
  src: string;
}

export const PRESET_SCHOLAR_AVATARS: readonly PresetAvatarOption[] = [
  {
    id: 'aria',
    label: 'Aria · Mentor',
    src: '/src/assets/images/companion_mentor_aria_1796551826456.jpg',
  },
  {
    id: 'kavi',
    label: 'Kavi · Architect',
    src: '/src/assets/images/companion_architect_kavi_1796551829966.jpg',
  },
  {
    id: 'mira',
    label: 'Mira · Strategist',
    src: '/src/assets/images/companion_strategist_mira_1796551829806.jpg',
  },
  {
    id: 'crest',
    label: 'Citadel Crest',
    src: '/src/assets/images/yugaantar_badge_emblem_1796494831495.jpg',
  },
] as const;
