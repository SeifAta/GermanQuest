import { PronunciationDifficulty } from '../types';

export interface GrammarTopicMeta {
  id: string;
  title: string;
  germanTitle: string;
  cefr: string;
  summary: string;
}

export const GRAMMAR_TOPICS: GrammarTopicMeta[] = [
  { id: 'articles', title: 'Articles: der, die, das', germanTitle: 'Bestimmte & unbestimmte Artikel', cefr: 'A1', summary: 'Grammatical gender patterns and definite/indefinite forms.' },
  { id: 'nominativ', title: 'Nominativ', germanTitle: 'Der Nominativ', cefr: 'A1', summary: 'The subject case and predicate nouns after sein / werden.' },
  { id: 'akkusativ', title: 'Akkusativ', germanTitle: 'Der Akkusativ', cefr: 'A1', summary: 'Direct objects and why only masculine articles shift.' },
  { id: 'dativ', title: 'Dativ', germanTitle: 'Der Dativ', cefr: 'A2', summary: 'Indirect objects, recipient marking, and dative plural -n.' },
  { id: 'genitiv', title: 'Genitiv', germanTitle: 'Der Genitiv', cefr: 'B1', summary: 'Possession and formal prepositions like wegen and während.' },
  { id: 'personal-pronouns', title: 'Personal pronouns', germanTitle: 'Personalpronomen', cefr: 'A1', summary: 'ich, du, Sie, er/sie/es across Nominativ, Akkusativ, Dativ.' },
  { id: 'possessive-pronouns', title: 'Possessive pronouns', germanTitle: 'Possessivartikel', cefr: 'A1', summary: 'mein, dein, sein, ihr endings matching noun gender and case.' },
  { id: 'verb-conjugation', title: 'Verb conjugation', germanTitle: 'Verbkonjugation im Präsens', cefr: 'A1', summary: 'Regular stems, vowel-changing verbs, and sein/haben.' },
  { id: 'modal-verbs', title: 'Modal verbs', germanTitle: 'Modalverben', cefr: 'A1', summary: 'können, müssen, möchten, dürfen + Satzklammer infinitive placement.' },
  { id: 'separable-verbs', title: 'Separable verbs', germanTitle: 'Trennbare Verben', cefr: 'A1', summary: 'Prefix splitting (an-, auf-, ein-, mit-) to the end of main clauses.' },
  { id: 'sentence-structure', title: 'Sentence structure', germanTitle: 'Satzbau & Verbklammer', cefr: 'A2', summary: 'Main clause brackets and subordinate clause verb-final order.' },
  { id: 'word-order', title: 'Word order', germanTitle: 'Wortstellung (V2 & TeKaMoLo)', cefr: 'A2', summary: 'Keeping the finite verb in position 2 and temporal-causal-modal-local flow.' },
  { id: 'prepositions', title: 'Prepositions', germanTitle: 'Präpositionen & Wechselpräpositionen', cefr: 'A2', summary: 'Fixed case prepositions and two-way location vs direction.' },
  { id: 'plural-formation', title: 'Plural formation', germanTitle: 'Pluralbildung', cefr: 'A1', summary: 'The 5 German plural endings (-e, -er, -en, -s, umlaut shifts).' },
  { id: 'adjective-endings', title: 'Adjective endings', germanTitle: 'Adjektivdeklination', cefr: 'B1', summary: 'Weak, mixed, and strong endings before nouns.' },
  { id: 'negation', title: 'Negation', germanTitle: 'Negation mit nicht & kein', cefr: 'A1', summary: 'Choosing kein for nouns vs nicht for verbs and adjectives.' },
  { id: 'question-formation', title: 'Question formation', germanTitle: 'W-Fragen & Ja/Nein-Fragen', cefr: 'A1', summary: 'Verb-first yes/no questions and W-question inversion.' },
];

export interface PronunciationPromptItem {
  id: string;
  difficulty: PronunciationDifficulty;
  text: string;
  english: string;
  focus: string;
}

export const PRONUNCIATION_PROMPTS: PronunciationPromptItem[] = [
  { id: 'p-sound-1', difficulty: 'sounds', text: 'ich · mich · echt · Küche', english: 'Ich-Laut ([ç] after front vowels)', focus: 'Ich-Laut vs Ach-Laut' },
  { id: 'p-sound-2', difficulty: 'sounds', text: 'Bach · Buch · auch · Nacht', english: 'Ach-Laut ([x] after a, o, u, au)', focus: 'Ich-Laut vs Ach-Laut' },
  { id: 'p-sound-3', difficulty: 'sounds', text: 'schön · zwölf · Brüder · Käse', english: 'Rounded front umlauts ö, ü and ä', focus: 'Umlauts: ä, ö, ü' },
  { id: 'p-sound-4', difficulty: 'sounds', text: 'Wasser · Vater · vier · Wein', english: 'German W ([v]) vs V ([f]) contrast', focus: 'W versus V' },
  { id: 'p-word-1', difficulty: 'words', text: 'Entschuldigung', english: 'Excuse me / Pardon', focus: 'Word stress on -schul- & -ung clarity' },
  { id: 'p-word-2', difficulty: 'words', text: 'Freundlichkeit', english: 'Friendliness', focus: 'eu diphthong & final consonant devoicing' },
  { id: 'p-word-3', difficulty: 'words', text: 'Bahnhofstraße', english: 'Station Street', focus: 'Long vowel in Bahn- & sharp ß' },
  { id: 'p-sent-1', difficulty: 'sentences', text: 'Ich möchte einen Kaffee.', english: 'I would like a coffee.', focus: 'Ich-Laut (ich), ö in möchte, sentence stress' },
  { id: 'p-sent-2', difficulty: 'sentences', text: 'Fährt der Zug pünktlich nach München?', english: 'Does the train leave on time for Munich?', focus: 'Umlauts ä/ü, German R, rising question intonation' },
  { id: 'p-sent-3', difficulty: 'sentences', text: 'Wir treffen uns morgen um vier Uhr am Rathaus.', english: 'We are meeting tomorrow at four at the town hall.', focus: 'W vs V, final devoicing, rhythm' },
  { id: 'p-para-1', difficulty: 'paragraphs', text: 'Guten Morgen! Ich wohne seit drei Monaten in Hamburg und lerne jeden Tag ein bisschen Deutsch. Besonders die Aussprache von ö und ü übe ich gern am Morgen.', english: 'Good morning! I have lived in Hamburg for three months and learn a little German every day. I especially like practicing ö and ü pronunciation in the morning.', focus: 'Paragraph pacing, vowel length, linking' },
  { id: 'p-spont-1', difficulty: 'spontaneous', text: 'Stell dich kurz auf Deutsch vor: Wie heißt du, woher kommst du und was machst du gern?', english: 'Speak freely: Introduce yourself in 2–3 German sentences (name, origin, hobbies).', focus: 'Spontaneous fluency & natural German intonation' },
];

export const CONVERSATION_SCENARIOS = [
  { id: 'restaurant', title: 'Ordering food at a restaurant', germanTitle: 'Im Restaurant bestellen', level: 'A1–B1', role: 'Kellner/Kellnerin in einem Berliner Bistro' },
  { id: 'supermarket', title: 'Buying something at a supermarket', germanTitle: 'Im Supermarkt einkaufen', level: 'A1–A2', role: 'Kassierer/Mitarbeiter bei Rewe' },
  { id: 'intro', title: 'Introducing yourself', germanTitle: 'Sich vorstellen', level: 'A0–A1', role: 'Neuer Sprachpartner im Café' },
  { id: 'colleague', title: 'Meeting a new colleague', germanTitle: 'Einen neuen Kollegen treffen', level: 'A2–B2', role: 'Teamkollege im Büro' },
  { id: 'directions', title: 'Asking for directions', germanTitle: 'Nach dem Weg fragen', level: 'A1–A2', role: 'Passant am Hauptbahnhof' },
  { id: 'doctor', title: 'Visiting a doctor', germanTitle: 'Beim Arzt', level: 'A2–B1', role: 'Hausärztin / Hausarzt' },
  { id: 'appointment', title: 'Booking an appointment', germanTitle: 'Einen Termin vereinbaren', level: 'A1–B1', role: 'Rezeptionistin in einer Praxis' },
  { id: 'university', title: 'University conversations', germanTitle: 'An der Universität', level: 'B1–C1', role: 'Kommilitone / Studienberatung' },
  { id: 'travel', title: 'Traveling in Germany', germanTitle: 'Reisen mit der Bahn', level: 'A2–B1', role: 'Schaffner / Reiseberater' },
  { id: 'social', title: 'Everyday social conversations', germanTitle: 'Alltagsgespräch unter Freunden', level: 'A2–B2', role: 'Nachbarin aus Köln' },
];

export const VOCAB_CATEGORIES = [
  'Everyday life',
  'Food',
  'Family',
  'Education',
  'Work',
  'Travel',
  'Health',
  'Shopping',
  'Time and dates',
  'Emotions',
  'Verbs and actions',
] as const;

export interface StarterVocabSeed {
  german: string;
  english: string;
  article: string;
  plural: string;
  partOfSpeech: string;
  category: string;
  example: string;
  exampleTranslation: string;
}

export const STARTER_VOCAB: StarterVocabSeed[] = [
  { german: 'Schlüssel', english: 'key', article: 'der', plural: 'die Schlüssel', partOfSpeech: 'Noun', category: 'Everyday life', example: 'Wo liegt mein Schlüssel?', exampleTranslation: 'Where is my key?' },
  { german: 'Wohnung', english: 'apartment', article: 'die', plural: 'die Wohnungen', partOfSpeech: 'Noun', category: 'Everyday life', example: 'Unsere Wohnung ist sehr hell.', exampleTranslation: 'Our apartment is very bright.' },
  { german: 'Brot', english: 'bread', article: 'das', plural: 'die Brote', partOfSpeech: 'Noun', category: 'Food', example: 'Ich kaufe frisches Brot beim Bäcker.', exampleTranslation: 'I am buying fresh bread at the bakery.' },
  { german: 'Rechnung', english: 'bill / receipt', article: 'die', plural: 'die Rechnungen', partOfSpeech: 'Noun', category: 'Food', example: 'Die Rechnung, bitte!', exampleTranslation: 'The bill, please!' },
  { german: 'Geschwister', english: 'siblings', article: 'die', plural: 'die Geschwister', partOfSpeech: 'Noun', category: 'Family', example: 'Hast du Geschwister?', exampleTranslation: 'Do you have siblings?' },
  { german: 'Prüfung', english: 'exam', article: 'die', plural: 'die Prüfungen', partOfSpeech: 'Noun', category: 'Education', example: 'Nächste Woche habe ich eine Prüfung.', exampleTranslation: 'Next week I have an exam.' },
  { german: 'Besprechung', english: 'meeting', article: 'die', plural: 'die Besprechungen', partOfSpeech: 'Noun', category: 'Work', example: 'Die Besprechung beginnt um zehn Uhr.', exampleTranslation: 'The meeting begins at ten o’clock.' },
  { german: 'Bahnsteig', english: 'train platform', article: 'der', plural: 'die Bahnsteige', partOfSpeech: 'Noun', category: 'Travel', example: 'Der Zug fährt von Bahnsteig vier ab.', exampleTranslation: 'The train departs from platform four.' },
  { german: 'Kopfschmerzen', english: 'headache', article: 'die', plural: 'die Kopfschmerzen', partOfSpeech: 'Noun', category: 'Health', example: 'Ich habe seit heute Morgen Kopfschmerzen.', exampleTranslation: 'I have had a headache since this morning.' },
  { german: 'Angebot', english: 'special offer', article: 'das', plural: 'die Angebote', partOfSpeech: 'Noun', category: 'Shopping', example: 'Heute sind Äpfel im Angebot.', exampleTranslation: 'Today apples are on sale.' },
  { german: 'übermorgen', english: 'the day after tomorrow', article: '', plural: '', partOfSpeech: 'Adverb', category: 'Time and dates', example: 'Übermorgen fahren wir nach Köln.', exampleTranslation: 'The day after tomorrow we travel to Cologne.' },
  { german: 'zuversichtlich', english: 'confident / optimistic', article: '', plural: '', partOfSpeech: 'Adjective', category: 'Emotions', example: 'Ich bin zuversichtlich, dass es klappt.', exampleTranslation: 'I am confident that it will work out.' },
  { german: 'empfehlen', english: 'to recommend', article: '', plural: '', partOfSpeech: 'Verb', category: 'Verbs and actions', example: 'Was können Sie uns empfehlen?', exampleTranslation: 'What can you recommend to us?' },
  { german: 'verstehen', english: 'to understand', article: '', plural: '', partOfSpeech: 'Verb', category: 'Verbs and actions', example: 'Ich verstehe diesen Satz noch nicht ganz.', exampleTranslation: 'I do not fully understand this sentence yet.' },
];

export interface AdventureCity {
  id: string;
  name: string;
  germanTagline: string;
  focus: string;
  requiredXp: number;
  requiredMilestones: string;
  mapCoords: { x: number; y: number };
  image?: string;
}

export const GERMANY_CITIES: AdventureCity[] = [
  {
    id: 'berlin',
    name: 'Berlin',
    germanTagline: 'Willkommen in Berlin',
    focus: 'Basic introductions, core articles, and everyday vocabulary',
    requiredXp: 0,
    requiredMilestones: 'Starting city — complete onboarding to explore Berlin',
    mapCoords: { x: 69, y: 37 },
    image: '/src/assets/images/berlin_landmark_1797524762195.jpg',
  },
  {
    id: 'hamburg',
    name: 'Hamburg',
    germanTagline: 'Elbe & Alltag',
    focus: 'Food, shopping, and practical everyday conversations',
    requiredXp: 120,
    requiredMilestones: 'Earn 120 XP & complete 1 Conversation or Vocabulary session',
    mapCoords: { x: 46, y: 20 },
  },
  {
    id: 'munich',
    name: 'Munich',
    germanTagline: 'München & Grammatik',
    focus: 'Case system mastery (Akkusativ, Dativ) and verb structure',
    requiredXp: 280,
    requiredMilestones: 'Earn 280 XP & practice 2 Grammar Detective topics',
    mapCoords: { x: 62, y: 78 },
    image: '/src/assets/images/munich_landmark_1797524764479.jpg',
  },
  {
    id: 'cologne',
    name: 'Cologne',
    germanTagline: 'Köln — Klang & Aussprache',
    focus: 'Listening precision and German pronunciation mastery',
    requiredXp: 460,
    requiredMilestones: 'Earn 460 XP & record 5 Pronunciation Lab checks',
    mapCoords: { x: 27, y: 50 },
  },
  {
    id: 'frankfurt',
    name: 'Frankfurt',
    germanTagline: 'Frankfurt am Main',
    focus: 'Work, university, and fluent spontaneous speaking',
    requiredXp: 700,
    requiredMilestones: 'Earn 700 XP & complete Immersion Mode conversations',
    mapCoords: { x: 41, y: 59 },
  },
];

export const BADGE_DEFINITIONS = [
  { id: 'first-voice', title: 'Erste Stimme', desc: 'Completed your first Pronunciation Lab recording' },
  { id: 'grammar-sleuth', title: 'Grammatik-Detektiv', desc: 'Discovered a German grammar rule on your own' },
  { id: 'course-grounded', title: 'Kursprofi', desc: 'Uploaded and structured your personal course notes' },
  { id: 'mistake-fixer', title: 'Fehlerjäger', desc: 'Repaired a recurring mistake in Mistake Hunter' },
  { id: 'dialog-ready', title: 'Gesprächspartner', desc: 'Completed a Conversation Arena scenario' },
  { id: 'streak-3', title: 'Dranbleiber', desc: 'Maintained a 3-day German learning streak' },
];
