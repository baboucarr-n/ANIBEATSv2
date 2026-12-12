export interface BeatieReply {
  explanation: string;
  example: string;
  tip: string;
  memoryTrick: string;
  quiz: string;
}

export const STUDY_CHAT_EMOJIS = [
  '🐝',
  '📚',
  '✏️',
  '🧠',
  '☕',
  '🌧️',
  '💡',
  '✅',
  '📝',
  '🎧',
  '🔥',
  '❤️',
  '💙',
  '🙌',
  '💪',
  '✨',
] as const;

export const BEATIE_ROOM_UPDATES = [
  "Musa is SUPER focused right now, don't disturb him, beast mode ON",
  'Aisha just vibed 3 songs in a row, she has taste',
  'Okay who yeeted 5 songs? Be nice lol',
  'Break time! Everyone drink water',
  'You got this, 10 more mins of focus!',
] as const;

export const BEATIE_YEET_WARNING = 'Easy with the YEET button, let people live';

export function generateBeatieReply(rawQuestion: string, currentTopic: string): BeatieReply {
  const cleaned = rawQuestion.replace(/@beatie\b/gi, '').trim();
  const q = `${cleaned} ${cleaned.length < 4 ? currentTopic : ''}`.toLowerCase();
  const topicLower = currentTopic.trim().toLowerCase();

  // Biology & Photosynthesis
  if (q.includes('photosynthesis') || q.includes('chlorophyll') || q.includes('chloroplast')) {
    return {
      explanation:
        '1. Leaves catch sunlight inside green chloroplasts.\n2. Roots send water up, and tiny pores breathe in CO2.\n3. Plants bake that into sugar fuel and release oxygen!',
      example: 'Example: A sunny basil plant turns light + water + CO2 into glucose to grow new leaves.',
      tip: 'Tip: Keep the recipe to 4 words: Sun + Water + CO2 -> Sugar + O2.',
      memoryTrick: 'Memory trick: "Photo = Light, Synthesis = Making" -> making food from light!',
      quiz: 'Quick check: What gas do plants take in from the air?',
    };
  }
  if (q.includes('mitochondria')) {
    return {
      explanation:
        '1. Mitochondria are tiny cell kitchens that burn sugar with oxygen.\n2. They turn food energy into ATP, the fuel your cells spend.\n3. Active cells like muscles pack extra mitochondria!',
      example: 'Example: When you sprint, leg muscle mitochondria crank out ATP nonstop.',
      tip: 'Tip: Pair "ATP = Cellular Battery" so respiration never mixes up with photosynthesis.',
      memoryTrick: 'Memory trick: "Mighty Mito makes ATP!"',
      quiz: 'Quick check: What 3-letter energy molecule do mitochondria produce?',
    };
  }
  if (q.includes('osmosis') || q.includes('diffusion')) {
    return {
      explanation:
        '1. Water slips through a thin cell membrane on its own.\n2. It flows from watery areas toward saltier or crowded spots.\n3. Both sides balance out without the cell spending energy.',
      example: 'Example: Raisins swell up in plain water because water rushes inside where sugars sit.',
      tip: 'Tip: Always ask "Which side has more dissolved stuff?" — water walks there.',
      memoryTrick: 'Memory trick: "Water follows solute" — salt invites water over!',
      quiz: 'Quick check: Does osmosis move water or salt across a semi-permeable membrane?',
    };
  }
  if (q.includes('dna') || q.includes('mitosis') || q.includes('cell') || q.includes('biology') || (!cleaned && topicLower.includes('bio'))) {
    return {
      explanation:
        '1. Cells are tiny living workshops running every body task.\n2. DNA sits inside as the master instruction book.\n3. Cells read DNA to build proteins and repair tissues.',
      example: 'Example: Skin cells copy their DNA and split to heal a paper cut.',
      tip: 'Tip: Draw a tiny 3-step cell sketch from memory instead of re-reading pages.',
      memoryTrick: 'Memory trick: "DNA = Blueprint, Proteins = Builders."',
      quiz: 'Quick check: Which molecule carries genetic instructions inside almost all cells?',
    };
  }

  // Calculus
  if (q.includes('integral') || q.includes('antiderivative')) {
    return {
      explanation:
        '1. Integrals slice the space under a curve into tiny strips.\n2. Adding all those thin strips gives the total area or amount.\n3. It works as the exact reverse of a derivative!',
      example: 'Example: Integrating your speed over 2 hours gives total distance traveled.',
      tip: 'Tip: For x^n, raise the power by 1 and divide by the new power (always + C!).',
      memoryTrick: 'Memory trick: "Integral = Sum-up" (the S-shaped sign literally stands for Sum!).',
      quiz: 'Quick check: What is the indefinite integral of 2x?',
    };
  }
  if (q.includes('limit') && (q.includes('calc') || topicLower.includes('calc') || q.includes('approach') || q.includes('x'))) {
    return {
      explanation:
        '1. A limit watches where y is heading as x creeps near a target.\n2. Even if there is a tiny hole at that x, the trend still exists.\n3. Both left and right paths must agree on the same y.',
      example: 'Example: As x gets close to 2 in (x^2 - 4)/(x - 2), y heads straight to 4.',
      tip: 'Tip: Plug the number in first — only factor or cancel if you get 0/0.',
      memoryTrick: 'Memory trick: "Limits care about the neighborhood, not the house itself."',
      quiz: 'Quick check: If a curve approaches y = 5 from both left and right, what is its limit?',
    };
  }
  if (
    q.includes('calculus') ||
    q.includes('derivative') ||
    q.includes('chain rule') ||
    q.includes('slope') ||
    q.includes('differentiate') ||
    topicLower.includes('calc')
  ) {
    return {
      explanation:
        '1. Calculus tracks change at a single frozen instant.\n2. A derivative gives the exact slope or speed right now.\n3. An integral adds tiny instant changes back into a total.',
      example: 'Example: On y = x^2, at x = 3 the derivative 2x says the slope is 6.',
      tip: 'Tip: Power rule: drop the exponent in front and subtract 1 -> n*x^(n-1).',
      memoryTrick: 'Memory trick: "Derivative = Speedometer, Integral = Odometer."',
      quiz: 'Quick check: What is the derivative of x^3?',
    };
  }

  // Chemistry
  if (q.includes('covalent') || q.includes('ionic') || q.includes('bond')) {
    return {
      explanation:
        '1. Atoms bond so their outer electron shell feels full and stable.\n2. Covalent bonds share electrons between atoms.\n3. Ionic bonds transfer electrons, creating + and - attraction.',
      example: 'Example: Water (H2O) shares electrons covalently; salt (NaCl) transfers them ionically.',
      tip: 'Tip: Nonmetal + Nonmetal = Covalent; Metal + Nonmetal = Ionic.',
      memoryTrick: 'Memory trick: "Co-valent = Co-workers sharing; Ionic = I own it now!"',
      quiz: 'Quick check: In table salt (NaCl), do Na and Cl share electrons or transfer them?',
    };
  }
  if (q.includes('ph') || q.includes('acid') || q.includes('base')) {
    return {
      explanation:
        '1. The pH scale runs from 0 to 14 to measure H+ ions in water.\n2. Numbers below 7 are acids; 7 itself is pure neutral.\n3. Numbers above 7 are bases.',
      example: 'Example: Lemon juice sits around pH 2 (acid), while baking soda is near pH 9 (base).',
      tip: 'Tip: Check 7 first as your midpoint before deciding acid vs. base.',
      memoryTrick: 'Memory trick: "A comes before B -> Acids < 7, Bases > 7."',
      quiz: 'Quick check: Is a solution with pH 3 acidic, neutral, or basic?',
    };
  }
  if (
    q.includes('chemistry') ||
    q.includes('atom') ||
    q.includes('molecule') ||
    q.includes('mole') ||
    q.includes('periodic') ||
    topicLower.includes('chem')
  ) {
    return {
      explanation:
        '1. Every substance is built from atoms swapping outer electrons.\n2. Reactions rearrange those atoms into fresh molecules.\n3. Total atoms stay equal on both sides of the arrow!',
      example: 'Example: 2 H2 + O2 -> 2 H2O keeps 4 hydrogens and 2 oxygens on each side.',
      tip: 'Tip: Balance lone H2 or O2 molecules dead last so numbers stay clean.',
      memoryTrick: 'Memory trick: "Same Lego bricks, brand-new castle."',
      quiz: 'Quick check: Which negatively charged particle orbits outside an atom’s nucleus?',
    };
  }

  // History
  if (q.includes('industrial') || q.includes('revolution')) {
    return {
      explanation:
        '1. Work moved from hand tools at home into steam-powered factories.\n2. Coal, iron, and railways connected towns faster than ever.\n3. People flocked to cities as goods became cheap and rapid.',
      example: 'Example: Spinning jennies let one textile worker weave dozens of threads at once.',
      tip: 'Tip: Anchor your notes around 3 pillars: Steam, Textiles, and Railways.',
      memoryTrick: 'Memory trick: "STR = Steam, Tracks, Rapid cities."',
      quiz: 'Quick check: Which country did the Industrial Revolution first take off in during the 1700s?',
    };
  }
  if (
    q.includes('history') ||
    q.includes('ww1') ||
    q.includes('ww2') ||
    q.includes('renaissance') ||
    q.includes('empire') ||
    q.includes('treaty') ||
    q.includes('cold war') ||
    topicLower.includes('hist')
  ) {
    return {
      explanation:
        '1. History is people reacting to pressure, trade, and big ideas.\n2. Every turning point starts with an earlier cause.\n3. Seeing motives makes dates stick without forcing them.',
      example: 'Example: Printing presses spread new ideas fast, sparking both science and reform.',
      tip: 'Tip: Turn any chapter into a 3-box chain: Cause -> Turning Point -> Impact.',
      memoryTrick: 'Memory trick: "CTI: Cause, Turn, Impact — tell it like movie drama!"',
      quiz: 'Quick check: Why is knowing the cause of an event more helpful than memorizing just its year?',
    };
  }

  // Physics
  if (
    q.includes('physics') ||
    q.includes('newton') ||
    q.includes('gravity') ||
    q.includes('force') ||
    q.includes('velocity') ||
    q.includes('energy') ||
    topicLower.includes('phys')
  ) {
    return {
      explanation:
        '1. Forces are pushes or pulls trying to change how things move.\n2. Bigger force speeds things up; heavier mass resists change.\n3. Energy never vanishes—it only changes form!',
      example: 'Example: A rolling skateboard slows down because friction pushes against its motion.',
      tip: 'Tip: Draw force arrows on your object before picking any formula.',
      memoryTrick: 'Memory trick: "F = ma -> Force Moves Anything!"',
      quiz: 'Quick check: If net force on a moving object is zero, does its speed change?',
    };
  }

  // Linear Algebra / Algorithms
  if (q.includes('matrix') || q.includes('vector') || q.includes('eigen') || topicLower.includes('algebra')) {
    return {
      explanation:
        '1. A vector is an arrow with both direction and length.\n2. A matrix is a number grid that stretches or rotates vectors.\n3. Eigenvectors keep pointing along their original line!',
      example: 'Example: Multiplying (1, 0) by a rotation matrix turns the arrow 90 degrees to (0, 1).',
      tip: 'Tip: For A * B, match inner dimensions: (m x n) * (n x p) -> (m x p).',
      memoryTrick: 'Memory trick: "Row dives into Column" when multiplying matrices.',
      quiz: 'Quick check: What two things does a vector always have?',
    };
  }

  if (q.includes('algorithm') || q.includes('big o') || q.includes('binary search') || topicLower.includes('algo')) {
    return {
      explanation:
        '1. An algorithm is a clear step-by-step recipe to solve a problem.\n2. Big-O checks how fast steps grow when input gets huge.\n3. Cutting work in half beats checking one-by-one!',
      example: 'Example: Guessing a number from 1-100 by halving takes at most 7 tries (O(log n)).',
      tip: 'Tip: Spot nested loops early—two loops over n usually scream O(n^2).',
      memoryTrick: 'Memory trick: "Binary Search = Opening a dictionary right in the middle."',
      quiz: 'Quick check: What must be true about a list before Binary Search works on it?',
    };
  }

  // Friendly General Study Buddy Fallback
  const rawLabel = cleaned ? cleaned.slice(0, 48) : currentTopic.trim() || 'your notes';
  return {
    explanation: `1. Start with the plain-English meaning of ${rawLabel}.\n2. Connect how it works in 1 real situation.\n3. Test yourself once without peeking at your notes!`,
    example: `Example: Summarize ${rawLabel} like you're texting a friend in 1 sentence.`,
    tip: `Tip: Teach ${rawLabel} out loud for 20 seconds—any pause marks what to review.`,
    memoryTrick: 'Memory trick: Link the weirdest keyword to a funny mental picture.',
    quiz: `Quick check: What is the #1 key idea you want locked in from ${rawLabel} right now?`,
  };
}
