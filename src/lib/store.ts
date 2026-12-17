import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  CEFRLevel,
  ConversationRecord,
  CourseLesson,
  GrammarProgress,
  MistakeCategory,
  MistakeRecord,
  PronunciationAttempt,
  UserProfile,
  VocabCard,
} from '../types';
import { STARTER_VOCAB } from '../data/curriculum';

export function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function getTodayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export async function fetchOrCreateUserProfile(
  uid: string,
  displayName: string,
  email: string
): Promise<UserProfile> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const fresh: UserProfile = {
      uid,
      displayName: (displayName || 'German Learner').slice(0, 100),
      email: (email || '').slice(0, 200),
      level: 'A1',
      primaryGoal: 'Speak German confidently in everyday situations',
      explanationLanguage: 'English',
      dailyTargetMinutes: 15,
      currentCourseTopics: '',
      preferredAccent: 'Standard German / Hochdeutsch',
      onboardingComplete: false,
      xp: 0,
      streak: 0,
      lastPracticeDate: '',
      totalPracticeMinutes: 0,
      weeklyMinutes: [0, 0, 0, 0, 0, 0, 0],
      pronunciationScores: [],
      conversationsCompleted: 0,
      listeningScoreSum: 0,
      listeningAttempts: 0,
      unlockedCities: ['berlin'],
      earnedBadges: [],
      dailyMissionDate: '',
      dailyMissionStepsDone: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, fresh);
    const created = await getDoc(ref);
    return created.data() as UserProfile;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function updateOnboardingProfile(
  uid: string,
  payload: {
    level: CEFRLevel;
    primaryGoal: string;
    explanationLanguage: string;
    dailyTargetMinutes: number;
    currentCourseTopics: string;
    preferredAccent: string;
    onboardingComplete: boolean;
  }
) {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      level: payload.level,
      primaryGoal: payload.primaryGoal.slice(0, 200),
      explanationLanguage: payload.explanationLanguage.slice(0, 40),
      dailyTargetMinutes: Math.max(5, Math.min(180, Math.round(payload.dailyTargetMinutes))),
      currentCourseTopics: payload.currentCourseTopics.slice(0, 500),
      preferredAccent: payload.preferredAccent.slice(0, 60),
      onboardingComplete: payload.onboardingComplete,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function seedStarterVocabIfEmpty(uid: string): Promise<void> {
  const path = `users/${uid}/vocab`;
  try {
    const existing = await getDocs(
      query(collection(db, 'users', uid, 'vocab'), where('userId', '==', uid), limit(1))
    );
    if (!existing.empty) return;

    const batch = writeBatch(db);
    const now = Date.now();
    // Seed 10 core cards (staying within <= 10 doc batch limit)
    for (let i = 0; i < Math.min(10, STARTER_VOCAB.length); i++) {
      const item = STARTER_VOCAB[i];
      const id = `seed_${i}_${item.german.toLowerCase().replace(/[^a-z0-9]/g, '')}`.slice(0, 40);
      batch.set(doc(db, 'users', uid, 'vocab', id), {
        userId: uid,
        german: item.german,
        english: item.english,
        article: item.article,
        plural: item.plural,
        partOfSpeech: item.partOfSpeech,
        category: item.category,
        example: item.example,
        exampleTranslation: item.exampleTranslation,
        lessonId: '',
        intervalDays: 1,
        repetitions: 0,
        easeFactor: 2.5,
        nextReviewAt: now,
        correctCount: 0,
        incorrectCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function awardUserProgress(
  uid: string,
  profile: UserProfile,
  delta: {
    xp?: number;
    minutes?: number;
    pronunciationScore?: number;
    conversationCompleted?: boolean;
    listeningScore?: number;
    badgeId?: string;
    missionStepCompleted?: boolean;
    grammarCount?: number;
  }
): Promise<Partial<UserProfile>> {
  const today = getTodayKey();
  const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  const dayIndex = (new Date().getDay() + 6) % 7; // Mon=0 .. Sun=6

  let newStreak = profile.streak;
  if (profile.lastPracticeDate !== today) {
    newStreak = profile.lastPracticeDate === yesterday ? profile.streak + 1 : 1;
  }

  const nextXp = Math.min(1000000, profile.xp + (delta.xp || 0));
  const addMin = Math.max(0, Math.round(delta.minutes || 0));
  const weekly = [...(profile.weeklyMinutes?.length === 7 ? profile.weeklyMinutes : [0, 0, 0, 0, 0, 0, 0])];
  weekly[dayIndex] = Math.min(600, (weekly[dayIndex] || 0) + addMin);

  const pronScores = [...(profile.pronunciationScores || [])];
  if (typeof delta.pronunciationScore === 'number') {
    pronScores.push(Math.max(0, Math.min(100, Math.round(delta.pronunciationScore))));
    if (pronScores.length > 30) pronScores.shift();
  }

  const badges = new Set(profile.earnedBadges || []);
  if (delta.badgeId) badges.add(delta.badgeId);
  if (newStreak >= 3) badges.add('streak-3');

  const cities = new Set(profile.unlockedCities || ['berlin']);
  if (nextXp >= 120) cities.add('hamburg');
  if (nextXp >= 280) cities.add('munich');
  if (nextXp >= 460 || pronScores.length >= 5) cities.add('cologne');
  if (nextXp >= 700) cities.add('frankfurt');

  const missionDate = today;
  const missionSteps =
    profile.dailyMissionDate === today
      ? (profile.dailyMissionStepsDone || 0) + (delta.missionStepCompleted ? 1 : 0)
      : delta.missionStepCompleted
        ? 1
        : 0;

  const updates = {
    xp: nextXp,
    streak: newStreak,
    lastPracticeDate: today,
    totalPracticeMinutes: Math.min(1000000, profile.totalPracticeMinutes + addMin),
    weeklyMinutes: weekly,
    pronunciationScores: pronScores,
    conversationsCompleted:
      profile.conversationsCompleted + (delta.conversationCompleted ? 1 : 0),
    listeningScoreSum:
      profile.listeningScoreSum + (typeof delta.listeningScore === 'number' ? Math.round(delta.listeningScore) : 0),
    listeningAttempts:
      profile.listeningAttempts + (typeof delta.listeningScore === 'number' ? 1 : 0),
    unlockedCities: Array.from(cities).slice(0, 10),
    earnedBadges: Array.from(badges).slice(0, 30),
    dailyMissionDate: missionDate,
    dailyMissionStepsDone: Math.min(20, missionSteps),
  };

  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
    return updates;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function fetchUserWorkspaceData(uid: string) {
  try {
    const [lessonsSnap, vocabSnap, mistakesSnap, pronSnap, grammarSnap, convSnap] = await Promise.all([
      getDocs(query(collection(db, 'users', uid, 'lessons'), where('userId', '==', uid), orderBy('createdAt', 'desc'), limit(25))),
      getDocs(query(collection(db, 'users', uid, 'vocab'), where('userId', '==', uid), limit(150))),
      getDocs(query(collection(db, 'users', uid, 'mistakes'), where('userId', '==', uid), orderBy('nextReviewAt', 'asc'), limit(100))),
      getDocs(query(collection(db, 'users', uid, 'pronunciations'), where('userId', '==', uid), orderBy('createdAt', 'desc'), limit(40))),
      getDocs(query(collection(db, 'users', uid, 'grammarProgress'), where('userId', '==', uid), limit(30))),
      getDocs(query(collection(db, 'users', uid, 'conversations'), where('userId', '==', uid), orderBy('createdAt', 'desc'), limit(30))),
    ]);

    return {
      lessons: lessonsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CourseLesson, 'id'>) })),
      vocab: vocabSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VocabCard, 'id'>) })),
      mistakes: mistakesSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MistakeRecord, 'id'>) })),
      pronunciations: pronSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PronunciationAttempt, 'id'>) })),
      grammarProgress: grammarSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<GrammarProgress, 'id'>) })),
      conversations: convSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ConversationRecord, 'id'>) })),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `users/${uid}`);
  }
}

export async function createLessonRecord(
  uid: string,
  lesson: Omit<CourseLesson, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
): Promise<CourseLesson> {
  const id = makeSafeId('lesson');
  const path = `users/${uid}/lessons/${id}`;
  const docData = {
    userId: uid,
    title: lesson.title.slice(0, 160),
    sourceType: lesson.sourceType,
    sourceLabel: lesson.sourceLabel.slice(0, 160),
    rawExcerpt: (lesson.rawExcerpt || '').slice(0, 4000),
    explanation: (lesson.explanation || '').slice(0, 4000),
    aiNotes: (lesson.aiNotes || '').slice(0, 4000),
    vocabulary: (lesson.vocabulary || []).slice(0, 40),
    grammarRules: (lesson.grammarRules || []).slice(0, 20),
    exampleSentences: (lesson.exampleSentences || []).slice(0, 30),
    verbConjugations: (lesson.verbConjugations || []).slice(0, 20),
    importantExpressions: (lesson.importantExpressions || []).slice(0, 30),
    commonMistakes: (lesson.commonMistakes || []).slice(0, 20),
    pronunciationChallenges: (lesson.pronunciationChallenges || []).slice(0, 20),
    completedSections: lesson.completedSections || [],
    assessmentScore: lesson.assessmentScore ?? 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'users', uid, 'lessons', id), docData);
    return { id, ...docData };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateLessonContent(
  uid: string,
  lessonId: string,
  fields: Partial<
    Pick<
      CourseLesson,
      | 'title'
      | 'explanation'
      | 'aiNotes'
      | 'vocabulary'
      | 'grammarRules'
      | 'exampleSentences'
      | 'verbConjugations'
      | 'importantExpressions'
      | 'commonMistakes'
      | 'pronunciationChallenges'
    >
  >
) {
  const path = `users/${uid}/lessons/${lessonId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'lessons', lessonId), {
      ...fields,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateLessonProgress(
  uid: string,
  lessonId: string,
  completedSections: string[],
  assessmentScore: number
) {
  const path = `users/${uid}/lessons/${lessonId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'lessons', lessonId), {
      completedSections: completedSections.slice(0, 10),
      assessmentScore: Math.max(0, Math.min(100, Math.round(assessmentScore))),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function removeLessonRecord(uid: string, lessonId: string) {
  const path = `users/${uid}/lessons/${lessonId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'lessons', lessonId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function addVocabCardRecord(
  uid: string,
  card: Omit<
    VocabCard,
    'id' | 'userId' | 'intervalDays' | 'repetitions' | 'easeFactor' | 'nextReviewAt' | 'correctCount' | 'incorrectCount' | 'createdAt' | 'updatedAt'
  >
): Promise<VocabCard> {
  const id = makeSafeId('vocab');
  const path = `users/${uid}/vocab/${id}`;
  const payload = {
    userId: uid,
    german: card.german.slice(0, 120),
    english: card.english.slice(0, 160),
    article: (card.article || '').slice(0, 10),
    plural: (card.plural || '').slice(0, 120),
    partOfSpeech: (card.partOfSpeech || 'Noun').slice(0, 40),
    category: (card.category || 'Everyday life').slice(0, 60),
    example: (card.example || '').slice(0, 300),
    exampleTranslation: (card.exampleTranslation || '').slice(0, 300),
    lessonId: (card.lessonId || '').slice(0, 128),
    intervalDays: 1,
    repetitions: 0,
    easeFactor: 2.5,
    nextReviewAt: Date.now(),
    correctCount: 0,
    incorrectCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'users', uid, 'vocab', id), payload);
    return { id, ...payload };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function reviewVocabCardRecord(
  uid: string,
  card: VocabCard,
  quality: 'again' | 'good' | 'easy'
): Promise<Partial<VocabCard>> {
  const path = `users/${uid}/vocab/${card.id}`;
  let repetitions = card.repetitions;
  let intervalDays = card.intervalDays;
  let easeFactor = card.easeFactor;
  let correctCount = card.correctCount;
  let incorrectCount = card.incorrectCount;

  if (quality === 'again') {
    repetitions = 0;
    intervalDays = 0.25; // revisit in ~6 hours
    easeFactor = Math.max(1.3, Number((easeFactor - 0.2).toFixed(2)));
    incorrectCount += 1;
  } else {
    repetitions += 1;
    correctCount += 1;
    if (repetitions === 1) intervalDays = 1;
    else if (repetitions === 2) intervalDays = 3;
    else intervalDays = Math.round(intervalDays * easeFactor * (quality === 'easy' ? 1.3 : 1));
    easeFactor = Math.min(3.5, Number((easeFactor + (quality === 'easy' ? 0.1 : 0)).toFixed(2)));
  }

  const nextReviewAt = Date.now() + Math.round(intervalDays * 86_400_000);
  const updates = {
    intervalDays,
    repetitions,
    easeFactor,
    nextReviewAt,
    correctCount,
    incorrectCount,
  };

  try {
    await updateDoc(doc(db, 'users', uid, 'vocab', card.id), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
    return updates;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteVocabCardRecord(uid: string, vocabId: string) {
  const path = `users/${uid}/vocab/${vocabId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'vocab', vocabId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function logOrIncrementMistake(
  uid: string,
  existingMistakes: MistakeRecord[],
  entry: {
    category: MistakeCategory;
    topic: string;
    prompt: string;
    userAnswer?: string;
    expectedAnswer: string;
    explanation: string;
  }
): Promise<{ mistake: MistakeRecord; isNew: boolean }> {
  const normTopic = entry.topic.trim().toLowerCase();
  const normExpected = entry.expectedAnswer.trim().toLowerCase();
  const match = existingMistakes.find(
    (m) =>
      m.category === entry.category &&
      (m.topic.trim().toLowerCase() === normTopic ||
        m.expectedAnswer.trim().toLowerCase() === normExpected)
  );

  const now = Date.now();
  if (match) {
    const path = `users/${uid}/mistakes/${match.id}`;
    const updates = {
      frequency: Math.min(1000, match.frequency + 1),
      userAnswer: (entry.userAnswer || '').slice(0, 500),
      lastOccurrenceAt: now,
      nextReviewAt: now, // surface immediately for spaced repetition
      masteryLevel: Math.max(0, match.masteryLevel - 15),
    };
    try {
      await updateDoc(doc(db, 'users', uid, 'mistakes', match.id), {
        ...updates,
        updatedAt: serverTimestamp(),
      });
      return { mistake: { ...match, ...updates }, isNew: false };
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  }

  const id = makeSafeId('mistake');
  const path = `users/${uid}/mistakes/${id}`;
  const docData = {
    userId: uid,
    category: entry.category,
    topic: entry.topic.slice(0, 120),
    prompt: entry.prompt.slice(0, 500),
    userAnswer: (entry.userAnswer || '').slice(0, 500),
    expectedAnswer: entry.expectedAnswer.slice(0, 500),
    explanation: entry.explanation.slice(0, 1000),
    frequency: 1,
    successfulCorrections: 0,
    masteryLevel: 0,
    intervalDays: 0.5,
    nextReviewAt: now,
    lastOccurrenceAt: now,
    lastRevisionAt: now,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'users', uid, 'mistakes', id), docData);
    return { mistake: { id, ...docData }, isNew: true };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function recordMistakePracticeResult(
  uid: string,
  mistake: MistakeRecord,
  wasCorrect: boolean
): Promise<Partial<MistakeRecord>> {
  const path = `users/${uid}/mistakes/${mistake.id}`;
  const now = Date.now();
  // Never mark mastered on a single correct answer: requires >= 3 successful corrections
  let successfulCorrections = mistake.successfulCorrections;
  let masteryLevel = mistake.masteryLevel;
  let intervalDays = mistake.intervalDays;

  if (wasCorrect) {
    successfulCorrections += 1;
    masteryLevel = Math.min(100, Math.round((successfulCorrections / 4) * 100));
    intervalDays = successfulCorrections === 1 ? 1 : successfulCorrections === 2 ? 3 : Math.min(60, Math.round(intervalDays * 2.2));
  } else {
    masteryLevel = Math.max(0, masteryLevel - 20);
    intervalDays = 0.25;
  }

  const updates = {
    successfulCorrections,
    masteryLevel,
    intervalDays,
    nextReviewAt: now + Math.round(intervalDays * 86_400_000),
    lastRevisionAt: now,
  };

  try {
    await updateDoc(doc(db, 'users', uid, 'mistakes', mistake.id), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
    return updates;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function savePronunciationRecord(
  uid: string,
  attempt: Omit<PronunciationAttempt, 'id' | 'userId' | 'createdAt'>
): Promise<PronunciationAttempt> {
  const id = makeSafeId('pron');
  const path = `users/${uid}/pronunciations/${id}`;
  const payload = {
    userId: uid,
    targetText: attempt.targetText.slice(0, 600),
    recognizedText: (attempt.recognizedText || '').slice(0, 600),
    difficulty: attempt.difficulty,
    intelligibilityScore: Math.max(0, Math.min(100, Math.round(attempt.intelligibilityScore))),
    confidence: attempt.confidence,
    understoodCorrectly: (attempt.understoodCorrectly || '').slice(0, 600),
    likelyIssues: (attempt.likelyIssues || []).slice(0, 10),
    explanation: (attempt.explanation || '').slice(0, 1500),
    articulationTip: (attempt.articulationTip || '').slice(0, 800),
    suggestedExercise: (attempt.suggestedExercise || '').slice(0, 600),
    ...(attempt.dimensions ? { dimensions: attempt.dimensions } : {}),
    createdAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'users', uid, 'pronunciations', id), payload);
    return { id, ...payload };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function saveGrammarTopicProgress(
  uid: string,
  topicId: string,
  topicTitle: string,
  existing: GrammarProgress | undefined,
  delta: { discoveryCompleted?: boolean; correct?: boolean }
): Promise<GrammarProgress> {
  const safeId = topicId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
  const path = `users/${uid}/grammarProgress/${safeId}`;
  const exercisesCompleted = (existing?.exercisesCompleted || 0) + (delta.correct !== undefined ? 1 : 0);
  const correctStreak =
    delta.correct === true
      ? (existing?.correctStreak || 0) + 1
      : delta.correct === false
        ? 0
        : existing?.correctStreak || 0;
  const discoveryCompleted = Boolean(existing?.discoveryCompleted || delta.discoveryCompleted);

  let masteryScore = existing?.masteryScore || 0;
  if (delta.discoveryCompleted && masteryScore < 20) masteryScore = 20;
  if (delta.correct === true) masteryScore = Math.min(100, masteryScore + 15);
  if (delta.correct === false) masteryScore = Math.max(10, masteryScore - 8);

  const payload = {
    userId: uid,
    topicId: safeId,
    topicTitle: topicTitle.slice(0, 120),
    masteryScore,
    exercisesCompleted,
    correctStreak,
    discoveryCompleted,
    updatedAt: serverTimestamp(),
  };

  try {
    if (existing) {
      await updateDoc(doc(db, 'users', uid, 'grammarProgress', safeId), {
        masteryScore,
        exercisesCompleted,
        correctStreak,
        discoveryCompleted,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'users', uid, 'grammarProgress', safeId), payload);
    }
    return { id: safeId, ...payload };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveConversationSummary(
  uid: string,
  record: Omit<ConversationRecord, 'id' | 'userId' | 'createdAt'>
): Promise<ConversationRecord> {
  const id = makeSafeId('conv');
  const path = `users/${uid}/conversations/${id}`;
  const payload = {
    userId: uid,
    scenario: record.scenario.slice(0, 120),
    mode: record.mode,
    level: record.level.slice(0, 20),
    turnsCount: Math.max(0, Math.min(200, Math.round(record.turnsCount))),
    vocabularyLearned: (record.vocabularyLearned || []).slice(0, 20),
    grammarMistakes: (record.grammarMistakes || []).slice(0, 20),
    recommendations: (record.recommendations || []).slice(0, 10),
    createdAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'users', uid, 'conversations', id), payload);
    return { id, ...payload };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}
