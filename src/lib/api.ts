async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  transcribeAudio: (audioBase64: string, mimeType: string) =>
    postJson<{ transcript: string }>('/api/transcribe', { audioBase64, mimeType }),

  analyzePronunciation: (payload: {
    targetText: string;
    difficulty: string;
    level: string;
    explanationLanguage: string;
    audioBase64?: string;
    mimeType?: string;
    manualTranscript?: string;
  }) => postJson<Record<string, unknown>>('/api/pronunciation/analyze', payload),

  generateGrammarModule: (payload: {
    topicTitle: string;
    level: string;
    explanationLanguage: string;
    difficultyTier: number;
    recentMistakes?: string[];
    courseContext?: string;
  }) => postJson<Record<string, unknown>>('/api/grammar/generate', payload),

  evaluateGrammarAnswer: (payload: {
    mode: 'discovery' | 'exercise';
    topicTitle: string;
    prompt: string;
    userAnswer: string;
    expectedAnswer: string;
    level: string;
    explanationLanguage: string;
  }) =>
    postJson<{
      isCorrect: boolean;
      explanation: string;
      correctedGerman: string;
      herrOttoNote: string;
      mistakeCategory: 'Grammar' | 'Word order' | 'Spelling' | 'Vocabulary';
    }>('/api/grammar/evaluate', payload),

  conversationTurn: (payload: {
    scenario: string;
    mode: 'practice' | 'immersion';
    level: string;
    userMessage?: string;
    history: Array<{ role: 'ai' | 'user'; text: string }>;
    recentMistakes?: string[];
  }) =>
    postJson<{
      germanReply: string;
      englishHint: string;
      newWords: Array<{ german: string; english: string }>;
      turnFeedback: {
        hasCorrection: boolean;
        correctedSentence: string;
        explanation: string;
        mistakeTopic: string;
      };
    }>('/api/conversation/turn', payload),

  reviewConversation: (payload: {
    scenario: string;
    level: string;
    history: Array<{ role: 'ai' | 'user'; text: string }>;
  }) =>
    postJson<{
      summaryNote: string;
      vocabularyLearned: string[];
      grammarMistakes: string[];
      incorrectConstructions: Array<{ original: string; improved: string; reason: string }>;
      alternativeExpressions: string[];
      threeRecommendations: string[];
      mistakesToLog: Array<{
        category: 'Grammar' | 'Vocabulary' | 'Word order';
        topic: string;
        prompt: string;
        userAnswer: string;
        expectedAnswer: string;
        explanation: string;
      }>;
    }>('/api/conversation/review', payload),

  extractCourseMaterial: (payload: {
    title?: string;
    level: string;
    textContent?: string;
    fileBase64?: string;
    mimeType?: string;
    sourceLabel: string;
  }) => postJson<Record<string, unknown>>('/api/course/extract', payload),

  generateCoursePractice: (payload: {
    lesson: Record<string, unknown>;
    mode: 'exercises' | 'assessment';
    level: string;
  }) =>
    postJson<{
      questions: Array<{
        id: string;
        type: 'multiple-choice' | 'fill-blank' | 'translation';
        prompt: string;
        options?: string[];
        expectedAnswer: string;
        explanation: string;
        sourceTag: string;
      }>;
    }>('/api/course/practice', payload),

  generateDailyMission: (payload: {
    level: string;
    primaryGoal: string;
    recentLessonTitle?: string;
    weakTopics?: string[];
    dueVocabCount: number;
  }) => postJson<Record<string, unknown>>('/api/tutor/mission', payload),

  askHerrOtto: (payload: {
    question: string;
    level: string;
    explanationLanguage: string;
    recurringMistakes?: string[];
  }) =>
    postJson<{
      explanation: string;
      linguisticTerms: string[];
      examples: Array<{ german: string; english: string }>;
      miniChallenge: { prompt: string; expectedAnswer: string; hint: string };
    }>('/api/tutor/ask', payload),

  generateMistakeDrills: (payload: {
    mistakes: Array<{
      id: string;
      category: string;
      topic: string;
      prompt: string;
      expectedAnswer: string;
    }>;
    level: string;
  }) =>
    postJson<{
      coachNote: string;
      drills: Array<{
        mistakeId: string;
        topic: string;
        prompt: string;
        expectedAnswer: string;
        hint: string;
      }>;
    }>('/api/mistakes/drill', payload),

  checkVocabSentence: (payload: { word: string; sentence: string; level: string }) =>
    postJson<{ isCorrect: boolean; correctedSentence: string; feedback: string }>(
      '/api/vocabulary/check-sentence',
      payload
    ),
};
