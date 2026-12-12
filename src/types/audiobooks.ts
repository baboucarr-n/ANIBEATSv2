export type AudiobookCategoryKey =
  | 'classics'
  | 'african-stories'
  | 'history'
  | 'philosophy'
  | 'mystery'
  | 'self-improvement'
  | 'kids'
  | 'business'
  | 'religion';

export type AudiobookSpeed = 0.75 | 1 | 1.25 | 1.5 | 2;

export type AudiobookSleepTimerMode = 'off' | '15m' | '30m' | '60m' | 'end-of-chapter';

export interface AudiobookChapter {
  id: string;
  bookId: string;
  sectionNumber: number;
  title: string;
  durationSec: number;
  /** Cumulative start offset within the full audiobook in seconds */
  bookStartSec: number;
  /** Fast 64kbps Archive MP3 URL (or best available light stream) for slow internet */
  audioUrlLight: string;
  /** Higher quality 128kbps Archive MP3 URL for silent quality upgrade */
  audioUrlHigh: string;
  reader?: string;
}

export interface AudiobookSummary {
  id: string;
  librivoxId: string;
  title: string;
  author: string;
  description: string;
  coverUrl: string;
  language: string;
  totalTimeSec: number;
  totalTimeFormatted: string;
  numSections: number;
  genres: string[];
  categoryKey?: AudiobookCategoryKey;
  archiveIdentifier?: string;
  librivoxUrl: string;
  gutenbergUrl?: string;
  openLibraryKey?: string;
  /** Always true for LibriVox public domain books */
  isPublicDomain: boolean;
  downloadAllowed: boolean;
  sourceLabel: string;
}

export interface AudiobookDetail extends AudiobookSummary {
  chapters: AudiobookChapter[];
  descriptionSource: 'librivox' | 'gutenberg' | 'openlibrary';
  coverSource: 'archive' | 'openlibrary' | 'fallback';
  gutenbergTextUrl?: string;
}

export interface BestsellerSummaryIdea {
  index: number;
  title: string;
  readMinutes: number;
  body: string;
  keyTakeaway: string;
}

export interface BestsellerBook {
  id: string;
  slug: string;
  title: string;
  author: string;
  category: string;
  year: number;
  description: string;
  coverUrl: string;
  pageCount?: number;
  rating?: number;
  ratingsCount?: number;
  /** True ONLY for verified pre-copyright editions like Original 1937 Think and Grow Rich */
  isPublicDomainEdition?: boolean;
  editionLabel?: string;
  /** Real LibriVox / Internet Archive ID for full in-app playback ONLY when isPublicDomainEdition === true */
  publicDomainBookId?: string;
  /** Official 90s–5min publisher sample audio URL (e.g. Apple Books / iTunes preview) — NEVER full book */
  previewAudioUrl?: string;
  /** Official Google Books / publisher preview link — NEVER full pirated book */
  previewWebUrl?: string;
  previewSourceLabel?: string;
  /** Legal library borrowing links */
  libbyUrl: string;
  overdriveUrl: string;
  hooplaUrl: string;
  /** Official outbound store / affiliate links */
  audibleUrl: string;
  spotifyUrl: string;
  koboUrl: string;
  /** ANIBEATS original 10-min summary (5–7 key ideas in our own words, never book text) */
  summaryMinutes: number;
  summaryIdeas: BestsellerSummaryIdea[];
  metadataSource?: 'google-books' | 'open-library' | 'curated';
}

/** Backwards-compatible alias for existing references */
export type ExternalBestsellerBook = BestsellerBook;

export interface WantToReadItem {
  bookId: string;
  title: string;
  author: string;
  coverUrl: string;
  category: string;
  year: number;
  isPublicDomainEdition?: boolean;
  editionLabel?: string;
  savedAt: string;
}

export interface BestsellerSummaryProgress {
  bookId: string;
  completedIdeaIndices: number[];
  totalIdeas: number;
  progressPct: number;
  lastIdeaIndex: number;
  updatedAt: string;
}

export interface AudiobookBookmark {
  id: string;
  bookId: string;
  chapterIndex: number;
  chapterTitle: string;
  positionSec: number;
  totalBookPositionSec: number;
  note: string;
  isAutoPause: boolean;
  createdAt: string;
}

export interface AudiobookProgressItem {
  bookId: string;
  title: string;
  author: string;
  coverUrl: string;
  chapterIndex: number;
  chapterId: string;
  chapterTitle: string;
  positionSec: number;
  chapterDurationSec: number;
  totalBookPositionSec: number;
  totalBookDurationSec: number;
  progressPct: number;
  speed: AudiobookSpeed;
  updatedAt: string;
  completed?: boolean;
}

export interface AudiobookUserSyncPayload {
  username: string;
  preferredLanguage?: string;
  progressByBookId: Record<string, AudiobookProgressItem>;
  speedByBookId: Record<string, AudiobookSpeed>;
  bookmarksByBookId: Record<string, AudiobookBookmark[]>;
  wantToReadById?: Record<string, WantToReadItem>;
  summaryProgressById?: Record<string, BestsellerSummaryProgress>;
  updatedAt: string;
}

export interface AudiobookCategoryMeta {
  key: AudiobookCategoryKey;
  label: string;
  subtitle: string;
}

export interface AudiobookLanguageOption {
  name: string;
  iso2: string;
  nativeLabel?: string;
  archiveCodes: string[];
}

export interface AudiobookHomeResponse {
  featured: AudiobookSummary[];
  categories: AudiobookCategoryMeta[];
  bestsellers: BestsellerBook[];
  totalPublicDomainCount: number;
  activeLanguage: string;
  activeLanguageCount: number;
  languageCounts: Record<string, number>;
  learnFrenchStories: AudiobookSummary[];
  africanBilingualStories: AudiobookSummary[];
  cached: boolean;
  elapsedMs: number;
}

export interface AudiobookPageResponse {
  books: AudiobookSummary[];
  bestsellerMatches?: BestsellerBook[];
  page: number;
  limit: number;
  hasMore: boolean;
  query?: string;
  category?: AudiobookCategoryKey;
  language?: string;
  totalCount?: number;
  cached: boolean;
  elapsedMs: number;
}

export interface AudiobookLearnChapterText {
  chapterIndex: number;
  heading: string;
  paragraphs: string[];
}

export interface AudiobookLearnTextResponse {
  available: boolean;
  bookId: string;
  audioLanguage: string;
  textLanguage: string;
  gutenbergId?: number;
  gutenbergTitle?: string;
  gutenbergUrl?: string;
  sourceLabel?: string;
  chapters: AudiobookLearnChapterText[];
  reason?: string;
  cached: boolean;
  elapsedMs: number;
}

export interface AudiobookWordTranslationResponse {
  word: string;
  translation: string;
  fromLang: string;
  toLang: string;
  cached: boolean;
}

export const AUDIOBOOK_SPEEDS: readonly AudiobookSpeed[] = [0.75, 1, 1.25, 1.5, 2] as const;

export const AUDIOBOOK_CATEGORIES: readonly AudiobookCategoryMeta[] = [
  { key: 'classics', label: 'Classics', subtitle: 'Timeless literature' },
  { key: 'african-stories', label: 'African Stories', subtitle: 'Folktales, heritage & journeys' },
  { key: 'history', label: 'History', subtitle: 'Civilizations & biographies' },
  { key: 'philosophy', label: 'Philosophy', subtitle: 'Stoics, thinkers & essays' },
  { key: 'mystery', label: 'Mystery', subtitle: 'Detective & suspense' },
  { key: 'self-improvement', label: 'Self-Improvement', subtitle: 'Mindset & discipline' },
  { key: 'kids', label: 'Kids', subtitle: 'Fables & young adventures' },
  { key: 'business', label: 'Business', subtitle: 'Economics & leadership' },
  { key: 'religion', label: 'Religion', subtitle: 'Sacred texts & wisdom' },
] as const;

/** Default Gambia-smart language order: English default, French right next to it */
export const AUDIOBOOK_TOP_LANGUAGES: readonly string[] = [
  'All',
  'English',
  'French',
  'Spanish',
  'German',
  'Italian',
] as const;

export const AUDIOBOOK_ALL_LANGUAGES: readonly AudiobookLanguageOption[] = [
  { name: 'English', iso2: 'en', nativeLabel: 'English', archiveCodes: ['eng', 'English'] },
  { name: 'French', iso2: 'fr', nativeLabel: 'Français', archiveCodes: ['fre', 'fra', 'French', 'Français'] },
  { name: 'Spanish', iso2: 'es', nativeLabel: 'Español', archiveCodes: ['spa', 'Spanish', 'Español'] },
  { name: 'German', iso2: 'de', nativeLabel: 'Deutsch', archiveCodes: ['ger', 'deu', 'German', 'Deutsch'] },
  { name: 'Italian', iso2: 'it', nativeLabel: 'Italiano', archiveCodes: ['ita', 'Italian', 'Italiano'] },
  { name: 'Dutch', iso2: 'nl', nativeLabel: 'Nederlands', archiveCodes: ['dut', 'nld', 'Dutch'] },
  { name: 'Portuguese', iso2: 'pt', nativeLabel: 'Português', archiveCodes: ['por', 'Portuguese'] },
  { name: 'Russian', iso2: 'ru', nativeLabel: 'Русский', archiveCodes: ['rus', 'Russian'] },
  { name: 'Arabic', iso2: 'ar', nativeLabel: 'العربية', archiveCodes: ['ara', 'Arabic'] },
  { name: 'Chinese', iso2: 'zh', nativeLabel: '中文', archiveCodes: ['chi', 'zho', 'Chinese'] },
  { name: 'Japanese', iso2: 'ja', nativeLabel: '日本語', archiveCodes: ['jpn', 'Japanese'] },
  { name: 'Polish', iso2: 'pl', nativeLabel: 'Polski', archiveCodes: ['pol', 'Polish'] },
  { name: 'Latin', iso2: 'la', nativeLabel: 'Latina', archiveCodes: ['lat', 'Latin'] },
  { name: 'Swedish', iso2: 'sv', nativeLabel: 'Svenska', archiveCodes: ['swe', 'Swedish'] },
  { name: 'Greek', iso2: 'el', nativeLabel: 'Ελληνικά', archiveCodes: ['gre', 'ell', 'Greek'] },
  { name: 'Ancient Greek', iso2: 'el', nativeLabel: 'Ἀρχαία Ἑλληνική', archiveCodes: ['grc', 'Ancient Greek'] },
  { name: 'Hebrew', iso2: 'he', nativeLabel: 'עברית', archiveCodes: ['heb', 'Hebrew'] },
  { name: 'Finnish', iso2: 'fi', nativeLabel: 'Suomi', archiveCodes: ['fin', 'Finnish'] },
  { name: 'Danish', iso2: 'da', nativeLabel: 'Dansk', archiveCodes: ['dan', 'Danish'] },
  { name: 'Norwegian', iso2: 'no', nativeLabel: 'Norsk', archiveCodes: ['nor', 'nob', 'nno', 'Norwegian'] },
  { name: 'Czech', iso2: 'cs', nativeLabel: 'Čeština', archiveCodes: ['cze', 'ces', 'Czech'] },
  { name: 'Hungarian', iso2: 'hu', nativeLabel: 'Magyar', archiveCodes: ['hun', 'Hungarian'] },
  { name: 'Romanian', iso2: 'ro', nativeLabel: 'Română', archiveCodes: ['rum', 'ron', 'Romanian'] },
  { name: 'Ukrainian', iso2: 'uk', nativeLabel: 'Українська', archiveCodes: ['ukr', 'Ukrainian'] },
  { name: 'Catalan', iso2: 'ca', nativeLabel: 'Català', archiveCodes: ['cat', 'Catalan'] },
  { name: 'Esperanto', iso2: 'eo', nativeLabel: 'Esperanto', archiveCodes: ['epo', 'Esperanto'] },
  { name: 'Turkish', iso2: 'tr', nativeLabel: 'Türkçe', archiveCodes: ['tur', 'Turkish'] },
  { name: 'Korean', iso2: 'ko', nativeLabel: '한국어', archiveCodes: ['kor', 'Korean'] },
  { name: 'Hindi', iso2: 'hi', nativeLabel: 'हिन्दी', archiveCodes: ['hin', 'Hindi'] },
  { name: 'Urdu', iso2: 'ur', nativeLabel: 'اردو', archiveCodes: ['urd', 'Urdu'] },
  { name: 'Persian', iso2: 'fa', nativeLabel: 'فارسی', archiveCodes: ['per', 'fas', 'Persian'] },
  { name: 'Bengali', iso2: 'bn', nativeLabel: 'বাংলা', archiveCodes: ['ben', 'Bengali'] },
  { name: 'Tamil', iso2: 'ta', nativeLabel: 'தமிழ்', archiveCodes: ['tam', 'Tamil'] },
  { name: 'Sanskrit', iso2: 'sa', nativeLabel: 'संस्कृतम्', archiveCodes: ['san', 'Sanskrit'] },
  { name: 'Vietnamese', iso2: 'vi', nativeLabel: 'Tiếng Việt', archiveCodes: ['vie', 'Vietnamese'] },
  { name: 'Indonesian', iso2: 'id', nativeLabel: 'Bahasa Indonesia', archiveCodes: ['ind', 'Indonesian'] },
  { name: 'Tagalog', iso2: 'tl', nativeLabel: 'Tagalog', archiveCodes: ['tgl', 'Tagalog'] },
  { name: 'Malay', iso2: 'ms', nativeLabel: 'Bahasa Melayu', archiveCodes: ['may', 'msa', 'Malay'] },
  { name: 'Thai', iso2: 'th', nativeLabel: 'ไทย', archiveCodes: ['tha', 'Thai'] },
  { name: 'Swahili', iso2: 'sw', nativeLabel: 'Kiswahili', archiveCodes: ['swa', 'Swahili'] },
  { name: 'Wolof', iso2: 'wo', nativeLabel: 'Wolof', archiveCodes: ['wol', 'Wolof'] },
  { name: 'Yoruba', iso2: 'yo', nativeLabel: 'Yorùbá', archiveCodes: ['yor', 'Yoruba'] },
  { name: 'Hausa', iso2: 'ha', nativeLabel: 'Hausa', archiveCodes: ['hau', 'Hausa'] },
  { name: 'Zulu', iso2: 'zu', nativeLabel: 'isiZulu', archiveCodes: ['zul', 'Zulu'] },
  { name: 'Amharic', iso2: 'am', nativeLabel: 'አማርኛ', archiveCodes: ['amh', 'Amharic'] },
  { name: 'Somali', iso2: 'so', nativeLabel: 'Soomaali', archiveCodes: ['som', 'Somali'] },
  { name: 'Afrikaans', iso2: 'af', nativeLabel: 'Afrikaans', archiveCodes: ['afr', 'Afrikaans'] },
  { name: 'Igbo', iso2: 'ig', nativeLabel: 'Igbo', archiveCodes: ['ibo', 'Igbo'] },
  { name: 'Xhosa', iso2: 'xh', nativeLabel: 'isiXhosa', archiveCodes: ['xho', 'Xhosa'] },
  { name: 'Shona', iso2: 'sn', nativeLabel: 'chiShona', archiveCodes: ['sna', 'Shona'] },
  { name: 'Bambara', iso2: 'bm', nativeLabel: 'Bamanankan', archiveCodes: ['bam', 'Bambara'] },
  { name: 'Fula', iso2: 'ff', nativeLabel: 'Fulfulde', archiveCodes: ['ful', 'Fula'] },
  { name: 'Akan', iso2: 'ak', nativeLabel: 'Akan', archiveCodes: ['aka', 'Akan'] },
  { name: 'Kinyarwanda', iso2: 'rw', nativeLabel: 'Ikinyarwanda', archiveCodes: ['kin', 'Kinyarwanda'] },
  { name: 'Oromo', iso2: 'om', nativeLabel: 'Afaan Oromoo', archiveCodes: ['orm', 'Oromo'] },
  { name: 'Tigrinya', iso2: 'ti', nativeLabel: 'ትግርኛ', archiveCodes: ['tir', 'Tigrinya'] },
  { name: 'Malagasy', iso2: 'mg', nativeLabel: 'Malagasy', archiveCodes: ['mlg', 'Malagasy'] },
  { name: 'Irish', iso2: 'ga', nativeLabel: 'Gaeilge', archiveCodes: ['gle', 'Irish'] },
  { name: 'Welsh', iso2: 'cy', nativeLabel: 'Cymraeg', archiveCodes: ['wel', 'cym', 'Welsh'] },
  { name: 'Scottish Gaelic', iso2: 'gd', nativeLabel: 'Gàidhlig', archiveCodes: ['gla', 'Scottish Gaelic'] },
  { name: 'Icelandic', iso2: 'is', nativeLabel: 'Íslenska', archiveCodes: ['ice', 'isl', 'Icelandic'] },
  { name: 'Croatian', iso2: 'hr', nativeLabel: 'Hrvatski', archiveCodes: ['hrv', 'Croatian'] },
  { name: 'Serbian', iso2: 'sr', nativeLabel: 'Српски', archiveCodes: ['srp', 'Serbian'] },
  { name: 'Bulgarian', iso2: 'bg', nativeLabel: 'Български', archiveCodes: ['bul', 'Bulgarian'] },
  { name: 'Slovak', iso2: 'sk', nativeLabel: 'Slovenčina', archiveCodes: ['slo', 'slk', 'Slovak'] },
  { name: 'Slovenian', iso2: 'sl', nativeLabel: 'Slovenščina', archiveCodes: ['slv', 'Slovenian'] },
  { name: 'Lithuanian', iso2: 'lt', nativeLabel: 'Lietuvių', archiveCodes: ['lit', 'Lithuanian'] },
  { name: 'Latvian', iso2: 'lv', nativeLabel: 'Latviešu', archiveCodes: ['lav', 'Latvian'] },
  { name: 'Estonian', iso2: 'et', nativeLabel: 'Eesti', archiveCodes: ['est', 'Estonian'] },
  { name: 'Armenian', iso2: 'hy', nativeLabel: 'Հայերեն', archiveCodes: ['arm', 'hye', 'Armenian'] },
  { name: 'Georgian', iso2: 'ka', nativeLabel: 'ქართული', archiveCodes: ['geo', 'kat', 'Georgian'] },
  { name: 'Yiddish', iso2: 'yi', nativeLabel: 'ייִדיש', archiveCodes: ['yid', 'Yiddish'] },
  { name: 'Old English', iso2: 'en', nativeLabel: 'Ænglisc', archiveCodes: ['ang', 'Old English'] },
  { name: 'Middle English', iso2: 'en', nativeLabel: 'Middle English', archiveCodes: ['enm', 'Middle English'] },
  { name: 'Occitan', iso2: 'oc', nativeLabel: 'Occitan', archiveCodes: ['oci', 'Occitan'] },
  { name: 'Basque', iso2: 'eu', nativeLabel: 'Euskara', archiveCodes: ['baq', 'eus', 'Basque'] },
  { name: 'Galician', iso2: 'gl', nativeLabel: 'Galego', archiveCodes: ['glg', 'Galician'] },
  { name: 'Breton', iso2: 'br', nativeLabel: 'Brezhoneg', archiveCodes: ['bre', 'Breton'] },
  { name: 'Maltese', iso2: 'mt', nativeLabel: 'Malti', archiveCodes: ['mlt', 'Maltese'] },
  { name: 'Albanian', iso2: 'sq', nativeLabel: 'Shqip', archiveCodes: ['alb', 'sqi', 'Albanian'] },
  { name: 'Macedonian', iso2: 'mk', nativeLabel: 'Македонски', archiveCodes: ['mac', 'mkd', 'Macedonian'] },
  { name: 'Bosnian', iso2: 'bs', nativeLabel: 'Bosanski', archiveCodes: ['bos', 'Bosnian'] },
  { name: 'Belarusian', iso2: 'be', nativeLabel: 'Беларуская', archiveCodes: ['bel', 'Belarusian'] },
  { name: 'Kazakh', iso2: 'kk', nativeLabel: 'Қазақша', archiveCodes: ['kaz', 'Kazakh'] },
  { name: 'Uzbek', iso2: 'uz', nativeLabel: 'Oʻzbekcha', archiveCodes: ['uzb', 'Uzbek'] },
  { name: 'Mongolian', iso2: 'mn', nativeLabel: 'Монгол', archiveCodes: ['mon', 'Mongolian'] },
  { name: 'Tibetan', iso2: 'bo', nativeLabel: 'བོད་སྐད', archiveCodes: ['tib', 'bod', 'Tibetan'] },
  { name: 'Nepali', iso2: 'ne', nativeLabel: 'नेपाली', archiveCodes: ['nep', 'Nepali'] },
  { name: 'Sinhala', iso2: 'si', nativeLabel: 'සිංහල', archiveCodes: ['sin', 'Sinhala'] },
  { name: 'Marathi', iso2: 'mr', nativeLabel: 'मराठी', archiveCodes: ['mar', 'Marathi'] },
  { name: 'Gujarati', iso2: 'gu', nativeLabel: 'ગુજરાતી', archiveCodes: ['guj', 'Gujarati'] },
  { name: 'Punjabi', iso2: 'pa', nativeLabel: 'ਪੰਜਾਬੀ', archiveCodes: ['pan', 'Punjabi'] },
  { name: 'Telugu', iso2: 'te', nativeLabel: 'తెలుగు', archiveCodes: ['tel', 'Telugu'] },
  { name: 'Kannada', iso2: 'kn', nativeLabel: 'ಕನ್ನಡ', archiveCodes: ['kan', 'Kannada'] },
  { name: 'Malayalam', iso2: 'ml', nativeLabel: 'മലയാളം', archiveCodes: ['mal', 'Malayalam'] },
  { name: 'Burmese', iso2: 'my', nativeLabel: 'မြန်မာ', archiveCodes: ['bur', 'mya', 'Burmese'] },
  { name: 'Khmer', iso2: 'km', nativeLabel: 'ខ្មែរ', archiveCodes: ['khm', 'Khmer'] },
  { name: 'Javanese', iso2: 'jv', nativeLabel: 'Basa Jawa', archiveCodes: ['jav', 'Javanese'] },
  { name: 'Cebuano', iso2: 'ceb', nativeLabel: 'Cebuano', archiveCodes: ['ceb', 'Cebuano'] },
  { name: 'Maori', iso2: 'mi', nativeLabel: 'Te Reo Māori', archiveCodes: ['mao', 'mri', 'Maori'] },
  { name: 'Hawaiian', iso2: 'haw', nativeLabel: 'ʻŌlelo Hawaiʻi', archiveCodes: ['haw', 'Hawaiian'] },
  { name: 'Quechua', iso2: 'qu', nativeLabel: 'Runasimi', archiveCodes: ['que', 'Quechua'] },
  { name: 'Guarani', iso2: 'gn', nativeLabel: 'Avañeʼẽ', archiveCodes: ['grn', 'Guarani'] },
  { name: 'Haitian Creole', iso2: 'ht', nativeLabel: 'Kreyòl Ayisyen', archiveCodes: ['hat', 'Haitian'] },
  { name: 'Luxembourgish', iso2: 'lb', nativeLabel: 'Lëtzebuergesch', archiveCodes: ['ltz', 'Luxembourgish'] },
  { name: 'Frisian', iso2: 'fy', nativeLabel: 'Frysk', archiveCodes: ['fry', 'Frisian'] },
  { name: 'Corsican', iso2: 'co', nativeLabel: 'Corsu', archiveCodes: ['cos', 'Corsican'] },
] as const;
