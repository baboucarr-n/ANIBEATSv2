import type { BestsellerBook, BestsellerSummaryIdea } from '../src/types/audiobooks.ts';
import {
  REDIS_CACHE_TTL_SECONDS,
  redisGetJson,
  redisSetJson,
  withSingleFlight,
} from './redisCache.ts';

const GOOGLE_BOOKS_API = 'https://www.googleapis.com/books/v1/volumes';
const OPEN_LIBRARY_SEARCH_API = 'https://openlibrary.org/search.json';
const ITUNES_AUDIOBOOK_API = 'https://itunes.apple.com/search';
const ARCHIVE_ADV_SEARCH = 'https://archive.org/advancedsearch.php';

const CACHE_KEY_TRENDING_BESTSELLERS = 'anibeats:ab:bestsellers:trending:v1';
const CACHE_PREFIX_BESTSELLER_SEARCH = 'anibeats:ab:bestsellers:search:v1:';
const CACHE_PREFIX_BESTSELLER_BY_ID = 'anibeats:ab:bestsellers:id:v1:';
const CACHE_KEY_THINK_1937_ID = 'anibeats:ab:bestsellers:think1937:v1';

interface CuratedBestsellerSeed {
  id: string;
  slug: string;
  title: string;
  author: string;
  category: string;
  year: number;
  isbn13?: string;
  defaultPages: number;
  defaultRating: number;
  description: string;
  isPublicDomainEdition?: boolean;
  editionLabel?: string;
  summaryMinutes: number;
  summaryIdeas: BestsellerSummaryIdea[];
}

function encodePlus(value: string): string {
  return encodeURIComponent(value.trim()).replace(/%20/g, '+');
}

export function buildLegalBestsellerLinks(title: string, author: string) {
  const query = `${title} ${author}`.trim();
  const enc = encodeURIComponent(query);
  const encPlus = encodePlus(query);
  const audibleTag = process.env.AUDIBLE_AFFILIATE_TAG?.trim();
  const audibleUrl = audibleTag
    ? `https://www.audible.com/search?keywords=${encPlus}&tag=${encodeURIComponent(audibleTag)}`
    : `https://www.audible.com/search?keywords=${encPlus}`;

  return {
    libbyUrl: `https://libbyapp.com/search/overdrive/search/query-${enc}/page-1`,
    overdriveUrl: `https://www.overdrive.com/search?q=${encPlus}&f-formatClassification=Audiobook`,
    hooplaUrl: `https://www.hoopladigital.com/search?q=${encPlus}&type=audiobook`,
    audibleUrl,
    spotifyUrl: `https://open.spotify.com/search/${enc}/audiobooks`,
    koboUrl: `https://www.kobo.com/search?query=${encPlus}&fcmedia=AudioBook`,
  };
}

function sanitizeSafeExternalUrl(raw?: string): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const trimmed = raw.trim().replace(/^http:\/\//i, 'https://');
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
}

function isOfficialAudioSampleUrl(raw?: string): string | undefined {
  const safe = sanitizeSafeExternalUrl(raw);
  if (!safe) return undefined;
  try {
    const parsed = new URL(safe);
    const host = parsed.hostname.toLowerCase();
    // Strictly allow official publisher sample hosts only (Apple Books / iTunes audiobook previews)
    if (
      host.endsWith('.itunes.apple.com') ||
      host.endsWith('.mzstatic.com') ||
      host.endsWith('.phobos.apple.com')
    ) {
      return safe;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

function cleanText(raw: unknown, maxLen = 420): string {
  const str = String(raw ?? '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (str.length <= maxLen) return str;
  return `${str.slice(0, maxLen - 1).trim()}…`;
}

/**
 * 20 Trending Modern Bestsellers — Discovery + Legal Access + Original ANIBEATS 10-Min Summaries.
 * Every summary idea below is original prose written in ANIBEATS' own words from public knowledge.
 * No copyrighted book text is copied and no copyrighted full MP3 is ever hosted.
 * Exception: Think and Grow Rich strictly links to the Original 1937 Public Domain Edition ONLY.
 */
const CURATED_BESTSELLER_SEEDS: CuratedBestsellerSeed[] = [
  {
    id: 'bs-48-laws-of-power',
    slug: '48-laws-of-power',
    title: 'The 48 Laws of Power',
    author: 'Robert Greene',
    category: 'Strategy',
    year: 1998,
    isbn13: '9780140280197',
    defaultPages: 452,
    defaultRating: 4.7,
    description:
      'A historical study of influence, reputation, and social strategy drawn from three millennia of statecraft and leadership.',
    summaryMinutes: 10,
    summaryIdeas: [
      {
        index: 1,
        title: 'Protect Your Reputation and Let Actions Speak',
        readMinutes: 2,
        body:
          'Long-term influence depends more on consistent reputation than on winning isolated arguments. Rather than debating skeptics verbally, demonstrating competence through measurable outcomes builds durable credibility while minimizing resentment.',
        keyTakeaway: 'Win arguments through visible results rather than loud persuasion.',
      },
      {
        index: 2,
        title: 'Manage Hierarchy Without Triggering Ego',
        readMinutes: 2,
        body:
          'Decision-makers value competence, yet rarely welcome being publicly embarrassed. Elevating the work of leaders while quietly solving difficult problems earns trust, sponsorship, and room to grow without creating unnecessary rivals.',
        keyTakeaway: 'Make mentors and leaders look well-informed while steadily building your own leverage.',
      },
      {
        index: 3,
        title: 'Practice Strategic Restraint in Speech',
        readMinutes: 2,
        body:
          'Speaking less forces others to reveal their priorities, anxieties, and true objectives. Measured, concise communication signals composure under pressure and lowers the risk of making promises you cannot keep.',
        keyTakeaway: 'Listen longer than you speak so your words carry disproportionate weight.',
      },
      {
        index: 4,
        title: 'Appeal to Mutual Self-Interest, Not Gratitude',
        readMinutes: 2,
        body:
          'Past favors fade quickly in competitive environments. Proposals succeed far more reliably when framed around the concrete gains, time savings, or safety the other party receives moving forward.',
        keyTakeaway: 'Always answer what the other person stands to gain before asking for support.',
      },
      {
        index: 5,
        title: 'Maintain Independence and Adaptability',
        readMinutes: 2,
        body:
          'Over-relying on a single patron, plan, or rigid identity leaves you fragile when circumstances shift. Cultivating transferable skills and staying fluid allows you to pivot smoothly as markets and alliances evolve.',
        keyTakeaway: 'Stay adaptable and keep multiple pathways open so no single setback traps you.',
      },
    ],
  },
  {
    id: 'bs-atomic-habits',
    slug: 'atomic-habits',
    title: 'Atomic Habits',
    author: 'James Clear',
    category: 'Self-Improvement',
    year: 2018,
    isbn13: '9780735211292',
    defaultPages: 320,
    defaultRating: 4.8,
    description:
      'A practical system for building small daily routines that compound into remarkable personal and professional transformation.',
    summaryMinutes: 10,
    summaryIdeas: [
      {
        index: 1,
        title: 'Systems Beat Goals Every Time',
        readMinutes: 2,
        body:
          'Goals define a single finish line, whereas systems are the daily processes that move you forward whether you feel motivated or not. Focusing on one percent daily improvements creates compounding gains that eventually cross a visible breakthrough threshold.',
        keyTakeaway: 'Design repeatable daily systems instead of relying on bursts of willpower.',
      },
      {
        index: 2,
        title: 'Tie Habits to Identity Rather Than Outcomes',
        readMinutes: 2,
        body:
          'Behavior sticks when it aligns with how you see yourself. Shifting from wanting to run a marathon to becoming a runner turns every small workout into a vote of evidence for your chosen identity.',
        keyTakeaway: 'Decide the type of person you want to become and prove it with small daily wins.',
      },
      {
        index: 3,
        title: 'Shape Your Environment to Make Good Cues Obvious',
        readMinutes: 2,
        body:
          'Self-control is largely an environmental game. Placing books, instruments, or running shoes in plain sight—and hiding distractions in another room—eliminates the daily friction that derails good intentions.',
        keyTakeaway: 'Redesign your surroundings so the right habit is the easiest choice in the room.',
      },
      {
        index: 4,
        title: 'Shrink New Routines Down to Two Minutes',
        readMinutes: 2,
        body:
          'Big ambitions often stall before starting. Scaling any new habit down to a two-minute starter version—reading one page, writing one sentence, lacing up shoes—masters the art of showing up consistently.',
        keyTakeaway: 'Standardize showing up for two minutes before trying to optimize duration.',
      },
      {
        index: 5,
        title: 'Track Streaks and Never Miss Twice',
        readMinutes: 2,
        body:
          'Immediate visual feedback makes slow habits feel rewarding today. When life inevitably interrupts your routine, the secret of consistent performers is simply returning immediately on the very next day.',
        keyTakeaway: 'Missing once is an accident; returning the next day protects the habit.',
      },
    ],
  },
  {
    id: 'bs-think-and-grow-rich-1937',
    slug: 'think-and-grow-rich-1937',
    title: 'Think and Grow Rich',
    author: 'Napoleon Hill',
    category: 'Business',
    year: 1937,
    isbn13: '9781585424337',
    defaultPages: 238,
    defaultRating: 4.7,
    isPublicDomainEdition: true,
    editionLabel: 'Original 1937 Public Domain Edition',
    description:
      'Original 1937 Public Domain Edition. Napoleon Hill’s classic framework on definite purpose, persistence, organized planning, and mastermind collaboration.',
    summaryMinutes: 10,
    summaryIdeas: [
      {
        index: 1,
        title: 'Start With a Definite Chief Aim',
        readMinutes: 2,
        body:
          'Vague wishes rarely produce decisive action. Hill emphasizes converting ambition into a concrete written objective with a target timeline, a clear exchange of value you will deliver, and a daily review routine.',
        keyTakeaway: 'Write down one specific goal, what you will give in return, and review it daily.',
      },
      {
        index: 2,
        title: 'Turn Specialized Knowledge Into Organized Plans',
        readMinutes: 2,
        body:
          'General facts alone do not create wealth or mastery; value emerges when specialized knowledge is organized into practical plans that solve real needs for other people.',
        keyTakeaway: 'Pair focused learning with an actionable blueprint tested in the real world.',
      },
      {
        index: 3,
        title: 'Build a Mastermind Alliance',
        readMinutes: 2,
        body:
          'No ambitious endeavor is built in complete isolation. Surrounding yourself with two or more capable peers who share complementary strengths accelerates problem-solving and accountability.',
        keyTakeaway: 'Collaborate regularly with people whose skills and standards elevate your thinking.',
      },
      {
        index: 4,
        title: 'Decisiveness Overcomes Procrastination',
        readMinutes: 2,
        body:
          'Successful builders gather counsel quietly, decide promptly, and adjust slowly only when new evidence warrants change. Chronic hesitation allows outside opinions to derail your momentum.',
        keyTakeaway: 'Reach clear decisions promptly and shield your plan from casual doubt.',
      },
      {
        index: 5,
        title: 'Persistence Turns Temporary Defeat Into Feedback',
        readMinutes: 2,
        body:
          'Early plans almost always fail on the first attempt. Treating setbacks as signals to refine the plan—rather than proof you should quit—separates lasting achievement from abandoned ideas.',
        keyTakeaway: 'When a plan fails, replace the plan immediately without abandoning the purpose.',
      },
    ],
  },
  {
    id: 'bs-rich-dad-poor-dad',
    slug: 'rich-dad-poor-dad',
    title: 'Rich Dad Poor Dad',
    author: 'Robert T. Kiyosaki',
    category: 'Finance',
    year: 1997,
    isbn13: '9781612680194',
    defaultPages: 336,
    defaultRating: 4.7,
    description:
      'A personal finance classic contrasting traditional paycheck thinking with financial literacy, cash-flow assets, and entrepreneurship.',
    summaryMinutes: 10,
    summaryIdeas: [
      {
        index: 1,
        title: 'Know the Real Difference Between Assets and Liabilities',
        readMinutes: 2,
        body:
          'Financial clarity starts with a single cash-flow test: an asset puts money into your pocket over time, while a liability steadily pulls money out. Long-term wealth grows when income is directed into cash-generating assets first.',
        keyTakeaway: 'Direct surplus earnings into income-producing assets before upgrading lifestyle expenses.',
      },
      {
        index: 2,
        title: 'Work to Learn Transferable Business Skills',
        readMinutes: 2,
        body:
          'Choosing jobs solely for short-term pay can lock you into narrow roles. Treating early career chapters as paid apprenticeships in sales, communication, accounting, and leadership multiplies future earning power.',
        keyTakeaway: 'Prioritize roles that teach communication, sales, and financial management.',
      },
      {
        index: 3,
        title: 'Build Financial Literacy Before Taking Bigger Risks',
        readMinutes: 2,
        body:
          'Understanding balance sheets, cash flow, taxes, and market cycles lowers investment risk far more than chasing hot tips. Financial education turns uncertainty into calculated decision-making.',
        keyTakeaway: 'Learn to read basic financial numbers so you can evaluate opportunities independently.',
      },
      {
        index: 4,
        title: 'Pay Yourself First With Automated Discipline',
        readMinutes: 2,
        body:
          'Waiting to save whatever remains at the end of the month usually leaves nothing behind. Setting aside savings and investment contributions first forces smarter budgeting with the remainder.',
        keyTakeaway: 'Automate investing and saving the moment income arrives.',
      },
      {
        index: 5,
        title: 'Overcome Fear and Cynicism With Small Action',
        readMinutes: 2,
        body:
          'Fear of losing money keeps many people permanently on the sidelines. Starting with modest, well-researched commitments builds real-world experience without risking financial ruin.',
        keyTakeaway: 'Start small, learn directly from real transactions, and scale only as skill grows.',
      },
    ],
  },
  {
    id: 'bs-the-alchemist',
    slug: 'the-alchemist',
    title: 'The Alchemist',
    author: 'Paulo Coelho',
    category: 'Fiction',
    year: 1988,
    isbn13: '9780062315007',
    defaultPages: 208,
    defaultRating: 4.7,
    description:
      'An allegorical fable following an Andalusian shepherd’s journey across North Africa in pursuit of his Personal Legend.',
    summaryMinutes: 9,
    summaryIdeas: [
      {
        index: 1,
        title: 'Recognize Your Personal Legend Early',
        readMinutes: 2,
        body:
          'Every individual feels a quiet calling toward a meaningful life path, yet comfort and social expectations often bury it. Choosing to pursue that calling transforms ordinary days into a deliberate adventure.',
        keyTakeaway: 'Honoring your deepest curiosity matters more than following someone else’s script.',
      },
      {
        index: 2,
        title: 'Fear of Suffering Hurts Worse Than the Journey',
        readMinutes: 2,
        body:
          'Most people stay anchored to familiar routines because they fear losing what they already have. Once you take the first uncertain step, courage grows through lived experience rather than waiting for certainty.',
        keyTakeaway: 'Action dissolves fear faster than endless planning ever will.',
      },
      {
        index: 3,
        title: 'Learn to Notice Everyday Signals and Mentors',
        readMinutes: 2,
        body:
          'Paying close attention to your present moment reveals unexpected teachers, opportunities, and patterns. Wisdom often arrives through humble people encountered along the road.',
        keyTakeaway: 'Stay observant and humble enough to learn from every chapter of the journey.',
      },
      {
        index: 4,
        title: 'Persistence Through Setbacks Refines Character',
        readMinutes: 2,
        body:
          'Even after losing his savings and facing harsh desert crossings, the shepherd rebuilds by applying practical work and staying committed to his quest. Setbacks test whether a dream is real.',
        keyTakeaway: 'Obstacles are often preparation that equips you to handle what you are seeking.',
      },
      {
        index: 5,
        title: 'The Journey Transforms You More Than the Prize',
        readMinutes: 1,
        body:
          'What you seek externally ultimately awakens wisdom, resilience, and self-trust within you. Returning home with new eyes reveals treasures that were invisible before you left.',
        keyTakeaway: 'Who you become while chasing a meaningful goal is the lasting reward.',
      },
    ],
  },
  {
    id: 'bs-sapiens',
    slug: 'sapiens',
    title: 'Sapiens: A Brief History of Humankind',
    author: 'Yuval Noah Harari',
    category: 'History',
    year: 2011,
    isbn13: '9780062316097',
    defaultPages: 464,
    defaultRating: 4.7,
    description:
      'A sweeping narrative tracing how Homo sapiens rose from small foraging bands to shape global economies, empires, and science.',
    summaryMinutes: 10,
    summaryIdeas: [
      {
        index: 1,
        title: 'Shared Stories Unlocked Large-Scale Cooperation',
        readMinutes: 2,
        body:
          'Humans outpaced other species not because individuals were stronger, but because flexible language allowed millions of strangers to cooperate around shared ideas—laws, nations, currencies, and companies.',
        keyTakeaway: 'Human civilization runs on collective trust in shared institutions and stories.',
      },
      {
        index: 2,
        title: 'The Agricultural Revolution Traded Freedom for Scale',
        readMinutes: 2,
        body:
          'Farming multiplied total food output and enabled cities to emerge, yet early farmers often worked longer hours on narrower diets than foragers. Progress for a species does not automatically equal easier individual lives.',
        keyTakeaway: 'Technological leaps expand collective capacity while introducing new daily trade-offs.',
      },
      {
        index: 3,
        title: 'Money, Empires, and Belief Systems Unified Humanity',
        readMinutes: 2,
        body:
          'Across centuries, thousands of isolated cultures gradually merged into one interconnected global network through universal trust mediums like currency, standardized trade, and shared moral frameworks.',
        keyTakeaway: 'Money works across borders because it converts trust into a universal language.',
      },
      {
        index: 4,
        title: 'The Scientific Revolution Began by Admitting Ignorance',
        readMinutes: 2,
        body:
          'Modern science accelerated once societies accepted that ancient texts did not hold every answer. Pairing curiosity with empirical testing and credit-backed investment created rapid technological compounding.',
        keyTakeaway: 'Willingness to say "we do not know yet" is the engine of real discovery.',
      },
      {
        index: 5,
        title: 'Material Power Does Not Guarantee Human Happiness',
        readMinutes: 2,
        body:
          'Despite unprecedented energy, medicine, and communication tools, well-being still depends on community, purpose, and inner balance. Designing the future wisely requires asking what kind of life we actually want.',
        keyTakeaway: 'Pair technological capability with intentional care for human meaning and well-being.',
      },
    ],
  },
  {
    id: 'bs-deep-work',
    slug: 'deep-work',
    title: 'Deep Work',
    author: 'Cal Newport',
    category: 'Productivity',
    year: 2016,
    isbn13: '9781455586691',
    defaultPages: 304,
    defaultRating: 4.6,
    description:
      'Rules and habits for cultivating distraction-free concentration to master hard skills and produce rare, high-value work.',
    summaryMinutes: 10,
    summaryIdeas: [
      {
        index: 1,
        title: 'Uninterrupted Focus Is Becoming Rare and Valuable',
        readMinutes: 2,
        body:
          'As constant chat and notifications fragment modern workdays, the ability to sit with a hard problem without distraction is both increasingly scarce and disproportionately rewarded across knowledge fields.',
        keyTakeaway: 'Deep concentration is a trainable superpower in a distracted economy.',
      },
      {
        index: 2,
        title: 'Beware Attention Residue From Quick Check-Ins',
        readMinutes: 2,
        body:
          'Glancing at messages for thirty seconds leaves part of your brain stuck on that thread for twenty minutes afterward. Batching shallow admin tasks protects your cognitive depth.',
        keyTakeaway: 'Separate deep focus blocks completely from inbox and chat windows.',
      },
      {
        index: 3,
        title: 'Build Rituals Around When and Where You Focus',
        readMinutes: 2,
        body:
          'Willpower is finite, so consistent deep workers rely on fixed daily blocks, a dedicated workspace, and clear rules—such as phone out of reach—to enter concentration without friction.',
        keyTakeaway: 'Schedule recurring deep work appointments on your calendar like unmissable meetings.',
      },
      {
        index: 4,
        title: 'Embrace Productive Boredom Away From Screens',
        readMinutes: 2,
        body:
          'Reaching for your phone during every spare minute trains your mind to crave constant novelty. Allowing quiet walks and idle pauses strengthens your mental endurance for complex work.',
        keyTakeaway: 'Quit filling every quiet moment with scrolling so your focus muscle stays strong.',
      },
      {
        index: 5,
        title: 'End the Workday With a Clean Shutdown Ritual',
        readMinutes: 2,
        body:
          'True rest recharges creative insight. Reviewing open tasks, capturing tomorrow’s top priorities, and deliberately closing work lets your brain recover fully for the next session.',
        keyTakeaway: 'Protect genuine evening rest so tomorrow’s focused hours stay sharp.',
      },
    ],
  },
  {
    id: 'bs-the-5-am-club',
    slug: 'the-5-am-club',
    title: 'The 5 AM Club',
    author: 'Robin Sharma',
    category: 'Self-Improvement',
    year: 2018,
    isbn13: '9781443456623',
    defaultPages: 336,
    defaultRating: 4.5,
    description:
      'A fable-driven morning routine framework built around rising early to protect health, reflection, and daily learning.',
    summaryMinutes: 9,
    summaryIdeas: [
      {
        index: 1,
        title: 'Own the Quiet First Hour Before Distractions Begin',
        readMinutes: 2,
        body:
          'Before notifications, commutes, and other people’s emergencies arrive, the early morning offers rare mental stillness. Investing that first hour in personal growth sets the tone for the entire day.',
        keyTakeaway: 'Protect your first waking hour for proactive growth before checking messages.',
      },
      {
        index: 2,
        title: 'Use the 20/20/20 Victory Hour Split',
        readMinutes: 2,
        body:
          'Divide the first sixty minutes into three deliberate blocks: twenty minutes of brisk movement to wake the body, twenty minutes of quiet reflection or planning, and twenty minutes of focused learning.',
        keyTakeaway: 'Balance movement, reflection, and study each morning to fuel mind and body.',
      },
      {
        index: 3,
        title: 'Guard Sleep as Seriously as Early Rising',
        readMinutes: 2,
        body:
          'Waking early only works when paired with a disciplined evening wind-down. Shutting off bright screens an hour before bed ensures early mornings feel energizing rather than exhausting.',
        keyTakeaway: 'Great mornings start the night before with consistent, screen-free rest.',
      },
      {
        index: 4,
        title: 'Balance Mind, Heart, Health, and Soul',
        readMinutes: 2,
        body:
          'Peak creative output collapses if physical vitality or emotional peace is neglected. Sustainable excellence treats mindset, emotional health, physical fitness, and inner purpose as connected pillars.',
        keyTakeaway: 'Invest across health, emotions, and mindset—not just ambition alone.',
      },
      {
        index: 5,
        title: 'Expect 66 Days for a New Routine to Feel Automatic',
        readMinutes: 1,
        body:
          'Early resistance is normal as old habits dissolve and new neural patterns install. Pushing steadily through the awkward middle weeks turns a difficult morning habit into second nature.',
        keyTakeaway: 'Stay patient through the messy middle until your new rhythm becomes automatic.',
      },
    ],
  },
  {
    id: 'bs-psychology-of-money',
    slug: 'psychology-of-money',
    title: 'The Psychology of Money',
    author: 'Morgan Housel',
    category: 'Finance',
    year: 2020,
    isbn13: '9780857197689',
    defaultPages: 256,
    defaultRating: 4.8,
    description:
      'Timeless lessons exploring how behavior, patience, luck, and emotional temperament shape financial outcomes far more than spreadsheets.',
    summaryMinutes: 10,
    summaryIdeas: [
      {
        index: 1,
        title: 'Financial Success Is Mostly Behavior, Not Math',
        readMinutes: 2,
        body:
          'People with ordinary incomes who stay calm, patient, and consistent often outperform brilliant experts who panic during downturns or chase risky shortcuts. Emotional discipline is the real edge.',
        keyTakeaway: 'How you behave with money matters far more than how complex your strategy is.',
      },
      {
        index: 2,
        title: 'Compounding Rewards Survival Over Time',
        readMinutes: 2,
        body:
          'Extraordinary wealth is usually the product of decent returns left uninterrupted for decades. Avoiding wipeout mistakes and staying in the game beats swinging for dramatic one-year jackpots.',
        keyTakeaway: 'Give steady saving and investing enough uninterrupted years to compound.',
      },
      {
        index: 3,
        title: 'Real Wealth Is Invisible Freedom, Not Flashy Spending',
        readMinutes: 2,
        body:
          'Expensive possessions show money that has already been spent, whereas true wealth is the unspent reserve that buys control over your time, schedule, and peace of mind.',
        keyTakeaway: 'Measure wealth by autonomy over your calendar rather than visible luxury.',
      },
      {
        index: 4,
        title: 'Always Leave Room for Error',
        readMinutes: 2,
        body:
          'Forecasts break and unexpected emergencies happen. Holding a cash buffer and keeping fixed obligations modest ensures a single bad season never forces you to abandon long-term plans.',
        keyTakeaway: 'Build a safety margin so surprises bend your plan instead of breaking it.',
      },
      {
        index: 5,
        title: 'Define "Enough" Before Moving the Goalposts',
        readMinutes: 2,
        body:
          'Social comparison has no finish line. Knowing what truly satisfies your life protects you from risking what you already have and need for extra status you do not need.',
        keyTakeaway: 'Stop letting social comparison dictate financial risks.',
      },
    ],
  },
  {
    id: 'bs-things-fall-apart',
    slug: 'things-fall-apart',
    title: 'Things Fall Apart',
    author: 'Chinua Achebe',
    category: 'African Literature',
    year: 1958,
    isbn13: '9780385474542',
    defaultPages: 209,
    defaultRating: 4.7,
    description:
      'Chinua Achebe’s landmark Nigerian novel illuminating Igbo village life, proverbs, leadership, and the collision with colonial rule.',
    summaryMinutes: 10,
    summaryIdeas: [
      {
        index: 1,
        title: 'A Rich, Self-Governing Society Told From Within',
        readMinutes: 2,
        body:
          'Achebe presents Umuofia with nuance and dignity—complete with legal councils, seasonal harvest festivals, proverbs, and intricate diplomacy—challenging outsiders’ one-dimensional portrayals of pre-colonial Africa.',
        keyTakeaway: 'Authentic storytelling restores complexity and humanity to misunderstood cultures.',
      },
      {
        index: 2,
        title: 'Strength Without Empathy Becomes Fragility',
        readMinutes: 2,
        body:
          'Okonkwo rises from poverty through sheer grit, yet his lifelong fear of appearing weak hardens him against compassion, nuance, and his own son’s gentler temperament.',
        keyTakeaway: 'Unchecked fear of weakness can turn discipline into self-destructive rigidity.',
      },
      {
        index: 3,
        title: 'Community Wisdom Balances Individual Ambition',
        readMinutes: 2,
        body:
          'Within Igbo society, respected elders and friends like Obierika model reflection and restraint, showing that lasting leadership harmonizes personal drive with communal accountability.',
        keyTakeaway: 'Wise leadership listens to counsel rather than mistaking stubbornness for courage.',
      },
      {
        index: 4,
        title: 'Rapid External Disruption Exploits Internal Fractures',
        readMinutes: 2,
        body:
          'Colonial institutions and missionaries gain footing not only through force, but also by appealing to people who felt marginalized by rigid local customs—splitting clan solidarity from the inside.',
        keyTakeaway: 'Communities remain strongest when they adapt with fairness toward every member.',
      },
      {
        index: 5,
        title: 'Language and Memory Decide Whose History Survives',
        readMinutes: 2,
        body:
          'In the closing shift of perspective, a full, tragic human life is reduced to a passing paragraph in an outsider’s report—underscoring why Africans must tell their own histories in their own voices.',
        keyTakeaway: 'Preserving your own voice ensures your history is never flattened by outsiders.',
      },
    ],
  },
  {
    id: 'bs-born-a-crime',
    slug: 'born-a-crime',
    title: 'Born a Crime',
    author: 'Trevor Noah',
    category: 'Memoir',
    year: 2016,
    isbn13: '9780399588198',
    defaultPages: 304,
    defaultRating: 4.8,
    description:
      'Trevor Noah’s sharp, humorous coming-of-age memoir growing up in apartheid and post-apartheid South Africa alongside his fearless mother.',
    summaryMinutes: 9,
    summaryIdeas: [
      {
        index: 1,
        title: 'Language Is a Bridge Across Divided Worlds',
        readMinutes: 2,
        body:
          'Navigating a society divided by race and class, young Trevor learns multiple South African languages. Speaking someone’s mother tongue signals kinship faster than outward appearance ever can.',
        keyTakeaway: 'Learning how others speak builds instant empathy and unexpected safety.',
      },
      {
        index: 2,
        title: 'Humor Helps Process Hardship Without Denying It',
        readMinutes: 2,
        body:
          'By pairing sharp comedy with candid honesty about poverty and injustice, the memoir turns painful memories into clear insight without losing warmth or resilience.',
        keyTakeaway: 'Perspective and humor can keep hope alive even in unjust circumstances.',
      },
      {
        index: 3,
        title: 'A Parent’s Unconditional Vision Expands a Child’s World',
        readMinutes: 2,
        body:
          'Trevor’s mother Patricia refuses to let apartheid’s ceilings define her son’s imagination—investing in books, curiosity, and frank conversations so he believes his mind belongs everywhere.',
        keyTakeaway: 'Refusing inherited mental limits is one of the greatest gifts you can pass on.',
      },
      {
        index: 4,
        title: 'Systemic Poverty Traps Talent Unless Cycles Are Broken',
        readMinutes: 2,
        body:
          'Through everyday stories from Soweto and Alexandra, Noah illustrates how lack of capital, transport, and legal protection makes escaping poverty far harder than slogans about hard work suggest.',
        keyTakeaway: 'Understanding structural barriers deepens compassion and smarter problem-solving.',
      },
      {
        index: 5,
        title: 'Belonging Starts Inside When You Do Not Fit One Box',
        readMinutes: 1,
        body:
          'Living between rigid categories eventually becomes an asset: being a cultural chameleon fosters independent thinking, adaptability, and connection with audiences worldwide.',
        keyTakeaway: 'What makes you feel like an outsider can grow into your sharpest creative strength.',
      },
    ],
  },
  {
    id: 'bs-cant-hurt-me',
    slug: 'cant-hurt-me',
    title: "Can't Hurt Me",
    author: 'David Goggins',
    category: 'Mindset',
    year: 2018,
    isbn13: '9781544512280',
    defaultPages: 364,
    defaultRating: 4.8,
    description:
      'An unfiltered story of radical self-accountability, endurance training, and breaking through self-imposed mental limits.',
    summaryMinutes: 10,
    summaryIdeas: [
      {
        index: 1,
        title: 'Practice Brutal Honesty in the Accountability Mirror',
        readMinutes: 2,
        body:
          'Real change starts the moment excuses stop. Facing your actual habits, weaknesses, and neglected goals honestly—and writing concrete daily actions to fix them—replaces denial with ownership.',
        keyTakeaway: 'Confront the truth about where you are before trying to transform where you are going.',
      },
      {
        index: 2,
        title: 'Callus Your Mind Through Voluntary Discomfort',
        readMinutes: 2,
        body:
          'Just as skin toughens through friction, mental resilience grows when you regularly choose difficult tasks—early workouts, hard study, uncomfortable conversations—instead of defaulting to ease.',
        keyTakeaway: 'Do something deliberately challenging every day to strengthen mental grit.',
      },
      {
        index: 3,
        title: 'Remember the 40% Rule When Fatigue Hits',
        readMinutes: 2,
        body:
          'When your brain first signals that you are exhausted and should quit, you have usually tapped only a fraction of your true reserve. Slowing down, breathing, and pushing a little further unlocks hidden capacity.',
        keyTakeaway: 'Treat the first urge to quit as a mental checkpoint, not a physical wall.',
      },
      {
        index: 4,
        title: 'Draw Fuel From a Cookie Jar of Past Wins',
        readMinutes: 2,
        body:
          'During brutal moments of self-doubt, recalling specific obstacles you have already survived reminds you who you are when tested and restores momentum.',
        keyTakeaway: 'Keep a mental list of past hardships you overcame to draw courage under pressure.',
      },
      {
        index: 5,
        title: 'Turn After-Action Reviews Into Constant Upgrades',
        readMinutes: 2,
        body:
          'Failures sting less when mined for data. Reviewing what went wrong calmly—nutrition, preparation, pacing—turns every setback into the blueprint for a stronger next attempt.',
        keyTakeaway: 'Study every defeat objectively so you never repeat the same mistake twice.',
      },
    ],
  },
  {
    id: 'bs-thinking-fast-and-slow',
    slug: 'thinking-fast-and-slow',
    title: 'Thinking, Fast and Slow',
    author: 'Daniel Kahneman',
    category: 'Psychology',
    year: 2011,
    isbn13: '9780374533557',
    defaultPages: 499,
    defaultRating: 4.6,
    description:
      'Nobel laureate Daniel Kahneman explains the two systems that drive human judgment, intuition, and everyday cognitive biases.',
    summaryMinutes: 10,
    summaryIdeas: [
      {
        index: 1,
        title: 'Meet System 1 (Fast) and System 2 (Deliberate)',
        readMinutes: 2,
        body:
          'Human thinking relies on two modes: an automatic, emotional autopilot that reacts instantly, and a slower analytical mind that checks facts. Because analysis takes effort, we often accept quick intuitions unexamined.',
        keyTakeaway: 'Pause and engage deliberate analysis whenever a decision carries high stakes.',
      },
      {
        index: 2,
        title: 'Watch Out for Anchoring and Framing Effects',
        readMinutes: 2,
        body:
          'The first number you hear in a negotiation—or whether an option is framed as a gain versus a loss—silently pulls your judgment even when the anchor is arbitrary.',
        keyTakeaway: 'Reset negotiations with independent benchmarks instead of reacting to someone else’s anchor.',
      },
      {
        index: 3,
        title: 'Losses Hurt Roughly Twice as Much as Equivalent Gains',
        readMinutes: 2,
        body:
          'Loss aversion explains why people cling to bad investments or fear healthy change. Recognizing that pain feels louder than upside helps you evaluate risks more rationally.',
        keyTakeaway: 'Ask whether you would make the same choice starting fresh today with zero sunk cost.',
      },
      {
        index: 4,
        title: 'What You See Is Not All There Is',
        readMinutes: 2,
        body:
          'Our brains love building confident stories from tiny fragments of evidence while ignoring missing data and base rates. Checking outside statistics curbs overconfidence.',
        keyTakeaway: 'Before trusting a vivid anecdote, ask what information might be missing from the story.',
      },
      {
        index: 5,
        title: 'Run a Pre-Mortem Before Major Commitments',
        readMinutes: 2,
        body:
          'Imagining a project has failed one year from now—and listing the most likely reasons why—bypasses group optimism and exposes fixable blind spots early.',
        keyTakeaway: 'Before launching big plans, brainstorm how they could fail and fix weak points upfront.',
      },
    ],
  },
  {
    id: 'bs-subtle-art',
    slug: 'subtle-art-of-not-giving-a-fck',
    title: 'The Subtle Art of Not Giving a F*ck',
    author: 'Mark Manson',
    category: 'Self-Improvement',
    year: 2016,
    isbn13: '9780062457714',
    defaultPages: 224,
    defaultRating: 4.5,
    description:
      'A counterintuitive guide to choosing better values, accepting healthy struggle, and reserving your energy for what genuinely matters.',
    summaryMinutes: 9,
    summaryIdeas: [
      {
        index: 1,
        title: 'Care Deeply About Fewer, Better Things',
        readMinutes: 2,
        body:
          'Maturity is not apathy—it is selectivity. Since attention and emotional energy are limited, reserving your care for core relationships, integrity, and meaningful craft brings instant calm.',
        keyTakeaway: 'Stop spending energy on trivial approval so you have strength for what truly matters.',
      },
      {
        index: 2,
        title: 'Choose the Struggles You Are Willing to Enjoy',
        readMinutes: 2,
        body:
          'Everyone wants the reward, yet happiness comes from solving problems you find meaningful. Pick careers and goals whose everyday friction you are genuinely willing to endure.',
        keyTakeaway: 'Ask what daily effort you enjoy, not just what shiny trophy you want.',
      },
      {
        index: 3,
        title: 'Responsibility Is Different From Fault',
        readMinutes: 2,
        body:
          'Unfair events happen that are not your fault, yet you are always responsible for how you respond next. Claiming responsibility restores agency instead of trapping you in helplessness.',
        keyTakeaway: 'Even when an obstacle is unfair, owning your next move puts you back in control.',
      },
      {
        index: 4,
        title: 'Stay Humble Enough to Be Wrong',
        readMinutes: 2,
        body:
          'Growth requires admitting your current beliefs are incomplete. Being slightly less certain opens space for curiosity, feedback, and steady personal evolution.',
        keyTakeaway: 'Treat being wrong as the necessary first step toward getting smarter.',
      },
      {
        index: 5,
        title: 'Action Creates Motivation, Not the Reverse',
        readMinutes: 1,
        body:
          'Waiting to feel inspired keeps you stuck. Taking one tiny imperfect action triggers momentum, which then generates the motivation you were waiting for.',
        keyTakeaway: 'Start with a small action first and let motivation catch up afterward.',
      },
    ],
  },
  {
    id: 'bs-start-with-why',
    slug: 'start-with-why',
    title: 'Start with Why',
    author: 'Simon Sinek',
    category: 'Leadership',
    year: 2009,
    isbn13: '9781591846444',
    defaultPages: 256,
    defaultRating: 4.6,
    description:
      'An exploration of how inspiring leaders and enduring organizations communicate purpose first to build lasting loyalty.',
    summaryMinutes: 9,
    summaryIdeas: [
      {
        index: 1,
        title: 'Communicate From the Inside Out: Why, How, What',
        readMinutes: 2,
        body:
          'Most organizations explain what they sell first. Inspiring leaders reverse the order—clarifying their core purpose (Why) before explaining their approach (How) and final product (What).',
        keyTakeaway: 'Lead with the belief behind your work, not just a list of features.',
      },
      {
        index: 2,
        title: 'Inspiration Builds Loyalty; Manipulation Only Buys Transactions',
        readMinutes: 2,
        body:
          'Discounts, hype, and fear can spike short-term sales, yet they must be repeated constantly. Clear shared purpose earns repeat trust and organic word-of-mouth advocacy.',
        keyTakeaway: 'Attract people who believe what you believe rather than chasing every buyer with gimmicks.',
      },
      {
        index: 3,
        title: 'Pair Visionaries ("Why") With Builders ("How")',
        readMinutes: 2,
        body:
          'Great movements combine a clear purpose with disciplined operational execution. Vision without systems stays a daydream; systems without purpose lose soul.',
        keyTakeaway: 'Match inspiring purpose with practical processes that deliver consistently.',
      },
      {
        index: 4,
        title: 'Consistency Proves Authenticity',
        readMinutes: 2,
        body:
          'People judge your Why by what you consistently do, say, and ship. Every small touchpoint—customer support, design, hiring—either reinforces or contradicts your stated purpose.',
        keyTakeaway: 'Align everyday decisions with your stated mission so trust compounds.',
      },
      {
        index: 5,
        title: 'Compete Against Your Own Standard',
        readMinutes: 1,
        body:
          'Obsessing over rivals leads to reactive imitation. Focusing relentlessly on improving how you serve your own purpose invites allies and clarifies long-term direction.',
        keyTakeaway: 'Measure progress against your own mission instead of mimicking competitors.',
      },
    ],
  },
  {
    id: 'bs-zero-to-one',
    slug: 'zero-to-one',
    title: 'Zero to One',
    author: 'Peter Thiel & Blake Masters',
    category: 'Business',
    year: 2014,
    isbn13: '9780804139298',
    defaultPages: 224,
    defaultRating: 4.6,
    description:
      'Notes on startups, original invention, and building differentiated businesses that create genuinely new value.',
    summaryMinutes: 10,
    summaryIdeas: [
      {
        index: 1,
        title: 'Create New Value (0 to 1) Instead of Copying (1 to N)',
        readMinutes: 2,
        body:
          'Copying existing models spreads familiar tools wider, whereas breakthrough companies invent something genuinely better. Ask what important truth very few people currently agree with.',
        keyTakeaway: 'Look for overlooked problems where a 10x better solution can stand apart.',
      },
      {
        index: 2,
        title: 'Escape Cutthroat Commodity Competition',
        readMinutes: 2,
        body:
          'Rivals fighting over identical offerings erode margins and burn out teams. Building unique differentiation lets a business reinvest in quality, craft, and long-term care.',
        keyTakeaway: 'Aim to be uniquely valuable in a specific niche rather than slightly cheaper in a crowded race.',
      },
      {
        index: 3,
        title: 'Dominate a Small Market First, Then Expand',
        readMinutes: 2,
        body:
          'Targeting a massive market on day one spreads limited resources too thin. Winning a focused, passionate beachhead creates strong word-of-mouth before expanding into adjacent categories.',
        keyTakeaway: 'Start by becoming indispensable to a small, clearly defined group of users.',
      },
      {
        index: 4,
        title: 'Great Products Still Need Thoughtful Distribution',
        readMinutes: 2,
        body:
          'Even brilliant engineering fails silently without a clear path to reach customers. Designing distribution directly alongside the product turns good ideas into durable companies.',
        keyTakeaway: 'Treat how people discover and adopt your work as half the invention.',
      },
      {
        index: 5,
        title: 'Foundations and Aligned Teams Decide Longevity',
        readMinutes: 2,
        body:
          'Early misalignment among co-founders or culture is hard to repair later. Clear roles, shared conviction, and long-term thinking build teams that weather tough early years.',
        keyTakeaway: 'Get team alignment and core foundations right from the very first day.',
      },
    ],
  },
  {
    id: 'bs-mans-search-for-meaning',
    slug: 'mans-search-for-meaning',
    title: "Man's Search for Meaning",
    author: 'Viktor E. Frankl',
    category: 'Philosophy',
    year: 1946,
    isbn13: '9780807014271',
    defaultPages: 184,
    defaultRating: 4.8,
    description:
      'Psychiatrist Viktor Frankl’s profound memoir and reflections on finding resilience and purpose even in humanity’s darkest trials.',
    summaryMinutes: 9,
    summaryIdeas: [
      {
        index: 1,
        title: 'Humans Are Driven Primarily by the Search for Meaning',
        readMinutes: 2,
        body:
          'Beyond pleasure or status, Frankl observes that people endure astonishing adversity when they feel anchored to a purpose, a loved one, or a contribution waiting for them in the future.',
        keyTakeaway: 'Having a compelling "why" gives you the strength to endure almost any "how."',
      },
      {
        index: 2,
        title: 'Between Stimulus and Response Lies Freedom',
        readMinutes: 2,
        body:
          'Even when external circumstances strip away comfort and control, an individual retains the last inner freedom: choosing one’s attitude and dignity in the face of hardship.',
        keyTakeaway: 'Protect the pause between what happens to you and how you choose to respond.',
      },
      {
        index: 3,
        title: 'Three Pathways to Everyday Meaning',
        readMinutes: 2,
        body:
          'Frankl identifies three accessible sources of meaning: creating useful work, experiencing love or beauty deeply, and meeting unavoidable suffering with courage.',
        keyTakeaway: 'Meaning is built daily through craft, connection, and resilient character.',
      },
      {
        index: 4,
        title: 'Happiness Follows Purpose Rather Than Being Chased Directly',
        readMinutes: 2,
        body:
          'Obsessively chasing happiness often creates emptiness. Dedicating yourself to a worthy task or caring for others allows genuine fulfillment to arrive naturally as a side effect.',
        keyTakeaway: 'Focus on contributing something worthwhile and let joy emerge naturally.',
      },
      {
        index: 5,
        title: 'Ask What Life Is Asking of You Right Now',
        readMinutes: 1,
        body:
          'Instead of demanding abstract answers from the universe, flip the question: treat each concrete day and responsibility as an invitation to act with decency and purpose.',
        keyTakeaway: 'Meet the concrete responsibility right in front of you with care.',
      },
    ],
  },
  {
    id: 'bs-power-of-now',
    slug: 'the-power-of-now',
    title: 'The Power of Now',
    author: 'Eckhart Tolle',
    category: 'Mindfulness',
    year: 1997,
    isbn13: '9781577314806',
    defaultPages: 236,
    defaultRating: 4.7,
    description:
      'A guide to quieting anxious overthinking and cultivating calm presence in the immediate moment.',
    summaryMinutes: 9,
    summaryIdeas: [
      {
        index: 1,
        title: 'You Are the Observer, Not Every Passing Thought',
        readMinutes: 2,
        body:
          'Constant mental chatter creates unnecessary anxiety when we mistake every anxious thought for absolute truth. Simply noticing thoughts come and go restores immediate mental space.',
        keyTakeaway: 'Step back and observe anxious thoughts instead of getting swept away by them.',
      },
      {
        index: 2,
        title: 'Most Stress Lives in Psychological Time',
        readMinutes: 2,
        body:
          'Practical planning is useful, yet replaying past regrets and rehearsing imaginary disasters drains energy from the only moment you can actually live or act in—right now.',
        keyTakeaway: 'Use clock time for practical planning, then return full attention to the present.',
      },
      {
        index: 3,
        title: 'Anchor Awareness Through Breath and Body',
        readMinutes: 2,
        body:
          'When the mind races, shifting attention to your breathing, posture, or ambient sounds gently interrupts rumination and reconnects you with calm focus.',
        keyTakeaway: 'Use one slow breath and physical awareness to reset a racing mind.',
      },
      {
        index: 4,
        title: 'Accept Reality First, Then Act Clearly',
        readMinutes: 2,
        body:
          'Fighting a situation emotionally wastes strength without fixing it. Accepting what is right now frees your clarity to change the situation, leave it, or meet it peacefully.',
        keyTakeaway: 'Drop inner resistance so you can respond with clear, practical action.',
      },
      {
        index: 5,
        title: 'Presence Transforms Everyday Listening',
        readMinutes: 1,
        body:
          'Bringing undivided attention to conversations, craft, and quiet pauses elevates both relationships and creative focus without needing dramatic life changes.',
        keyTakeaway: 'Give the person or task in front of you your full, unhurried attention.',
      },
    ],
  },
  {
    id: 'bs-how-to-win-friends',
    slug: 'how-to-win-friends-and-influence-people',
    title: 'How to Win Friends and Influence People',
    author: 'Dale Carnegie',
    category: 'Communication',
    year: 1936,
    isbn13: '9780671027032',
    defaultPages: 288,
    defaultRating: 4.7,
    description:
      'Enduring principles of empathy, active listening, appreciation, and constructive communication in work and life.',
    summaryMinutes: 10,
    summaryIdeas: [
      {
        index: 1,
        title: 'Replace Harsh Criticism With Understanding',
        readMinutes: 2,
        body:
          'Public condemnation rarely reforms anyone—it triggers defensiveness and pride. Seeking first to understand why someone acted as they did opens the door to real cooperation.',
        keyTakeaway: 'Curiosity and empathy change behavior far better than blame.',
      },
      {
        index: 2,
        title: 'Give Honest, Specific Appreciation',
        readMinutes: 2,
        body:
          'People hunger for genuine recognition of their effort. Unlike hollow flattery, pointing out specific things someone did well builds deep goodwill and motivates excellence.',
        keyTakeaway: 'Notice and sincerely acknowledge specific contributions every day.',
      },
      {
        index: 3,
        title: 'Become Genuinely Interested in Other People',
        readMinutes: 2,
        body:
          'You build warmer relationships in two months by showing sincere curiosity about others than in two years of trying to impress them. Remembering names and listening attentively stands out instantly.',
        keyTakeaway: 'Ask thoughtful questions and listen closely rather than steering every talk back to yourself.',
      },
      {
        index: 4,
        title: 'See Every Problem From the Other Person’s Viewpoint',
        readMinutes: 2,
        body:
          'Persuasion flows smoothly when you start from common ground, respect the other person’s dignity, and frame ideas in terms of their priorities and goals.',
        keyTakeaway: 'Begin difficult conversations on shared points of agreement.',
      },
      {
        index: 5,
        title: 'Let People Save Face When Correcting Mistakes',
        readMinutes: 2,
        body:
          'Admitting your own missteps first, offering feedback privately, and praising small improvements helps teams grow without humiliation or resentment.',
        keyTakeaway: 'Correct gently in private and celebrate progress visibly.',
      },
    ],
  },
  {
    id: 'bs-shoe-dog',
    slug: 'shoe-dog',
    title: 'Shoe Dog',
    author: 'Phil Knight',
    category: 'Biography',
    year: 2016,
    isbn13: '9781501135927',
    defaultPages: 400,
    defaultRating: 4.8,
    description:
      'Nike co-founder Phil Knight’s candid memoir of starting a running shoe company from a car trunk and surviving years of near-collapse.',
    summaryMinutes: 10,
    summaryIdeas: [
      {
        index: 1,
        title: 'Start With a Crazy Idea Before You Feel Ready',
        readMinutes: 2,
        body:
          'Knight launched his import venture with almost no capital, traveling to Japan on conviction alone. Real entrepreneurship begins in uncertainty rather than waiting for flawless credentials.',
        keyTakeaway: 'Test your boldest idea in the real world instead of waiting for perfection.',
      },
      {
        index: 2,
        title: 'Belief in What You Build Fuels Authentic Sales',
        readMinutes: 2,
        body:
          'Knight struggled selling products he did not care about, yet became unstoppable selling running shoes because he genuinely loved running. Authentic conviction resonates naturally.',
        keyTakeaway: 'Dedicate your energy to work you genuinely believe makes life better.',
      },
      {
        index: 3,
        title: 'Cash Flow Discipline Matters Even When Demand Explodes',
        readMinutes: 2,
        body:
          'Rapid sales growth repeatedly pushed the young company to the brink of insolvency whenever banks tightened credit. Managing cash timing is just as vital as winning customers.',
        keyTakeaway: 'Growth consumes cash—plan financing and working capital before scaling fast.',
      },
      {
        index: 4,
        title: 'Assemble Misfits Who Care Obsessively About the Craft',
        readMinutes: 2,
        body:
          'Early Nike thrived because eccentric, passionate builders—like coach Bill Bowerman experimenting with waffle irons—pushed product innovation far beyond corporate norms.',
        keyTakeaway: 'Give passionate builders autonomy and space to experiment.',
      },
      {
        index: 5,
        title: 'Keep Moving Forward Through Messy Setbacks',
        readMinutes: 2,
        body:
          'Supplier disputes, lawsuits, and sleepless years preceded global success. Overnight triumphs are almost always decades of quiet persistence in disguise.',
        keyTakeaway: 'Expect messy chapters and measure stamina over years, not weeks.',
      },
    ],
  },
];

interface GoogleBooksEnrichment {
  coverUrl?: string;
  description?: string;
  pageCount?: number;
  rating?: number;
  ratingsCount?: number;
  previewWebUrl?: string;
}

async function fetchGoogleBooksEnrichment(
  title: string,
  author: string,
  isbn13?: string,
  timeoutMs = 3500
): Promise<GoogleBooksEnrichment | null> {
  try {
    const q = isbn13 ? `isbn:${isbn13}` : `intitle:${title} inauthor:${author}`;
    const url = `${GOOGLE_BOOKS_API}?q=${encodeURIComponent(q)}&maxResults=3&printType=books`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      items?: Array<{
        volumeInfo?: {
          title?: string;
          authors?: string[];
          description?: string;
          pageCount?: number;
          averageRating?: number;
          ratingsCount?: number;
          previewLink?: string;
          infoLink?: string;
          imageLinks?: {
            thumbnail?: string;
            smallThumbnail?: string;
            medium?: string;
          };
        };
      }>;
    };

    const items = json.items ?? [];
    if (items.length === 0 && isbn13) {
      // Fallback to title + author query if ISBN missed
      return fetchGoogleBooksEnrichment(title, author, undefined, timeoutMs);
    }

    const best =
      items.find((it) => Boolean(it.volumeInfo?.imageLinks?.thumbnail)) ?? items[0];
    const info = best?.volumeInfo;
    if (!info) return null;

    const rawImg =
      info.imageLinks?.medium ||
      info.imageLinks?.thumbnail ||
      info.imageLinks?.smallThumbnail;
    const coverUrl = sanitizeSafeExternalUrl(rawImg?.replace(/&edge=curl/i, ''));

    return {
      coverUrl,
      description: info.description ? cleanText(info.description, 420) : undefined,
      pageCount:
        typeof info.pageCount === 'number' && info.pageCount > 20
          ? info.pageCount
          : undefined,
      rating:
        typeof info.averageRating === 'number' && info.averageRating > 0
          ? Number(info.averageRating.toFixed(1))
          : undefined,
      ratingsCount:
        typeof info.ratingsCount === 'number' && info.ratingsCount > 0
          ? info.ratingsCount
          : undefined,
      previewWebUrl: sanitizeSafeExternalUrl(info.previewLink || info.infoLink),
    };
  } catch {
    return null;
  }
}

interface OpenLibraryEnrichment {
  coverUrl?: string;
  pageCount?: number;
  rating?: number;
  ratingsCount?: number;
}

async function fetchOpenLibraryEnrichment(
  title: string,
  author: string,
  timeoutMs = 3000
): Promise<OpenLibraryEnrichment | null> {
  try {
    const url = `${OPEN_LIBRARY_SEARCH_API}?title=${encodeURIComponent(title)}&author=${encodeURIComponent(author)}&limit=3&fields=cover_i,number_of_pages_median,ratings_average,ratings_count`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      docs?: Array<{
        cover_i?: number;
        number_of_pages_median?: number;
        ratings_average?: number;
        ratings_count?: number;
      }>;
    };
    const doc = json.docs?.find((d) => Boolean(d.cover_i)) ?? json.docs?.[0];
    if (!doc) return null;
    return {
      coverUrl: doc.cover_i
        ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg`
        : undefined,
      pageCount:
        typeof doc.number_of_pages_median === 'number' && doc.number_of_pages_median > 20
          ? Math.round(doc.number_of_pages_median)
          : undefined,
      rating:
        typeof doc.ratings_average === 'number' && doc.ratings_average > 0
          ? Number(doc.ratings_average.toFixed(1))
          : undefined,
      ratingsCount:
        typeof doc.ratings_count === 'number' && doc.ratings_count > 0
          ? doc.ratings_count
          : undefined,
    };
  } catch {
    return null;
  }
}

interface ItunesAudiobookSample {
  previewAudioUrl?: string;
  coverUrl?: string;
  previewWebUrl?: string;
}

async function fetchOfficialAudiobookPreview(
  title: string,
  author: string,
  timeoutMs = 3200
): Promise<ItunesAudiobookSample | null> {
  try {
    const term = `${title} ${author}`.trim();
    const url = `${ITUNES_AUDIOBOOK_API}?media=audiobook&entity=audiobook&limit=5&term=${encodeURIComponent(term)}`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      results?: Array<{
        collectionName?: string;
        artistName?: string;
        previewUrl?: string;
        artworkUrl100?: string;
        collectionViewUrl?: string;
      }>;
    };
    const needle = title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const results = json.results ?? [];
    const match =
      results.find((r) => {
        const name = (r.collectionName ?? '').toLowerCase();
        const hasAudio = Boolean(isOfficialAudioSampleUrl(r.previewUrl));
        return hasAudio && (name.includes(needle) || needle.split(' ').slice(0, 2).every((w) => name.includes(w)));
      }) ??
      results.find((r) => Boolean(isOfficialAudioSampleUrl(r.previewUrl))) ??
      results[0];

    if (!match) return null;
    const previewAudioUrl = isOfficialAudioSampleUrl(match.previewUrl);
    const coverUrl = sanitizeSafeExternalUrl(
      match.artworkUrl100?.replace(/100x100bb/i, '600x600bb')
    );
    const previewWebUrl = sanitizeSafeExternalUrl(match.collectionViewUrl);
    return { previewAudioUrl, coverUrl, previewWebUrl };
  } catch {
    return null;
  }
}

/**
 * Resolves ONLY the Original 1937 Public Domain Edition of Think and Grow Rich
 * on Internet Archive / LibriVox for legal in-app full playback.
 */
async function resolveThinkAndGrowRich1937Id(): Promise<string | undefined> {
  const cached = await redisGetJson<{ bookId?: string }>(CACHE_KEY_THINK_1937_ID);
  if (cached?.bookId) return cached.bookId;

  try {
    // Prefer LibriVox / Internet Archive 1937 public domain audio recordings
    const q = 'title:("Think and Grow Rich") AND creator:(Napoleon Hill) AND mediatype:audio';
    const url = `${ARCHIVE_ADV_SEARCH}?q=${encodeURIComponent(q)}&fl[]=identifier&fl[]=title&fl[]=date&sort[]=downloads+desc&rows=8&page=1&output=json`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(3500),
    });
    if (res.ok) {
      const json = (await res.json()) as {
        response?: { docs?: Array<{ identifier?: string; title?: string; date?: string }> };
      };
      const docs = json.response?.docs ?? [];
      const best =
        docs.find((d) => /1937|librivox|original/i.test(`${d.title ?? ''} ${d.identifier ?? ''} ${d.date ?? ''}`)) ??
        docs[0];
      if (best?.identifier && /^[a-zA-Z0-9._-]{3,120}$/.test(best.identifier)) {
        const bookId = `ia:${best.identifier}`;
        void redisSetJson(CACHE_KEY_THINK_1937_ID, { bookId }, REDIS_CACHE_TTL_SECONDS).catch(() => {});
        return bookId;
      }
    }
  } catch {
    // fallback cleanly
  }
  return undefined;
}

async function enrichCuratedBestseller(
  seed: CuratedBestsellerSeed
): Promise<BestsellerBook> {
  const links = buildLegalBestsellerLinks(seed.title, seed.author);
  const [gb, ol, sample, pd1937Id] = await Promise.all([
    fetchGoogleBooksEnrichment(seed.title, seed.author, seed.isbn13),
    fetchOpenLibraryEnrichment(seed.title, seed.author),
    fetchOfficialAudiobookPreview(seed.title, seed.author),
    seed.isPublicDomainEdition ? resolveThinkAndGrowRich1937Id() : Promise.resolve(undefined),
  ]);

  const coverUrl =
    ol?.coverUrl ||
    gb?.coverUrl ||
    sample?.coverUrl ||
    (seed.isbn13 ? `https://covers.openlibrary.org/b/isbn/${seed.isbn13}-L.jpg` : '');

  const metadataSource: BestsellerBook['metadataSource'] = gb
    ? 'google-books'
    : ol
      ? 'open-library'
      : 'curated';

  const previewWebUrl =
    gb?.previewWebUrl ||
    sample?.previewWebUrl ||
    `https://books.google.com/books?q=${encodePlus(`${seed.title} ${seed.author}`)}`;

  const previewSourceLabel = sample?.previewAudioUrl
    ? 'Official Publisher Audio Sample (Apple Books / iTunes)'
    : gb?.previewWebUrl
      ? 'Official Google Books Preview'
      : 'Official Publisher Preview';

  return {
    id: seed.id,
    slug: seed.slug,
    title: seed.title,
    author: seed.author,
    category: seed.category,
    year: seed.year,
    description: gb?.description || seed.description,
    coverUrl,
    pageCount: gb?.pageCount ?? ol?.pageCount ?? seed.defaultPages,
    rating: gb?.rating ?? ol?.rating ?? seed.defaultRating,
    ratingsCount: gb?.ratingsCount ?? ol?.ratingsCount,
    isPublicDomainEdition: seed.isPublicDomainEdition,
    editionLabel: seed.editionLabel,
    publicDomainBookId: seed.isPublicDomainEdition ? pd1937Id : undefined,
    previewAudioUrl: sample?.previewAudioUrl,
    previewWebUrl,
    previewSourceLabel,
    ...links,
    summaryMinutes: seed.summaryMinutes,
    summaryIdeas: seed.summaryIdeas,
    metadataSource,
  };
}

/**
 * Returns the 20 curated trending bestsellers enriched via Google Books + Open Library +
 * official publisher preview samples, cached in REDIS_URL for 24 hours.
 */
export async function getTrendingBestsellers(): Promise<BestsellerBook[]> {
  const cached = await redisGetJson<BestsellerBook[]>(CACHE_KEY_TRENDING_BESTSELLERS);
  if (Array.isArray(cached) && cached.length >= 15) {
    return cached;
  }

  return withSingleFlight(CACHE_KEY_TRENDING_BESTSELLERS, async () => {
    // Enrich in small parallel batches of 5 to keep upstream APIs fast & polite
    const enriched: BestsellerBook[] = [];
    const batchSize = 5;
    for (let i = 0; i < CURATED_BESTSELLER_SEEDS.length; i += batchSize) {
      const slice = CURATED_BESTSELLER_SEEDS.slice(i, i + batchSize);
      const settled = await Promise.all(slice.map((seed) => enrichCuratedBestseller(seed)));
      enriched.push(...settled);
    }

    if (enriched.length > 0) {
      void redisSetJson(CACHE_KEY_TRENDING_BESTSELLERS, enriched, REDIS_CACHE_TTL_SECONDS).catch(
        () => {}
      );
    }
    return enriched;
  });
}

export async function getBestsellerById(id: string): Promise<BestsellerBook | null> {
  const cleanId = String(id ?? '').trim();
  if (!cleanId) return null;

  const trending = await getTrendingBestsellers();
  const match = trending.find((b) => b.id === cleanId || b.slug === cleanId);
  if (match) return match;

  if (!/^[a-zA-Z0-9._-]{3,120}$/.test(cleanId)) return null;

  const cacheKey = `${CACHE_PREFIX_BESTSELLER_BY_ID}${cleanId}`;
  const cached = await redisGetJson<BestsellerBook>(cacheKey);
  if (cached) return cached;

  if (cleanId.startsWith('gb-')) {
    const volumeId = cleanId.slice(3);
    if (volumeId.length >= 4 && /^[a-zA-Z0-9_-]+$/.test(volumeId)) {
      try {
        const res = await fetch(`${GOOGLE_BOOKS_API}/${encodeURIComponent(volumeId)}`, {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(3000),
        });
        if (res.ok) {
          const item = (await res.json()) as {
            id?: string;
            volumeInfo?: {
              title?: string;
              authors?: string[];
              categories?: string[];
              publishedDate?: string;
              description?: string;
              pageCount?: number;
              averageRating?: number;
              ratingsCount?: number;
              previewLink?: string;
              infoLink?: string;
              imageLinks?: { thumbnail?: string; smallThumbnail?: string; medium?: string };
            };
          };
          const info = item.volumeInfo;
          const title = cleanText(info?.title ?? '', 120);
          const author = cleanText(info?.authors?.[0] ?? 'Unknown Author', 90);
          if (title) {
            const category = cleanText(info?.categories?.[0] ?? 'Bestseller', 40) || 'Bestseller';
            const yearMatch = String(info?.publishedDate ?? '').match(/\d{4}/);
            const year = yearMatch ? Number(yearMatch[0]) : 2020;
            const description =
              cleanText(info?.description ?? '', 380) ||
              `${title} by ${author}. Official preview, library borrowing, and legal audiobook links.`;
            const sample = await fetchOfficialAudiobookPreview(title, author, 2200);
            const coverUrl =
              sanitizeSafeExternalUrl(
                info?.imageLinks?.medium?.replace(/&edge=curl/i, '') ||
                  info?.imageLinks?.thumbnail?.replace(/&edge=curl/i, '') ||
                  info?.imageLinks?.smallThumbnail
              ) ||
              sample?.coverUrl ||
              '';
            const links = buildLegalBestsellerLinks(title, author);
            const safeSlug = `${title}-${author}`
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '-')
              .replace(/^-|-$/g, '')
              .slice(0, 52);
            const book: BestsellerBook = {
              id: cleanId,
              slug: safeSlug || 'bestseller',
              title,
              author,
              category,
              year,
              description,
              coverUrl,
              pageCount:
                typeof info?.pageCount === 'number' && info.pageCount > 10
                  ? info.pageCount
                  : undefined,
              rating:
                typeof info?.averageRating === 'number' && info.averageRating > 0
                  ? Number(info.averageRating.toFixed(1))
                  : undefined,
              ratingsCount: info?.ratingsCount,
              previewAudioUrl: sample?.previewAudioUrl,
              previewWebUrl:
                sanitizeSafeExternalUrl(info?.previewLink || info?.infoLink) ||
                sample?.previewWebUrl,
              previewSourceLabel: sample?.previewAudioUrl
                ? 'Official Publisher Audio Sample'
                : 'Official Google Books Preview',
              ...links,
              summaryMinutes: 10,
              summaryIdeas: buildGenericOriginalSummaryIdeas(title, author, category, description),
              metadataSource: 'google-books',
            };
            void redisSetJson(cacheKey, book, REDIS_CACHE_TTL_SECONDS).catch(() => {});
            return book;
          }
        }
      } catch {
        // ignore upstream lookup failures
      }
    }
  }

  if (cleanId.startsWith('ol-')) {
    const workId = cleanId.slice(3);
    if (/^OL[0-9A-Za-z]+W$/.test(workId)) {
      try {
        const res = await fetch(`https://openlibrary.org/works/${workId}.json`, {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(3000),
        });
        if (res.ok) {
          const doc = (await res.json()) as {
            title?: string;
            description?: string | { value?: string };
            covers?: number[];
            subjects?: string[];
          };
          const title = cleanText(doc.title ?? '', 120);
          if (title) {
            const author = 'Featured Author';
            const category = cleanText(doc.subjects?.[0] ?? 'Bestseller', 40) || 'Bestseller';
            const rawDesc =
              typeof doc.description === 'string'
                ? doc.description
                : doc.description?.value ?? '';
            const description =
              cleanText(rawDesc, 380) ||
              `${title}. Official preview, library borrowing, and legal audiobook links.`;
            const sample = await fetchOfficialAudiobookPreview(title, '', 2200);
            const coverId = doc.covers?.find((c) => c > 0);
            const coverUrl = coverId
              ? `https://covers.openlibrary.org/b/id/${coverId}-L.jpg`
              : sample?.coverUrl || '';
            const links = buildLegalBestsellerLinks(title, author);
            const safeSlug = title
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '-')
              .replace(/^-|-$/g, '')
              .slice(0, 52);
            const book: BestsellerBook = {
              id: cleanId,
              slug: safeSlug || 'bestseller',
              title,
              author,
              category,
              year: 2020,
              description,
              coverUrl,
              previewAudioUrl: sample?.previewAudioUrl,
              previewWebUrl:
                sample?.previewWebUrl || `https://openlibrary.org/works/${workId}`,
              previewSourceLabel: sample?.previewAudioUrl
                ? 'Official Publisher Audio Sample'
                : 'Open Library Official Entry',
              ...links,
              summaryMinutes: 10,
              summaryIdeas: buildGenericOriginalSummaryIdeas(title, author, category, description),
              metadataSource: 'open-library',
            };
            void redisSetJson(cacheKey, book, REDIS_CACHE_TTL_SECONDS).catch(() => {});
            return book;
          }
        }
      } catch {
        // ignore upstream lookup failures
      }
    }
  }

  return null;
}

function buildGenericOriginalSummaryIdeas(
  title: string,
  author: string,
  category: string,
  description: string
): BestsellerSummaryIdea[] {
  const cleanDesc = description || `${title} by ${author} explores key themes in ${category}.`;
  return [
    {
      index: 1,
      title: 'Core Premise & Reader Lens',
      readMinutes: 2,
      body: `${cleanDesc} Reading with a clear personal question in mind helps turn broad concepts into practical takeaways you can test immediately.`,
      keyTakeaway: `Approach ${title} with one real-world challenge you want to clarify.`,
    },
    {
      index: 2,
      title: 'Context & Author Perspective',
      readMinutes: 2,
      body: `${author} writes within the broader ${category} tradition, combining lived examples with structured principles. Comparing the book’s ideas against your own daily environment reveals which principles transfer best.`,
      keyTakeaway: 'Separate timeless principles from context-specific anecdotes.',
    },
    {
      index: 3,
      title: 'Turning Concepts Into Weekly Habits',
      readMinutes: 2,
      body: 'Most readers forget ninety percent of a book within a month unless they translate insights into one small recurring experiment. Pick a single idea and practice it for seven days.',
      keyTakeaway: 'One applied habit beats ten highlighted chapters.',
    },
    {
      index: 4,
      title: 'Questions for Discussion & Reflection',
      readMinutes: 2,
      body: `After sampling the official preview or borrowing ${title} via your public library card, summarize the strongest argument in three sentences and note one point you would challenge.`,
      keyTakeaway: 'Active reflection locks in lasting comprehension.',
    },
    {
      index: 5,
      title: 'Legal Full-Book Next Steps',
      readMinutes: 2,
      body: `Because ${title} is a copyrighted title, ANIBEATS does not host the full audiobook. Use Borrow with Library Card (Libby / OverDrive / Hoopla) or open Audible, Spotify, or Kobo to support ${author} legally.`,
      keyTakeaway: 'Support authors legally through library borrowing or official audiobook platforms.',
    },
  ];
}

/**
 * Searches curated 20 bestsellers first, then enriches with Google Books + official preview
 * for other copyrighted modern bestsellers (cached 24h in Redis).
 */
export async function searchBestsellers(query: string): Promise<BestsellerBook[]> {
  const cleanQuery = String(query ?? '').trim().replace(/\s+/g, ' ').slice(0, 100);
  if (cleanQuery.length < 2) return [];

  const normKey = cleanQuery.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 64);
  const cacheKey = `${CACHE_PREFIX_BESTSELLER_SEARCH}${normKey}`;
  const cached = await redisGetJson<BestsellerBook[]>(cacheKey);
  if (Array.isArray(cached)) {
    return cached;
  }

  return withSingleFlight(cacheKey, async () => {
    const trending = await getTrendingBestsellers();
    const tokens = cleanQuery
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length >= 2);

    const curatedMatches = trending.filter((book) => {
      const hay = `${book.title} ${book.author} ${book.category}`.toLowerCase();
      return (
        hay.includes(cleanQuery.toLowerCase()) ||
        (tokens.length > 0 && tokens.every((tok) => hay.includes(tok)))
      );
    });

    if (curatedMatches.length >= 3) {
      void redisSetJson(cacheKey, curatedMatches, REDIS_CACHE_TTL_SECONDS).catch(() => {});
      return curatedMatches;
    }

    // Also query Google Books API, falling back to Open Library Search API if Google Books rate-limits
    const externalMatches: BestsellerBook[] = [];
    const existingTitles = new Set(curatedMatches.map((b) => b.title.toLowerCase()));
    try {
      const url = `${GOOGLE_BOOKS_API}?q=${encodeURIComponent(cleanQuery)}&maxResults=4&printType=books&orderBy=relevance`;
      const res = await fetch(url, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(3000),
      });
      if (res.ok) {
        const json = (await res.json()) as {
          items?: Array<{
            id?: string;
            volumeInfo?: {
              title?: string;
              authors?: string[];
              categories?: string[];
              publishedDate?: string;
              description?: string;
              pageCount?: number;
              averageRating?: number;
              ratingsCount?: number;
              previewLink?: string;
              infoLink?: string;
              imageLinks?: { thumbnail?: string; smallThumbnail?: string };
            };
          }>;
        };
        const topItems = (json.items ?? []).slice(0, 3);
        const enrichedExtras = await Promise.all(
          topItems.map(async (item): Promise<BestsellerBook | null> => {
            const info = item.volumeInfo;
            const title = cleanText(info?.title ?? '', 120);
            const author = cleanText(info?.authors?.[0] ?? 'Unknown Author', 90);
            if (!title || existingTitles.has(title.toLowerCase())) return null;
            existingTitles.add(title.toLowerCase());

            const category = cleanText(info?.categories?.[0] ?? 'Bestseller', 40) || 'Bestseller';
            const yearMatch = String(info?.publishedDate ?? '').match(/\d{4}/);
            const year = yearMatch ? Number(yearMatch[0]) : 2020;
            const description =
              cleanText(info?.description ?? '', 380) ||
              `${title} by ${author}. Official preview, library borrowing, and legal audiobook links.`;
            const sample = await fetchOfficialAudiobookPreview(title, author, 2200);
            const coverUrl =
              sanitizeSafeExternalUrl(
                info?.imageLinks?.thumbnail?.replace(/&edge=curl/i, '') ||
                  info?.imageLinks?.smallThumbnail
              ) ||
              sample?.coverUrl ||
              '';
            const links = buildLegalBestsellerLinks(title, author);
            const safeSlug = `${title}-${author}`
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '-')
              .replace(/^-|-$/g, '')
              .slice(0, 52);

            return {
              id: `gb-${item.id || safeSlug}`,
              slug: safeSlug || 'bestseller',
              title,
              author,
              category,
              year,
              description,
              coverUrl,
              pageCount:
                typeof info?.pageCount === 'number' && info.pageCount > 10
                  ? info.pageCount
                  : undefined,
              rating:
                typeof info?.averageRating === 'number' && info.averageRating > 0
                  ? Number(info.averageRating.toFixed(1))
                  : undefined,
              ratingsCount: info?.ratingsCount,
              previewAudioUrl: sample?.previewAudioUrl,
              previewWebUrl:
                sanitizeSafeExternalUrl(info?.previewLink || info?.infoLink) ||
                sample?.previewWebUrl,
              previewSourceLabel: sample?.previewAudioUrl
                ? 'Official Publisher Audio Sample'
                : 'Official Google Books Preview',
              ...links,
              summaryMinutes: 10,
              summaryIdeas: buildGenericOriginalSummaryIdeas(title, author, category, description),
              metadataSource: 'google-books',
            };
          })
        );
        for (const extra of enrichedExtras) {
          if (extra) {
            externalMatches.push(extra);
            void redisSetJson(
              `${CACHE_PREFIX_BESTSELLER_BY_ID}${extra.id}`,
              extra,
              REDIS_CACHE_TTL_SECONDS
            ).catch(() => {});
          }
        }
      }
    } catch {
      // fall through to Open Library fallback
    }

    if (externalMatches.length === 0) {
      try {
        const olUrl = `${OPEN_LIBRARY_SEARCH_API}?q=${encodeURIComponent(cleanQuery)}&limit=3&fields=key,title,author_name,first_publish_year,cover_i,number_of_pages_median,ratings_average,ratings_count,subject`;
        const olRes = await fetch(olUrl, {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(3200),
        });
        if (olRes.ok) {
          const olJson = (await olRes.json()) as {
            docs?: Array<{
              key?: string;
              title?: string;
              author_name?: string[];
              first_publish_year?: number;
              cover_i?: number;
              number_of_pages_median?: number;
              ratings_average?: number;
              ratings_count?: number;
              subject?: string[];
            }>;
          };
          const docs = (olJson.docs ?? []).slice(0, 3);
          const olExtras = await Promise.all(
            docs.map(async (doc): Promise<BestsellerBook | null> => {
              const title = cleanText(doc.title ?? '', 120);
              const author = cleanText(doc.author_name?.[0] ?? 'Unknown Author', 90);
              if (!title || existingTitles.has(title.toLowerCase())) return null;
              existingTitles.add(title.toLowerCase());

              const workKey = String(doc.key ?? '').replace('/works/', '');
              const category = cleanText(doc.subject?.[0] ?? 'Bestseller', 40) || 'Bestseller';
              const year =
                typeof doc.first_publish_year === 'number' && doc.first_publish_year > 1800
                  ? doc.first_publish_year
                  : 2020;
              const description = `${title} by ${author}. Official publisher sample, library borrowing, and legal audiobook links.`;
              const sample = await fetchOfficialAudiobookPreview(title, author, 2200);
              const coverUrl =
                (doc.cover_i ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg` : '') ||
                sample?.coverUrl ||
                '';
              const links = buildLegalBestsellerLinks(title, author);
              const safeSlug = `${title}-${author}`
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '-')
                .replace(/^-|-$/g, '')
                .slice(0, 52);

              return {
                id: workKey ? `ol-${workKey}` : `ol-${safeSlug}`,
                slug: safeSlug || 'bestseller',
                title,
                author,
                category,
                year,
                description,
                coverUrl,
                pageCount:
                  typeof doc.number_of_pages_median === 'number' && doc.number_of_pages_median > 10
                    ? Math.round(doc.number_of_pages_median)
                    : undefined,
                rating:
                  typeof doc.ratings_average === 'number' && doc.ratings_average > 0
                    ? Number(doc.ratings_average.toFixed(1))
                    : undefined,
                ratingsCount: doc.ratings_count,
                previewAudioUrl: sample?.previewAudioUrl,
                previewWebUrl:
                  sample?.previewWebUrl ||
                  (workKey ? `https://openlibrary.org/works/${workKey}` : undefined),
                previewSourceLabel: sample?.previewAudioUrl
                  ? 'Official Publisher Audio Sample (Apple Books / iTunes)'
                  : 'Open Library Preview',
                ...links,
                summaryMinutes: 10,
                summaryIdeas: buildGenericOriginalSummaryIdeas(title, author, category, description),
                metadataSource: 'open-library',
              };
            })
          );
          for (const extra of olExtras) {
            if (extra) {
              externalMatches.push(extra);
              void redisSetJson(
                `${CACHE_PREFIX_BESTSELLER_BY_ID}${extra.id}`,
                extra,
                REDIS_CACHE_TTL_SECONDS
              ).catch(() => {});
            }
          }
        }
      } catch {
        // ignore Open Library search fallback failures
      }
    }

    const merged = [...curatedMatches, ...externalMatches].slice(0, 6);
    if (merged.length > 0) {
      void redisSetJson(cacheKey, merged, REDIS_CACHE_TTL_SECONDS).catch(() => {});
    }
    return merged;
  });
}
