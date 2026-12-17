export type CEFRLevel = 'A0' | 'A1' | 'A2' | 'B1' | 'B2' | 'C1' | 'C2' | 'unsure';

export type AppSection =
  | 'dashboard'
  | 'pronunciation'
  | 'grammar'
  | 'conversation'
  | 'vocabulary'
  | 'course'
  | 'mistakes'
  | 'adventure'
  | 'progress';

export type PronunciationDifficulty =
  | 'sounds'
  | 'words'
  | 'sentences'
  | 'paragraphs'
  | 'spontaneous';

export type MistakeCategory =
  | 'Grammar'
  | 'Vocabulary'
  | 'Pronunciation'
  | 'Word order'
  | 'Spelling'
  | 'Listening comprehension';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  level: CEFRLevel;
  primaryGoal: string;
  explanationLanguage: string;
  dailyTargetMinutes: number;
  currentCourseTopics?: string;
  preferredAccent: string;
  onboardingComplete: boolean;
  xp: number;
  streak: number;
  lastPracticeDate?: string;
  totalPracticeMinutes: number;
  weeklyMinutes: number[];
  pronunciationScores: number[];
  conversationsCompleted: number;
  listeningScoreSum: number;
  listeningAttempts: number;
  unlockedCities: string[];
  earnedBadges: string[];
  dailyMissionDate?: string;
  dailyMissionStepsDone?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CourseVocabItem {
  german: string;
  english: string;
  article: string;
  plural: string;
  partOfSpeech: string;
  example: string;
}

export interface CourseGrammarRule {
  title: string;
  fromCourse: string;
  herrOttoExplanation: string;
}

export interface CourseSentence {
  german: string;
  english: string;
}

export interface CourseConjugation {
  infinitive: string;
  meaning: string;
  forms: string;
}

export interface CoursePronunciationItem {
  phrase: string;
  focusSound: string;
  tip: string;
}

export interface CourseLesson {
  id: string;
  userId: string;
  title: string;
  sourceType: 'pdf' | 'image' | 'text' | 'notes';
  sourceLabel: string;
  rawExcerpt?: string;
  explanation?: string;
  aiNotes?: string;
  vocabulary?: CourseVocabItem[];
  grammarRules?: CourseGrammarRule[];
  exampleSentences?: CourseSentence[];
  verbConjugations?: CourseConjugation[];
  importantExpressions?: string[];
  commonMistakes?: string[];
  pronunciationChallenges?: CoursePronunciationItem[];
  completedSections?: string[];
  assessmentScore?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface VocabCard {
  id: string;
  userId: string;
  german: string;
  english: string;
  article?: string;
  plural?: string;
  partOfSpeech: string;
  category: string;
  example?: string;
  exampleTranslation?: string;
  lessonId?: string;
  intervalDays: number;
  repetitions: number;
  easeFactor: number;
  nextReviewAt: number;
  correctCount: number;
  incorrectCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MistakeRecord {
  id: string;
  userId: string;
  category: MistakeCategory;
  topic: string;
  prompt: string;
  userAnswer?: string;
  expectedAnswer: string;
  explanation: string;
  frequency: number;
  successfulCorrections: number;
  masteryLevel: number;
  intervalDays: number;
  nextReviewAt: number;
  lastOccurrenceAt: number;
  lastRevisionAt: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PronunciationDimensions {
  consonantArticulation: string;
  vowelArticulation: string;
  syllableClarity: string;
  wordStress: string;
  sentenceRhythm: string;
  intonation: string;
  speakingPace: string;
  overallIntelligibility: string;
}

export interface PronunciationAttempt {
  id: string;
  userId: string;
  targetText: string;
  recognizedText: string;
  difficulty: PronunciationDifficulty;
  intelligibilityScore: number;
  confidence: 'high' | 'medium' | 'low';
  uncertaintyNote?: string;
  understoodCorrectly?: string;
  likelyIssues?: string[];
  explanation?: string;
  articulationTip?: string;
  suggestedExercise?: string;
  herrOttoEncouragement?: string;
  dimensions?: PronunciationDimensions;
  createdAt?: unknown;
}

export interface GrammarProgress {
  id: string;
  userId: string;
  topicId: string;
  topicTitle: string;
  masteryScore: number;
  exercisesCompleted: number;
  correctStreak: number;
  discoveryCompleted: boolean;
  updatedAt?: unknown;
}

export interface ConversationRecord {
  id: string;
  userId: string;
  scenario: string;
  mode: 'practice' | 'immersion';
  level: string;
  turnsCount: number;
  vocabularyLearned?: string[];
  grammarMistakes?: string[];
  recommendations?: string[];
  createdAt?: unknown;
}

export interface DailyMissionStep {
  id: string;
  module: 'pronunciation' | 'grammar' | 'vocabulary' | 'conversation' | 'course' | 'mistakes';
  title: string;
  reason: string;
  xpReward: number;
}

export interface DailyMission {
  greeting: string;
  missionTitle: string;
  steps: DailyMissionStep[];
}
