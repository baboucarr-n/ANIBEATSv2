import type {
  AudiobookCategoryKey,
  AudiobookSummary,
  BestsellerBook,
  BestsellerSummaryIdea,
} from '../types/audiobooks';

export const AUDIOBOOK_LANGUAGE_COUNTS_FALLBACK: Record<string, number> = {
  All: 22340,
  English: 17420,
  French: 1024,
  Spanish: 685,
  German: 1410,
  Italian: 512,
  Dutch: 340,
  Portuguese: 195,
  Russian: 142,
  Arabic: 48,
  Latin: 112,
};

function makeFallbackBook(input: {
  id: string;
  title: string;
  author: string;
  language: string;
  totalTimeFormatted: string;
  totalTimeSec: number;
  numSections: number;
  categoryKey: AudiobookCategoryKey;
  genres: string[];
  description: string;
}): AudiobookSummary {
  const iaId = input.id.replace(/^ia:/, '');
  return {
    id: input.id,
    librivoxId: iaId,
    title: input.title,
    author: input.author,
    description: input.description,
    coverUrl: `https://archive.org/services/img/${encodeURIComponent(iaId)}`,
    language: input.language,
    totalTimeSec: input.totalTimeSec,
    totalTimeFormatted: input.totalTimeFormatted,
    numSections: input.numSections,
    genres: input.genres,
    categoryKey: input.categoryKey,
    archiveIdentifier: iaId,
    librivoxUrl: `https://archive.org/details/${encodeURIComponent(iaId)}`,
    isPublicDomain: true,
    downloadAllowed: true,
    sourceLabel: 'LibriVox · Internet Archive',
  };
}

export const AUDIOBOOK_FALLBACK_CATALOG: AudiobookSummary[] = [
  // English (22 verified public-domain classics across all categories)
  makeFallbackBook({
    id: 'ia:art_of_war_librivox',
    title: 'The Art of War',
    author: 'Sun Tzu',
    language: 'English',
    totalTimeFormatted: '1h 12m',
    totalTimeSec: 4334,
    numSections: 13,
    categoryKey: 'philosophy',
    genres: ['Philosophy', 'Strategy', 'Business'],
    description: 'Ancient treatise on strategy, preparation, and decisive leadership translated into English.',
  }),
  makeFallbackBook({
    id: 'ia:alice_in_wonderland_librivox',
    title: "Alice's Adventures in Wonderland",
    author: 'Lewis Carroll',
    language: 'English',
    totalTimeFormatted: '2h 58m',
    totalTimeSec: 10731,
    numSections: 12,
    categoryKey: 'kids',
    genres: ['Kids', 'Fantasy', 'Classics'],
    description: 'Young Alice tumbles down a rabbit hole into a whimsical realm of riddles and talking creatures.',
  }),
  makeFallbackBook({
    id: 'ia:adventures_holmes',
    title: 'The Adventures of Sherlock Holmes',
    author: 'Sir Arthur Conan Doyle',
    language: 'English',
    totalTimeFormatted: '10h 18m',
    totalTimeSec: 37079,
    numSections: 12,
    categoryKey: 'mystery',
    genres: ['Mystery', 'Detective', 'Classics'],
    description: 'Twelve brilliant detective cases solved by Sherlock Holmes and Dr. John Watson in Victorian London.',
  }),
  makeFallbackBook({
    id: 'ia:tom_sawyer_librivox',
    title: 'The Adventures of Tom Sawyer',
    author: 'Mark Twain',
    language: 'English',
    totalTimeFormatted: '6h 46m',
    totalTimeSec: 24372,
    numSections: 35,
    categoryKey: 'classics',
    genres: ['Classics', 'Adventure'],
    description: 'Mark Twain’s timeless story of boyhood mischief and river adventures along the Mississippi.',
  }),
  makeFallbackBook({
    id: 'ia:pride_and_prejudice_librivox',
    title: 'Pride and Prejudice',
    author: 'Jane Austen',
    language: 'English',
    totalTimeFormatted: '13h 06m',
    totalTimeSec: 47204,
    numSections: 61,
    categoryKey: 'classics',
    genres: ['Classics', 'Romance'],
    description: 'Elizabeth Bennet and Mr. Darcy navigate wit, family pride, and society in Regency England.',
  }),
  makeFallbackBook({
    id: 'ia:dracula_librivox',
    title: 'Dracula',
    author: 'Bram Stoker',
    language: 'English',
    totalTimeFormatted: '16h 31m',
    totalTimeSec: 59469,
    numSections: 27,
    categoryKey: 'mystery',
    genres: ['Mystery', 'Gothic', 'Classics'],
    description: 'Bram Stoker’s epistolary gothic masterpiece told through diaries, letters, and ship logs.',
  }),
  makeFallbackBook({
    id: 'ia:moby_dick_librivox',
    title: 'Moby-Dick, or the Whale',
    author: 'Herman Melville',
    language: 'English',
    totalTimeFormatted: '24h 37m',
    totalTimeSec: 88670,
    numSections: 135,
    categoryKey: 'classics',
    genres: ['Classics', 'Sea Adventure'],
    description: 'Ishmael sails aboard the Pequod under Captain Ahab in pursuit of the legendary white whale.',
  }),
  makeFallbackBook({
    id: 'ia:huck_finn_librivox',
    title: 'Adventures of Huckleberry Finn',
    author: 'Mark Twain',
    language: 'English',
    totalTimeFormatted: '10h 42m',
    totalTimeSec: 38527,
    numSections: 43,
    categoryKey: 'classics',
    genres: ['Classics', 'Adventure'],
    description: 'Huck and Jim journey down the Mississippi River in one of American literature’s defining novels.',
  }),
  makeFallbackBook({
    id: 'ia:count_monte_cristo_0711_librivox',
    title: 'The Count of Monte Cristo',
    author: 'Alexandre Dumas',
    language: 'English',
    totalTimeFormatted: '49h 43m',
    totalTimeSec: 178995,
    numSections: 117,
    categoryKey: 'mystery',
    genres: ['Mystery', 'Adventure', 'Classics'],
    description: 'Wrongfully imprisoned Edmond Dantès escapes to orchestrate an unforgettable tale of justice.',
  }),
  makeFallbackBook({
    id: 'ia:peter_pan_0707_librivox',
    title: 'Peter Pan',
    author: 'J. M. Barrie',
    language: 'English',
    totalTimeFormatted: '5h 04m',
    totalTimeSec: 18249,
    numSections: 17,
    categoryKey: 'kids',
    genres: ['Kids', 'Fantasy'],
    description: 'Wendy and her brothers fly with Peter Pan to Neverland in J. M. Barrie’s beloved classic.',
  }),
  makeFallbackBook({
    id: 'ia:secret_garden_librivox',
    title: 'The Secret Garden',
    author: 'Frances Hodgson Burnett',
    language: 'English',
    totalTimeFormatted: '9h 08m',
    totalTimeSec: 32905,
    numSections: 27,
    categoryKey: 'kids',
    genres: ['Kids', 'Classics'],
    description: 'A hidden walled garden transforms the lives of lonely young Mary Lennox and her cousin Colin.',
  }),
  makeFallbackBook({
    id: 'ia:odyssey_butler_librivox',
    title: 'The Odyssey',
    author: 'Homer',
    language: 'English',
    totalTimeFormatted: '11h 18m',
    totalTimeSec: 40705,
    numSections: 24,
    categoryKey: 'history',
    genres: ['History', 'Mythology', 'Classics'],
    description: 'Odysseus battles monsters, sirens, and storms over ten years to return home to Ithaca.',
  }),
  makeFallbackBook({
    id: 'ia:grimms_english_librivox',
    title: "Grimms' Fairy Tales",
    author: 'Jacob & Wilhelm Grimm',
    language: 'English',
    totalTimeFormatted: '10h 32m',
    totalTimeSec: 37952,
    numSections: 62,
    categoryKey: 'kids',
    genres: ['Kids', 'Folklore'],
    description: 'Classic European folk stories collected by the Brothers Grimm.',
  }),
  makeFallbackBook({
    id: 'ia:tale_two_cities_librivox',
    title: 'A Tale of Two Cities',
    author: 'Charles Dickens',
    language: 'English',
    totalTimeFormatted: '14h 59m',
    totalTimeSec: 53975,
    numSections: 45,
    categoryKey: 'history',
    genres: ['History', 'Classics'],
    description: 'London and Paris collide during the French Revolution in Dickens’ gripping historical novel.',
  }),
  makeFallbackBook({
    id: 'ia:meditations_0806_librivox',
    title: 'Meditations',
    author: 'Marcus Aurelius',
    language: 'English',
    totalTimeFormatted: '5h 18m',
    totalTimeSec: 19080,
    numSections: 12,
    categoryKey: 'philosophy',
    genres: ['Philosophy', 'Self-Improvement', 'Stoicism'],
    description: 'Private philosophical journals of Roman Emperor Marcus Aurelius on resilience and duty.',
  }),
  makeFallbackBook({
    id: 'ia:wealth_of_nations_1212_librivox',
    title: 'The Wealth of Nations (Book 1)',
    author: 'Adam Smith',
    language: 'English',
    totalTimeFormatted: '8h 40m',
    totalTimeSec: 31200,
    numSections: 11,
    categoryKey: 'business',
    genres: ['Business', 'Economics', 'History'],
    description: 'Foundational work on division of labor, markets, trade, and national prosperity.',
  }),
  makeFallbackBook({
    id: 'ia:as_a_man_thinketh_librivox',
    title: 'As a Man Thinketh',
    author: 'James Allen',
    language: 'English',
    totalTimeFormatted: '1h 04m',
    totalTimeSec: 3840,
    numSections: 7,
    categoryKey: 'self-improvement',
    genres: ['Self-Improvement', 'Philosophy'],
    description: 'A classic pocket essay showing how daily thoughts shape character, purpose, and calm.',
  }),
  makeFallbackBook({
    id: 'ia:self_reliance_librivox',
    title: 'Self-Reliance',
    author: 'Ralph Waldo Emerson',
    language: 'English',
    totalTimeFormatted: '1h 18m',
    totalTimeSec: 4680,
    numSections: 4,
    categoryKey: 'self-improvement',
    genres: ['Self-Improvement', 'Philosophy'],
    description: 'Emerson’s celebrated essay urging independent thought, integrity, and courage.',
  }),
  makeFallbackBook({
    id: 'ia:souls_of_black_folk_librivox',
    title: 'The Souls of Black Folk',
    author: 'W. E. B. Du Bois',
    language: 'English',
    totalTimeFormatted: '7h 30m',
    totalTimeSec: 27000,
    numSections: 14,
    categoryKey: 'african-stories',
    genres: ['African Stories', 'History', 'Classics'],
    description: 'Seminal collection of essays on heritage, music, education, and human dignity.',
  }),
  makeFallbackBook({
    id: 'ia:aesops_fables_volume_1_librivox',
    title: "Aesop's Fables",
    author: 'Aesop',
    language: 'English',
    totalTimeFormatted: '2h 15m',
    totalTimeSec: 8100,
    numSections: 30,
    categoryKey: 'kids',
    genres: ['Kids', 'Wisdom', 'Folklore'],
    description: 'Timeless animal fables rich in practical everyday wisdom for all ages.',
  }),
  makeFallbackBook({
    id: 'ia:king_solomons_mines_librivox',
    title: "King Solomon's Mines",
    author: 'H. Rider Haggard',
    language: 'English',
    totalTimeFormatted: '9h 42m',
    totalTimeSec: 34920,
    numSections: 20,
    categoryKey: 'african-stories',
    genres: ['African Stories', 'Adventure'],
    description: 'Classic adventure across dramatic Southern African landscapes.',
  }),
  makeFallbackBook({
    id: 'ia:confessions_augustine_librivox',
    title: 'The Confessions of Saint Augustine',
    author: 'Saint Augustine of Hippo',
    language: 'English',
    totalTimeFormatted: '11h 55m',
    totalTimeSec: 42900,
    numSections: 13,
    categoryKey: 'religion',
    genres: ['Religion', 'African Stories', 'Philosophy'],
    description: 'North African thinker Augustine reflects on faith, truth, and spiritual awakening.',
  }),

  // French (Gambia-smart bilingual + classic LibriVox recordings)
  makeFallbackBook({
    id: 'ia:fables_lafontaine_01_librivox',
    title: 'Fables de La Fontaine, Livre 01',
    author: 'Jean de La Fontaine',
    language: 'French',
    totalTimeFormatted: '43m',
    totalTimeSec: 2625,
    numSections: 22,
    categoryKey: 'kids',
    genres: ['French', 'Kids', 'Poetry'],
    description: 'Les plus célèbres fables françaises — idéales pour apprendre le français avec Learn Mode.',
  }),
  makeFallbackBook({
    id: 'ia:tour_du_monde_en_80_jours_librivox',
    title: 'Le tour du monde en quatre-vingts jours',
    author: 'Jules Verne',
    language: 'French',
    totalTimeFormatted: '8h 05m',
    totalTimeSec: 29121,
    numSections: 37,
    categoryKey: 'classics',
    genres: ['French', 'Adventure', 'Classics'],
    description: 'Phileas Fogg et Passepartout parient de faire le tour de la Terre en quatre-vingts jours.',
  }),
  makeFallbackBook({
    id: 'ia:contes_temps_passe_librivox',
    title: 'Contes du temps passé (Perrault)',
    author: 'Charles Perrault',
    language: 'French',
    totalTimeFormatted: '2h 32m',
    totalTimeSec: 9164,
    numSections: 11,
    categoryKey: 'kids',
    genres: ['French', 'Kids', 'Fairy Tales'],
    description: 'Le Petit Chaperon rouge, Cendrillon et Le Chat botté lus en français clair.',
  }),
  makeFallbackBook({
    id: 'ia:comte_monte_cristo_jg_librivox',
    title: 'Le Comte de Monte-Cristo',
    author: 'Alexandre Dumas',
    language: 'French',
    totalTimeFormatted: '51h 26m',
    totalTimeSec: 185195,
    numSections: 117,
    categoryKey: 'mystery',
    genres: ['French', 'Mystery', 'Classics'],
    description: 'Le chef-d’œuvre d’Alexandre Dumas en version audio intégrale française.',
  }),
  makeFallbackBook({
    id: 'ia:trois_mousquetaires_0810_librivox',
    title: 'Les Trois Mousquetaires',
    author: 'Alexandre Dumas',
    language: 'French',
    totalTimeFormatted: '26h 57m',
    totalTimeSec: 97055,
    numSections: 67,
    categoryKey: 'history',
    genres: ['French', 'History', 'Adventure'],
    description: 'D’Artagnan, Athos, Porthos et Aramis dans la France du XVIIe siècle.',
  }),
  makeFallbackBook({
    id: 'ia:les_miserables_tome_1_di_0910_librivox',
    title: 'Les Misérables, Tome 1',
    author: 'Victor Hugo',
    language: 'French',
    totalTimeFormatted: '14h 09m',
    totalTimeSec: 50947,
    numSections: 48,
    categoryKey: 'classics',
    genres: ['French', 'Classics'],
    description: 'Jean Valjean et Fantine dans la grande fresque sociale de Victor Hugo.',
  }),

  // Spanish
  makeFallbackBook({
    id: 'ia:fabulas_esopo_01_librivox',
    title: 'Las Fábulas de Esopo, Vol. 01',
    author: 'Esopo',
    language: 'Spanish',
    totalTimeFormatted: '41m',
    totalTimeSec: 2497,
    numSections: 20,
    categoryKey: 'kids',
    genres: ['Spanish', 'Kids'],
    description: 'Fábulas clásicas con moraleja en español claro.',
  }),
  makeFallbackBook({
    id: 'ia:don_quijote_vol1_0706_librivox',
    title: 'Don Quijote de la Mancha, Vol. 1',
    author: 'Miguel de Cervantes Saavedra',
    language: 'Spanish',
    totalTimeFormatted: '21h 10m',
    totalTimeSec: 76220,
    numSections: 52,
    categoryKey: 'classics',
    genres: ['Spanish', 'Classics'],
    description: 'La obra cumbre de la literatura española narrada íntegramente por LibriVox.',
  }),
  makeFallbackBook({
    id: 'ia:novelas_cortas_krs_librivox',
    title: 'Novelas Cortas',
    author: 'Pedro Antonio de Alarcón',
    language: 'Spanish',
    totalTimeFormatted: '3h 36m',
    totalTimeSec: 12973,
    numSections: 9,
    categoryKey: 'mystery',
    genres: ['Spanish', 'Short Stories'],
    description: 'Relatos breves clásicos de suspenso y tradición española.',
  }),

  // German
  makeFallbackBook({
    id: 'ia:grimm_maerchen_1_librivox',
    title: 'Kinder- und Hausmärchen',
    author: 'Brüder Grimm',
    language: 'German',
    totalTimeFormatted: '4h 55m',
    totalTimeSec: 17703,
    numSections: 25,
    categoryKey: 'kids',
    genres: ['German', 'Kids', 'Fairy Tales'],
    description: 'Berühmte deutsche Märchen der Brüder Grimm.',
  }),
  makeFallbackBook({
    id: 'ia:alices_abenteuer_0911',
    title: "Alice's Abenteuer im Wunderland",
    author: 'Lewis Carroll',
    language: 'German',
    totalTimeFormatted: '2h 50m',
    totalTimeSec: 10258,
    numSections: 12,
    categoryKey: 'classics',
    genres: ['German', 'Classics', 'Kids'],
    description: 'Deutsche Hörbuchfassung des Klassikers von Lewis Carroll.',
  }),
  makeFallbackBook({
    id: 'ia:winnetou1_librivox',
    title: 'Winnetou I',
    author: 'Karl May',
    language: 'German',
    totalTimeFormatted: '16h 43m',
    totalTimeSec: 60204,
    numSections: 18,
    categoryKey: 'history',
    genres: ['German', 'Adventure'],
    description: 'Klassischer Abenteuerroman von Karl May auf Deutsch.',
  }),

  // Italian
  makeFallbackBook({
    id: 'ia:avventure_pinocchio_librivox',
    title: 'Le Avventure di Pinocchio',
    author: 'Carlo Collodi',
    language: 'Italian',
    totalTimeFormatted: '4h 46m',
    totalTimeSec: 17202,
    numSections: 36,
    categoryKey: 'kids',
    genres: ['Italian', 'Kids', 'Classics'],
    description: 'La storia originale del burattino più famoso d’Italia letta ad alta voce.',
  }),
  makeFallbackBook({
    id: 'ia:divina_commedia_librivox',
    title: 'La Divina Commedia',
    author: 'Dante Alighieri',
    language: 'Italian',
    totalTimeFormatted: '10h 56m',
    totalTimeSec: 39411,
    numSections: 100,
    categoryKey: 'philosophy',
    genres: ['Italian', 'Poetry', 'Classics'],
    description: 'Inferno, Purgatorio e Paradiso letti in italiano.',
  }),
  makeFallbackBook({
    id: 'ia:mattia_pascal_1012_librivox',
    title: 'Il Fu Mattia Pascal',
    author: 'Luigi Pirandello',
    language: 'Italian',
    totalTimeFormatted: '8h 52m',
    totalTimeSec: 31938,
    numSections: 18,
    categoryKey: 'classics',
    genres: ['Italian', 'Classics'],
    description: 'Il celebre romanzo di Luigi Pirandello sull’identità e il destino.',
  }),
];

function encodePlus(value: string): string {
  return encodeURIComponent(value.trim()).replace(/%20/g, '+');
}

function makeBestsellerLinks(title: string, author: string) {
  const query = `${title} ${author}`.trim();
  const enc = encodeURIComponent(query);
  const encPlus = encodePlus(query);
  return {
    libbyUrl: `https://libbyapp.com/search/overdrive/search/query-${enc}/page-1`,
    overdriveUrl: `https://www.overdrive.com/search?q=${encPlus}&f-formatClassification=Audiobook`,
    hooplaUrl: `https://www.hoopladigital.com/search?q=${encPlus}&type=audiobook`,
    audibleUrl: `https://www.audible.com/search?keywords=${encPlus}`,
    spotifyUrl: `https://open.spotify.com/search/${enc}/audiobooks`,
    koboUrl: `https://www.kobo.com/search?query=${encPlus}&fcmedia=AudioBook`,
  };
}

function makeIdea(
  index: number,
  title: string,
  body: string,
  keyTakeaway: string,
  readMinutes = 2
): BestsellerSummaryIdea {
  return { index, title, readMinutes, body, keyTakeaway };
}

function buildCuratedBestseller(seed: {
  id: string;
  slug: string;
  title: string;
  author: string;
  category: string;
  year: number;
  isbn13: string;
  pageCount: number;
  rating: number;
  description: string;
  isPublicDomainEdition?: boolean;
  editionLabel?: string;
  publicDomainBookId?: string;
  summaryMinutes: number;
  summaryIdeas: BestsellerSummaryIdea[];
}): BestsellerBook {
  const links = makeBestsellerLinks(seed.title, seed.author);
  return {
    id: seed.id,
    slug: seed.slug,
    title: seed.title,
    author: seed.author,
    category: seed.category,
    year: seed.year,
    description: seed.description,
    coverUrl: `https://covers.openlibrary.org/b/isbn/${seed.isbn13}-L.jpg`,
    pageCount: seed.pageCount,
    rating: seed.rating,
    isPublicDomainEdition: seed.isPublicDomainEdition,
    editionLabel: seed.editionLabel,
    publicDomainBookId: seed.publicDomainBookId,
    previewWebUrl: `https://books.google.com/books?q=${encodePlus(`${seed.title} ${seed.author}`)}`,
    previewSourceLabel: 'Official Publisher Preview',
    ...links,
    summaryMinutes: seed.summaryMinutes,
    summaryIdeas: seed.summaryIdeas,
    metadataSource: 'curated',
  };
}

export const CURATED_BESTSELLERS_FALLBACK: BestsellerBook[] = [
  buildCuratedBestseller({
    id: 'bs-48-laws-of-power',
    slug: '48-laws-of-power',
    title: 'The 48 Laws of Power',
    author: 'Robert Greene',
    category: 'Strategy',
    year: 1998,
    isbn13: '9780140280197',
    pageCount: 452,
    rating: 4.7,
    description:
      'A historical study of influence, reputation, and social strategy drawn from three millennia of statecraft and leadership.',
    summaryMinutes: 10,
    summaryIdeas: [
      makeIdea(
        1,
        'Protect Your Reputation and Let Actions Speak',
        'Long-term influence depends on consistent reputation and measurable results rather than loud persuasion.',
        'Win arguments through visible results rather than loud debates.'
      ),
      makeIdea(
        2,
        'Manage Hierarchy Without Triggering Ego',
        'Elevating mentors while quietly solving tough problems builds trust and durable sponsorship.',
        'Make leaders look informed while building real competence.'
      ),
      makeIdea(
        3,
        'Practice Strategic Restraint in Speech',
        'Speaking less invites others to reveal priorities while keeping your words decisive.',
        'Listen longer than you speak so your words carry weight.'
      ),
    ],
  }),
  buildCuratedBestseller({
    id: 'bs-atomic-habits',
    slug: 'atomic-habits',
    title: 'Atomic Habits',
    author: 'James Clear',
    category: 'Self-Improvement',
    year: 2018,
    isbn13: '9780735211292',
    pageCount: 320,
    rating: 4.8,
    description:
      'A practical system for building small daily routines that compound into remarkable personal and professional transformation.',
    summaryMinutes: 10,
    summaryIdeas: [
      makeIdea(
        1,
        'Systems Beat Goals Every Time',
        'One percent daily improvements through repeatable systems compound into lasting breakthroughs.',
        'Design daily systems instead of relying on temporary willpower.'
      ),
      makeIdea(
        2,
        'Tie Habits to Identity',
        'Every small daily rep acts as a vote of evidence for the type of person you are becoming.',
        'Align habits with your chosen identity rather than distant outcomes.'
      ),
      makeIdea(
        3,
        'Shrink New Routines to Two Minutes',
        'Starting with a two-minute version eliminates procrastination and locks in consistency.',
        'Master showing up daily before optimizing duration.'
      ),
    ],
  }),
  buildCuratedBestseller({
    id: 'bs-think-and-grow-rich-1937',
    slug: 'think-and-grow-rich-1937',
    title: 'Think and Grow Rich',
    author: 'Napoleon Hill',
    category: 'Business',
    year: 1937,
    isbn13: '9781585424337',
    pageCount: 238,
    rating: 4.7,
    isPublicDomainEdition: true,
    editionLabel: 'Original 1937 Public Domain Edition',
    publicDomainBookId: 'ia:audiobook-thinkandgrowrich',
    description:
      'Original 1937 Public Domain Edition. Napoleon Hill’s classic framework on definite purpose, organized planning, and mastermind collaboration.',
    summaryMinutes: 10,
    summaryIdeas: [
      makeIdea(
        1,
        'Start With a Definite Chief Aim',
        'Convert vague wishes into one concrete written objective reviewed morning and night.',
        'Write down a clear goal and what value you will give in return.'
      ),
      makeIdea(
        2,
        'Build a Mastermind Alliance',
        'Collaborating with trusted peers who bring complementary strengths accelerates execution.',
        'Surround yourself with capable builders who elevate your thinking.'
      ),
      makeIdea(
        3,
        'Persistence Turns Setbacks Into Feedback',
        'When an initial plan fails, replace the plan immediately without abandoning your purpose.',
        'Adapt your strategy rapidly while staying anchored to your mission.'
      ),
    ],
  }),
  buildCuratedBestseller({
    id: 'bs-rich-dad-poor-dad',
    slug: 'rich-dad-poor-dad',
    title: 'Rich Dad Poor Dad',
    author: 'Robert T. Kiyosaki',
    category: 'Finance',
    year: 1997,
    isbn13: '9781612680194',
    pageCount: 336,
    rating: 4.7,
    description:
      'A personal finance classic contrasting traditional paycheck thinking with financial literacy and cash-flow assets.',
    summaryMinutes: 10,
    summaryIdeas: [
      makeIdea(
        1,
        'Know Assets From Liabilities',
        'Assets put cash into your pocket consistently; liabilities pull cash out.',
        'Direct surplus income toward cash-generating assets first.'
      ),
      makeIdea(
        2,
        'Pay Yourself First',
        'Automate saving and investing before discretionary bills consume your paycheck.',
        'Lock in investments the moment income arrives.'
      ),
    ],
  }),
  buildCuratedBestseller({
    id: 'bs-the-alchemist',
    slug: 'the-alchemist',
    title: 'The Alchemist',
    author: 'Paulo Coelho',
    category: 'Fiction',
    year: 1988,
    isbn13: '9780062315007',
    pageCount: 208,
    rating: 4.7,
    description:
      'An allegorical fable following an Andalusian shepherd’s journey across North Africa in pursuit of his Personal Legend.',
    summaryMinutes: 9,
    summaryIdeas: [
      makeIdea(
        1,
        'Honor Your Personal Legend Early',
        'Following genuine curiosity transforms ordinary routines into a purposeful journey.',
        'Action dissolves fear faster than waiting for certainty.'
      ),
      makeIdea(
        2,
        'The Journey Transforms You',
        'The wisdom and resilience built along the road outweigh any external prize.',
        'Who you become during the pursuit is the lasting reward.'
      ),
    ],
  }),
  buildCuratedBestseller({
    id: 'bs-sapiens',
    slug: 'sapiens',
    title: 'Sapiens: A Brief History of Humankind',
    author: 'Yuval Noah Harari',
    category: 'History',
    year: 2011,
    isbn13: '9780062316097',
    pageCount: 464,
    rating: 4.7,
    description:
      'A sweeping narrative tracing how Homo sapiens built civilizations around shared stories, trade, and science.',
    summaryMinutes: 10,
    summaryIdeas: [
      makeIdea(
        1,
        'Shared Stories Enabled Scale',
        'Laws, currencies, and communities let millions of strangers cooperate efficiently.',
        'Civilization runs on shared trust in collective institutions.'
      ),
    ],
  }),
  buildCuratedBestseller({
    id: 'bs-deep-work',
    slug: 'deep-work',
    title: 'Deep Work',
    author: 'Cal Newport',
    category: 'Productivity',
    year: 2016,
    isbn13: '9781455586691',
    pageCount: 304,
    rating: 4.6,
    description:
      'Rules and rituals for distraction-free concentration to master hard skills and produce rare work.',
    summaryMinutes: 10,
    summaryIdeas: [
      makeIdea(
        1,
        'Eliminate Attention Residue',
        'Protecting uninterrupted focus blocks away from notifications unlocks deep problem-solving.',
        'Schedule dedicated focus hours with zero inbox interruptions.'
      ),
    ],
  }),
  buildCuratedBestseller({
    id: 'bs-the-5-am-club',
    slug: 'the-5-am-club',
    title: 'The 5 AM Club',
    author: 'Robin Sharma',
    category: 'Self-Improvement',
    year: 2018,
    isbn13: '9781443456623',
    pageCount: 336,
    rating: 4.5,
    description:
      'A morning routine framework built around rising early to protect health, reflection, and daily learning.',
    summaryMinutes: 9,
    summaryIdeas: [
      makeIdea(
        1,
        'Use the 20/20/20 Victory Hour',
        'Split the first morning hour across movement, quiet reflection, and focused study.',
        'Protect your first waking hour before checking messages.'
      ),
    ],
  }),
  buildCuratedBestseller({
    id: 'bs-psychology-of-money',
    slug: 'psychology-of-money',
    title: 'The Psychology of Money',
    author: 'Morgan Housel',
    category: 'Finance',
    year: 2020,
    isbn13: '9780857197689',
    pageCount: 256,
    rating: 4.8,
    description:
      'How behavior, patience, and emotional temperament shape financial freedom far more than spreadsheets.',
    summaryMinutes: 10,
    summaryIdeas: [
      makeIdea(
        1,
        'Real Wealth Is Time Autonomy',
        'Behavior, cash buffers, and staying invested long enough for compounding to work create freedom.',
        'Measure wealth by control over your calendar and peace of mind.'
      ),
    ],
  }),
  buildCuratedBestseller({
    id: 'bs-things-fall-apart',
    slug: 'things-fall-apart',
    title: 'Things Fall Apart',
    author: 'Chinua Achebe',
    category: 'African Literature',
    year: 1958,
    isbn13: '9780385474542',
    pageCount: 209,
    rating: 4.7,
    description:
      'Chinua Achebe’s landmark Nigerian novel illuminating Igbo village life, proverbs, leadership, and change.',
    summaryMinutes: 10,
    summaryIdeas: [
      makeIdea(
        1,
        'Authentic Stories Told From Within',
        'Achebe restores dignity, proverb, and complexity to West African community life.',
        'Communities stay strongest when strength is balanced with empathy.'
      ),
    ],
  }),
  buildCuratedBestseller({
    id: 'bs-born-a-crime',
    slug: 'born-a-crime',
    title: 'Born a Crime',
    author: 'Trevor Noah',
    category: 'Memoir',
    year: 2016,
    isbn13: '9780399588198',
    pageCount: 304,
    rating: 4.8,
    description:
      'Trevor Noah’s candid, humorous memoir growing up in South Africa alongside his fearless mother.',
    summaryMinutes: 9,
    summaryIdeas: [
      makeIdea(
        1,
        'Language Bridges Divided Worlds',
        'Speaking someone’s mother tongue creates instant kinship and understanding across barriers.',
        'Curiosity and humor preserve hope even through hard chapters.'
      ),
    ],
  }),
  buildCuratedBestseller({
    id: 'bs-cant-hurt-me',
    slug: 'cant-hurt-me',
    title: "Can't Hurt Me",
    author: 'David Goggins',
    category: 'Mindset',
    year: 2018,
    isbn13: '9781544512280',
    pageCount: 364,
    rating: 4.8,
    description:
      'Radical self-accountability, endurance training, and breaking through self-imposed mental ceilings.',
    summaryMinutes: 10,
    summaryIdeas: [
      makeIdea(
        1,
        'Callus the Mind Through Daily Challenge',
        'Choosing deliberate discomfort strengthens composure when life turns unpredictable.',
        'Confront honesty first and stack small daily wins.'
      ),
    ],
  }),
  buildCuratedBestseller({
    id: 'bs-thinking-fast-and-slow',
    slug: 'thinking-fast-and-slow',
    title: 'Thinking, Fast and Slow',
    author: 'Daniel Kahneman',
    category: 'Psychology',
    year: 2011,
    isbn13: '9780374533557',
    pageCount: 499,
    rating: 4.6,
    description:
      'Nobel laureate Daniel Kahneman’s guide to intuition, deliberation, and everyday cognitive biases.',
    summaryMinutes: 10,
    summaryIdeas: [
      makeIdea(
        1,
        'Slow Down High-Stakes Choices',
        'Run a quick pre-mortem and check base rates before trusting snap first impressions.',
        'Engage deliberate thinking whenever a decision carries lasting impact.'
      ),
    ],
  }),
  buildCuratedBestseller({
    id: 'bs-subtle-art',
    slug: 'subtle-art-of-not-giving-a-fck',
    title: 'The Subtle Art of Not Giving a F*ck',
    author: 'Mark Manson',
    category: 'Self-Improvement',
    year: 2016,
    isbn13: '9780062457714',
    pageCount: 224,
    rating: 4.5,
    description:
      'Choosing better values, accepting healthy struggle, and reserving your energy for what genuinely matters.',
    summaryMinutes: 9,
    summaryIdeas: [
      makeIdea(
        1,
        'Care Deeply About Fewer, Better Things',
        'Action creates motivation; claim responsibility for your next move.',
        'Reserve attention for craft, integrity, and people who matter.'
      ),
    ],
  }),
  buildCuratedBestseller({
    id: 'bs-start-with-why',
    slug: 'start-with-why',
    title: 'Start with Why',
    author: 'Simon Sinek',
    category: 'Leadership',
    year: 2009,
    isbn13: '9781591846444',
    pageCount: 256,
    rating: 4.6,
    description:
      'How inspiring leaders and teams communicate purpose first to build lasting loyalty.',
    summaryMinutes: 9,
    summaryIdeas: [
      makeIdea(
        1,
        'Lead From Purpose Outward',
        'Clarity of purpose (Why) paired with consistent execution earns lasting trust.',
        'Lead with the belief behind your work, not just features.'
      ),
    ],
  }),
  buildCuratedBestseller({
    id: 'bs-zero-to-one',
    slug: 'zero-to-one',
    title: 'Zero to One',
    author: 'Peter Thiel & Blake Masters',
    category: 'Business',
    year: 2014,
    isbn13: '9780804139298',
    pageCount: 224,
    rating: 4.6,
    description:
      'Notes on original invention, startups, and building genuinely differentiated companies.',
    summaryMinutes: 10,
    summaryIdeas: [
      makeIdea(
        1,
        'Create New Value Before Scaling',
        'Dominate a focused niche with a 10x better solution before expanding.',
        'Build something uniquely valuable instead of copying crowded markets.'
      ),
    ],
  }),
  buildCuratedBestseller({
    id: 'bs-mans-search-for-meaning',
    slug: 'mans-search-for-meaning',
    title: "Man's Search for Meaning",
    author: 'Viktor E. Frankl',
    category: 'Philosophy',
    year: 1946,
    isbn13: '9780807014271',
    pageCount: 184,
    rating: 4.8,
    description:
      'Viktor Frankl’s enduring reflections on resilience, human freedom, and purpose.',
    summaryMinutes: 9,
    summaryIdeas: [
      makeIdea(
        1,
        'Protect the Space Between Stimulus and Response',
        'Meaning emerges daily through craft, love, and dignified courage under hardship.',
        'Having a clear purpose strengthens resilience in every season.'
      ),
    ],
  }),
  buildCuratedBestseller({
    id: 'bs-power-of-now',
    slug: 'the-power-of-now',
    title: 'The Power of Now',
    author: 'Eckhart Tolle',
    category: 'Mindfulness',
    year: 1997,
    isbn13: '9781577314806',
    pageCount: 236,
    rating: 4.7,
    description:
      'Quieting anxious overthinking and cultivating calm presence in the immediate moment.',
    summaryMinutes: 9,
    summaryIdeas: [
      makeIdea(
        1,
        'Observe Thoughts Without Becoming Them',
        'Step back into calm awareness through breath and present attention.',
        'Use time for planning, then return full focus to right now.'
      ),
    ],
  }),
  buildCuratedBestseller({
    id: 'bs-how-to-win-friends',
    slug: 'how-to-win-friends-and-influence-people',
    title: 'How to Win Friends and Influence People',
    author: 'Dale Carnegie',
    category: 'Communication',
    year: 1936,
    isbn13: '9780671027032',
    pageCount: 288,
    rating: 4.7,
    description:
      'Enduring principles of empathy, active listening, appreciation, and constructive communication.',
    summaryMinutes: 10,
    summaryIdeas: [
      makeIdea(
        1,
        'Show Sincere Interest and Specific Appreciation',
        'Seeking first to understand builds deeper rapport than criticism ever will.',
        'Listen closely and acknowledge people genuinely every day.'
      ),
    ],
  }),
  buildCuratedBestseller({
    id: 'bs-shoe-dog',
    slug: 'shoe-dog',
    title: 'Shoe Dog',
    author: 'Phil Knight',
    category: 'Biography',
    year: 2016,
    isbn13: '9781501135927',
    pageCount: 400,
    rating: 4.8,
    description:
      'Nike co-founder Phil Knight’s candid memoir of starting from a car trunk and persisting through setbacks.',
    summaryMinutes: 10,
    summaryIdeas: [
      makeIdea(
        1,
        'Start Before Feeling Ready and Persist',
        'Conviction, cash-flow discipline, and obsessed builders carry ventures through chaotic early years.',
        'Keep moving forward through messy chapters.'
      ),
    ],
  }),
];
