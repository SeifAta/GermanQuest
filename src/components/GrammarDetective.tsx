import { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Compass,
  Lightbulb,
  Loader2,
  Volume2,
  XCircle,
} from 'lucide-react';
import {
  CourseLesson,
  GrammarProgress,
  MistakeRecord,
  UserProfile,
} from '../types';
import { GRAMMAR_TOPICS, GrammarTopicMeta } from '../data/curriculum';
import { api } from '../lib/api';
import { speakGerman } from '../lib/audio';
import {
  awardUserProgress,
  logOrIncrementMistake,
  saveGrammarTopicProgress,
} from '../lib/store';
import { HerrOttoAvatar } from './HerrOttoAvatar';

interface Props {
  profile: UserProfile;
  lessons: CourseLesson[];
  grammarProgress: GrammarProgress[];
  mistakes: MistakeRecord[];
  onProgressUpdated: (gp: GrammarProgress, profileUpdates: Partial<UserProfile>) => void;
  onMistakeLogged: (mistake: MistakeRecord) => void;
}

interface GeneratedGrammarModule {
  discoveryExamples: Array<{ german: string; english: string; highlight: string }>;
  discoveryQuestion: string;
  discoveryExpectedInsight: string;
  ruleExplanation: string;
  visualBreakdown: Array<{ token: string; role: string; note: string }>;
  moreExamples: Array<{ german: string; english: string }>;
  exercises: Array<{
    id: string;
    type:
      | 'multiple-choice'
      | 'fill-blank'
      | 'reorder'
      | 'error-correction'
      | 'translation'
      | 'construction';
    prompt: string;
    options?: string[];
    scrambledTokens?: string[];
    expectedAnswer: string;
    hint: string;
    ruleReference: string;
  }>;
}

export function GrammarDetective({
  profile,
  lessons,
  grammarProgress,
  mistakes,
  onProgressUpdated,
  onMistakeLogged,
}: Props) {
  const [selectedTopic, setSelectedTopic] = useState<GrammarTopicMeta>(GRAMMAR_TOPICS[2]); // Akkusativ default
  const [difficultyTier, setDifficultyTier] = useState(1);
  const [loadingModule, setLoadingModule] = useState(false);
  const [moduleData, setModuleData] = useState<GeneratedGrammarModule | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Discovery stage
  const [stage, setStage] = useState<'discover' | 'rule' | 'practice'>('discover');
  const [discoveryGuess, setDiscoveryGuess] = useState('');
  const [discoveryFeedback, setDiscoveryFeedback] = useState<{
    isCorrect: boolean;
    explanation: string;
    herrOttoNote: string;
  } | null>(null);
  const [checkingDiscovery, setCheckingDiscovery] = useState(false);

  // Exercise stage
  const [exIndex, setExIndex] = useState(0);
  const [userAnswer, setUserAnswer] = useState('');
  const [reorderPicked, setReorderPicked] = useState<string[]>([]);
  const [checkingEx, setCheckingEx] = useState(false);
  const [exFeedback, setExFeedback] = useState<{
    isCorrect: boolean;
    explanation: string;
    correctedGerman: string;
    herrOttoNote: string;
  } | null>(null);
  const [sessionCorrect, setSessionCorrect] = useState(0);

  const getTopicProgress = (id: string) => grammarProgress.find((g) => g.topicId === id);

  const startTopic = async (topic: GrammarTopicMeta, tier = 1) => {
    setSelectedTopic(topic);
    setDifficultyTier(tier);
    setLoadingModule(true);
    setError(null);
    setModuleData(null);
    setStage('discover');
    setDiscoveryGuess('');
    setDiscoveryFeedback(null);
    setExIndex(0);
    setUserAnswer('');
    setReorderPicked([]);
    setExFeedback(null);
    setSessionCorrect(0);

    try {
      const courseSnippet = lessons
        .slice(0, 2)
        .map((l) => `${l.title}: ${(l.grammarRules || []).map((r) => r.fromCourse).join('; ')}`)
        .join(' | ');
      const res = (await api.generateGrammarModule({
        topicTitle: topic.title,
        level: profile.level,
        explanationLanguage: profile.explanationLanguage,
        difficultyTier: tier,
        recentMistakes: mistakes
          .filter((m) => m.category === 'Grammar' || m.category === 'Word order')
          .slice(0, 3)
          .map((m) => `${m.topic}: ${m.expectedAnswer}`),
        courseContext: courseSnippet || undefined,
      })) as unknown as GeneratedGrammarModule;

      setModuleData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Grammar Detective case.');
    } finally {
      setLoadingModule(false);
    }
  };

  const handleCheckDiscovery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moduleData || !discoveryGuess.trim()) return;
    setCheckingDiscovery(true);
    try {
      const evalRes = await api.evaluateGrammarAnswer({
        mode: 'discovery',
        topicTitle: selectedTopic.title,
        prompt: moduleData.discoveryQuestion,
        userAnswer: discoveryGuess.trim(),
        expectedAnswer: moduleData.discoveryExpectedInsight,
        level: profile.level,
        explanationLanguage: profile.explanationLanguage,
      });
      setDiscoveryFeedback({
        isCorrect: evalRes.isCorrect,
        explanation: evalRes.explanation,
        herrOttoNote: evalRes.herrOttoNote,
      });

      const updatedGp = await saveGrammarTopicProgress(
        profile.uid,
        selectedTopic.id,
        selectedTopic.title,
        getTopicProgress(selectedTopic.id),
        { discoveryCompleted: true }
      );
      const profUp = await awardUserProgress(profile.uid, profile, {
        xp: 15,
        minutes: 2,
        badgeId: 'grammar-sleuth',
      });
      onProgressUpdated(updatedGp, profUp);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not evaluate discovery note.');
    } finally {
      setCheckingDiscovery(false);
    }
  };

  const currentExercise = moduleData?.exercises?.[exIndex];

  const handleCheckExercise = async () => {
    if (!currentExercise) return;
    const answerToCheck =
      currentExercise.type === 'reorder' ? reorderPicked.join(' ') : userAnswer.trim();
    if (!answerToCheck) return;

    setCheckingEx(true);
    setError(null);
    try {
      const evalRes = await api.evaluateGrammarAnswer({
        mode: 'exercise',
        topicTitle: selectedTopic.title,
        prompt: currentExercise.prompt,
        userAnswer: answerToCheck,
        expectedAnswer: currentExercise.expectedAnswer,
        level: profile.level,
        explanationLanguage: profile.explanationLanguage,
      });

      setExFeedback(evalRes);
      if (evalRes.isCorrect) setSessionCorrect((c) => c + 1);

      const updatedGp = await saveGrammarTopicProgress(
        profile.uid,
        selectedTopic.id,
        selectedTopic.title,
        getTopicProgress(selectedTopic.id),
        { correct: evalRes.isCorrect }
      );
      const profUp = await awardUserProgress(profile.uid, profile, {
        xp: evalRes.isCorrect ? 15 : 5,
        minutes: 2,
        missionStepCompleted: exIndex === (moduleData?.exercises.length || 1) - 1,
      });
      onProgressUpdated(updatedGp, profUp);

      if (!evalRes.isCorrect) {
        const logged = await logOrIncrementMistake(profile.uid, mistakes, {
          category: evalRes.mistakeCategory || 'Grammar',
          topic: `${selectedTopic.title} (${currentExercise.ruleReference})`,
          prompt: currentExercise.prompt,
          userAnswer: answerToCheck,
          expectedAnswer: evalRes.correctedGerman || currentExercise.expectedAnswer,
          explanation: evalRes.explanation,
        });
        onMistakeLogged(logged.mistake);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not evaluate exercise.');
    } finally {
      setCheckingEx(false);
    }
  };

  const nextExercise = () => {
    if (!moduleData) return;
    if (exIndex < moduleData.exercises.length - 1) {
      setExIndex((i) => i + 1);
      setUserAnswer('');
      setReorderPicked([]);
      setExFeedback(null);
    } else {
      // Mastery demonstrated -> offer harder tier!
      const nextTier = sessionCorrect >= 4 ? Math.min(3, difficultyTier + 1) : difficultyTier;
      startTopic(selectedTopic, nextTier);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs font-medium text-[#D94B45]">Discovery-First Grammar Training</p>
        <h1 className="font-display text-3xl font-semibold text-[#17243A]">
          Grammar Detective
        </h1>
        <p className="text-sm text-[#435066] mt-1 max-w-2xl">
          Spot the pattern in real German sentences before unlocking the rule, then sharpen your skills with adaptive exercises and full explanations.
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Topic Selector (17 Topics) */}
        <aside className="lg:col-span-4 bg-white rounded-2xl border border-[#17243A]/10 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-[#17243A]">
              17 Grammar Cases &amp; Rules
            </h2>
            <span className="text-xs font-mono-tabular text-[#435066]">
              Tier {difficultyTier}
            </span>
          </div>

          <div className="space-y-1.5 max-h-[540px] overflow-y-auto pr-1">
            {GRAMMAR_TOPICS.map((topic) => {
              const gp = getTopicProgress(topic.id);
              const active = selectedTopic.id === topic.id;
              return (
                <button
                  key={topic.id}
                  onClick={() => startTopic(topic, 1)}
                  className={`w-full text-left p-3 rounded-xl border transition-colors ${
                    active
                      ? 'bg-[#17243A] text-white border-[#17243A]'
                      : 'bg-[#F5F4EF]/60 text-[#17243A] border-transparent hover:bg-[#EAE8E0]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold truncate">{topic.title}</span>
                    <span
                      className={`text-[11px] font-mono-tabular shrink-0 ${
                        active ? 'text-[#E5B44F]' : 'text-[#435066]'
                      }`}
                    >
                      {gp ? `${gp.masteryScore}%` : topic.cefr}
                    </span>
                  </div>
                  <p className={`text-xs mt-0.5 truncate ${active ? 'text-white/75' : 'text-[#435066]'}`}>
                    {topic.germanTitle}
                  </p>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Detective Investigation Stage */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-[#17243A]/10 p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#17243A]/10">
            <div>
              <span className="text-xs text-[#435066]">
                {selectedTopic.cefr} · {selectedTopic.germanTitle} · Challenge Tier {difficultyTier}
              </span>
              <h2 className="font-display text-2xl font-semibold text-[#17243A]">
                {selectedTopic.title}
              </h2>
            </div>

            {!moduleData && !loadingModule && (
              <button
                onClick={() => startTopic(selectedTopic, difficultyTier)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#17243A] text-white text-sm font-medium hover:bg-[#17243A]/90 whitespace-nowrap shrink-0"
              >
                <Compass className="w-4 h-4 text-[#E5B44F]" />
                <span>Start Investigation</span>
              </button>
            )}
          </div>

          {!moduleData && !loadingModule && !error && (
            <div className="py-10 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-[#E8EEF4] mx-auto flex items-center justify-center">
                <Compass className="w-7 h-7 text-[#17243A]" />
              </div>
              <div className="max-w-md mx-auto space-y-1.5">
                <h3 className="font-display text-lg font-semibold text-[#17243A]">
                  Ready to investigate {selectedTopic.title}?
                </h3>
                <p className="text-sm text-[#435066]">{selectedTopic.summary}</p>
              </div>
              <button
                onClick={() => startTopic(selectedTopic, difficultyTier)}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#17243A] text-white text-sm font-medium hover:bg-[#17243A]/90"
              >
                <span>Open Detective Clues</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {loadingModule && (
            <div className="py-14 flex flex-col items-center gap-3 text-sm text-[#435066]">
              <Loader2 className="w-6 h-6 animate-spin text-[#17243A]" />
              <span>Herr Otto is preparing discovery clues for {selectedTopic.title}...</span>
            </div>
          )}

          {error && (
            <div className="p-4 rounded-xl bg-[#D94B45]/10 border border-[#D94B45]/30 text-sm text-[#992B26]">
              {error}
            </div>
          )}

          {moduleData && (
            <div className="space-y-6">
              {/* Stage Stepper */}
              <div className="flex items-center gap-2 p-1 bg-[#F5F4EF] rounded-xl w-fit">
                {[
                  { id: 'discover', label: '1. Spot Pattern' },
                  { id: 'rule', label: '2. Rule & Breakdown' },
                  { id: 'practice', label: '3. Active Exercises' },
                ].map((s) => (
                  <button
                    key={s.id}
                    onClick={() => setStage(s.id as 'discover' | 'rule' | 'practice')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      stage === s.id
                        ? 'bg-white text-[#17243A] shadow-sm'
                        : 'text-[#435066] hover:text-[#17243A]'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              {/* STAGE 1: DISCOVERY */}
              {stage === 'discover' && (
                <div className="space-y-5">
                  <div className="space-y-3">
                    <p className="text-xs font-semibold text-[#435066]">
                      Study these examples carefully:
                    </p>
                    {moduleData.discoveryExamples.map((ex, i) => (
                      <div
                        key={i}
                        className="p-4 rounded-xl bg-[#F5F4EF] flex items-center justify-between gap-4"
                      >
                        <div>
                          <p className="text-base font-semibold text-[#17243A]">{ex.german}</p>
                          <p className="text-xs text-[#435066] mt-0.5">
                            {ex.english} · Clue: <span className="font-semibold text-[#D94B45]">{ex.highlight}</span>
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => speakGerman(ex.german)}
                          className="p-2 rounded-lg bg-white border border-[#17243A]/10 hover:bg-[#E8EEF4] shrink-0"
                          aria-label={`Listen to ${ex.german}`}
                        >
                          <Volume2 className="w-4 h-4 text-[#17243A]" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <form onSubmit={handleCheckDiscovery} className="p-5 rounded-xl bg-[#E8EEF4]/60 space-y-3">
                    <div className="flex items-center gap-2 text-sm font-semibold text-[#17243A]">
                      <Lightbulb className="w-4 h-4 text-[#C28D1B]" />
                      <span>Detective Question: {moduleData.discoveryQuestion}</span>
                    </div>
                    <textarea
                      rows={2}
                      value={discoveryGuess}
                      onChange={(e) => setDiscoveryGuess(e.target.value)}
                      placeholder="Explain the pattern you notice in your own words..."
                      className="w-full px-4 py-2.5 rounded-xl border border-[#17243A]/15 bg-white text-sm"
                    />
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="submit"
                        disabled={checkingDiscovery || !discoveryGuess.trim()}
                        className="px-5 py-2 rounded-xl bg-[#17243A] text-white text-xs font-medium disabled:opacity-50"
                      >
                        {checkingDiscovery ? 'Checking hypothesis...' : 'Test My Hypothesis'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setStage('rule')}
                        className="text-xs text-[#435066] hover:text-[#17243A] underline underline-offset-4"
                      >
                        Reveal rule breakdown
                      </button>
                    </div>
                  </form>

                  {discoveryFeedback && (
                    <div className="p-5 rounded-xl bg-[#F5F4EF] border border-[#17243A]/10 space-y-3">
                      <div className="flex items-center gap-2.5">
                        <HerrOttoAvatar size="sm" />
                        <span className="text-sm font-semibold text-[#17243A]">
                          {discoveryFeedback.isCorrect ? 'Sharp detective work!' : 'Good observation — let’s refine it'}
                        </span>
                      </div>
                      <p className="text-sm text-[#17243A] leading-relaxed">
                        {discoveryFeedback.explanation}
                      </p>
                      <button
                        type="button"
                        onClick={() => setStage('rule')}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#17243A] text-white text-xs font-medium"
                      >
                        <span>Continue to Visual Rule</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* STAGE 2: RULE & VISUAL BREAKDOWN */}
              {stage === 'rule' && (
                <div className="space-y-6">
                  <div className="p-5 rounded-xl bg-[#F5F4EF] space-y-3">
                    <h3 className="font-display text-lg font-semibold text-[#17243A]">
                      How the Rule Works
                    </h3>
                    <p className="text-sm text-[#17243A] leading-relaxed">
                      {moduleData.ruleExplanation}
                    </p>
                  </div>

                  <div className="space-y-2.5">
                    <h4 className="text-xs font-semibold text-[#435066]">
                      Visual Grammatical Breakdown
                    </h4>
                    <div className="grid sm:grid-cols-3 gap-3">
                      {moduleData.visualBreakdown.map((item, idx) => (
                        <div
                          key={idx}
                          className="p-4 rounded-xl border border-[#17243A]/12 bg-white space-y-1"
                        >
                          <span className="text-base font-semibold text-[#D94B45] block">
                            {item.token}
                          </span>
                          <span className="text-xs font-semibold text-[#17243A] block">
                            {item.role}
                          </span>
                          <p className="text-xs text-[#435066]">{item.note}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <h4 className="text-xs font-semibold text-[#435066]">Additional Examples</h4>
                    <div className="grid sm:grid-cols-2 gap-3">
                      {moduleData.moreExamples.map((ex, idx) => (
                        <div
                          key={idx}
                          className="p-3.5 rounded-xl bg-[#E8EEF4]/50 flex items-start justify-between gap-2"
                        >
                          <div>
                            <p className="text-sm font-semibold text-[#17243A]">{ex.german}</p>
                            <p className="text-xs text-[#435066] mt-0.5">{ex.english}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => speakGerman(ex.german)}
                            className="p-1.5 rounded-lg bg-white shrink-0"
                            aria-label={`Listen to ${ex.german}`}
                          >
                            <Volume2 className="w-3.5 h-3.5 text-[#17243A]" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setStage('practice')}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#17243A] text-white text-sm font-medium"
                  >
                    <span>Start Interactive Exercises</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* STAGE 3: INTERACTIVE EXERCISES */}
              {stage === 'practice' && currentExercise && (
                <div className="space-y-5">
                  <div className="flex items-center justify-between text-xs text-[#435066] font-mono-tabular">
                    <span>
                      Exercise {exIndex + 1} of {moduleData.exercises.length} · {currentExercise.type}
                    </span>
                    <span>Rule: {currentExercise.ruleReference}</span>
                  </div>

                  <div className="p-5 rounded-xl bg-[#F5F4EF] space-y-4">
                    <p className="text-base font-semibold text-[#17243A]">
                      {currentExercise.prompt}
                    </p>

                    {currentExercise.type === 'multiple-choice' && currentExercise.options ? (
                      <div className="grid sm:grid-cols-2 gap-2.5">
                        {currentExercise.options.map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            disabled={Boolean(exFeedback)}
                            onClick={() => setUserAnswer(opt)}
                            className={`p-3.5 rounded-xl border text-left text-sm font-medium transition-colors ${
                              userAnswer === opt
                                ? 'bg-[#17243A] text-white border-[#17243A]'
                                : 'bg-white text-[#17243A] border-[#17243A]/15 hover:bg-[#E8EEF4]'
                            }`}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    ) : currentExercise.type === 'reorder' && currentExercise.scrambledTokens ? (
                      <div className="space-y-3">
                        <div className="min-h-12 p-3 rounded-xl bg-white border border-[#17243A]/15 flex flex-wrap gap-2">
                          {reorderPicked.length === 0 ? (
                            <span className="text-xs text-[#435066]">
                              Click word tiles below in correct German word order...
                            </span>
                          ) : (
                            reorderPicked.map((tok, idx) => (
                              <button
                                key={`${tok}-${idx}`}
                                type="button"
                                disabled={Boolean(exFeedback)}
                                onClick={() =>
                                  setReorderPicked((prev) => prev.filter((_, i) => i !== idx))
                                }
                                className="px-3 py-1.5 rounded-lg bg-[#17243A] text-white text-sm font-medium"
                              >
                                {tok}
                              </button>
                            ))
                          )}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {currentExercise.scrambledTokens.map((tok, idx) => {
                            const usedCount = reorderPicked.filter((t) => t === tok).length;
                            const totalCount =
                              currentExercise.scrambledTokens?.filter((t) => t === tok).length || 0;
                            const disabled = usedCount >= totalCount || Boolean(exFeedback);
                            return (
                              <button
                                key={`${tok}-${idx}`}
                                type="button"
                                disabled={disabled}
                                onClick={() => setReorderPicked((prev) => [...prev, tok])}
                                className="px-3 py-1.5 rounded-lg bg-white border border-[#17243A]/15 text-sm font-medium text-[#17243A] disabled:opacity-35"
                              >
                                {tok}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <input
                        type="text"
                        value={userAnswer}
                        disabled={Boolean(exFeedback)}
                        onChange={(e) => setUserAnswer(e.target.value)}
                        placeholder="Type your German answer..."
                        className="w-full px-4 py-3 rounded-xl border border-[#17243A]/15 bg-white text-sm"
                      />
                    )}

                    <div className="flex items-center justify-between gap-4 pt-2">
                      <span className="text-xs text-[#435066]">
                        Hint: {currentExercise.hint}
                      </span>
                      {!exFeedback && (
                        <button
                          type="button"
                          onClick={handleCheckExercise}
                          disabled={
                            checkingEx ||
                            (currentExercise.type === 'reorder'
                              ? reorderPicked.length === 0
                              : !userAnswer.trim())
                          }
                          className="px-5 py-2.5 rounded-xl bg-[#17243A] text-white text-xs font-medium disabled:opacity-50 whitespace-nowrap shrink-0"
                        >
                          {checkingEx ? 'Evaluating...' : 'Check Answer'}
                        </button>
                      )}
                    </div>
                  </div>

                  {exFeedback && (
                    <div
                      className={`p-5 rounded-xl border space-y-3 ${
                        exFeedback.isCorrect
                          ? 'bg-[#E8EEF4]/60 border-[#17243A]/15'
                          : 'bg-[#D94B45]/8 border-[#D94B45]/30'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2 font-semibold text-sm text-[#17243A]">
                          {exFeedback.isCorrect ? (
                            <CheckCircle2 className="w-5 h-5 text-[#17243A]" />
                          ) : (
                            <XCircle className="w-5 h-5 text-[#D94B45]" />
                          )}
                          <span>
                            {exFeedback.isCorrect ? 'Richtig!' : 'Not quite — saved to Mistake Hunter'}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => speakGerman(exFeedback.correctedGerman)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#17243A] hover:underline"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>Hear German</span>
                        </button>
                      </div>

                      <p className="text-sm text-[#17243A] font-semibold">
                        Model sentence: {exFeedback.correctedGerman}
                      </p>
                      <p className="text-sm text-[#435066] leading-relaxed">
                        {exFeedback.explanation}
                      </p>
                      <p className="text-xs text-[#17243A] italic">
                        Herr Otto: “{exFeedback.herrOttoNote}”
                      </p>

                      <button
                        type="button"
                        onClick={nextExercise}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#17243A] text-white text-xs font-medium"
                      >
                        <span>
                          {exIndex < moduleData.exercises.length - 1
                            ? 'Next Exercise'
                            : sessionCorrect >= 4 && difficultyTier < 3
                              ? `Mastery Shown — Advance to Tier ${difficultyTier + 1}`
                              : 'Generate Fresh Set'}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
