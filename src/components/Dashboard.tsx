import { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Compass,
  Flame,
  Loader2,
  MapPin,
  MessageSquare,
  Mic,
  SearchCheck,
  Sparkles,
  Target,
  TrendingUp,
  Volume2,
} from 'lucide-react';
import {
  AppSection,
  CEFRLevel,
  CourseLesson,
  DailyMission,
  GrammarProgress,
  MistakeRecord,
  PronunciationAttempt,
  UserProfile,
  VocabCard,
} from '../types';
import { HerrOttoAvatar } from './HerrOttoAvatar';
import { api } from '../lib/api';
import { speakGerman } from '../lib/audio';
import { updateOnboardingProfile } from '../lib/store';

interface Props {
  profile: UserProfile;
  lessons: CourseLesson[];
  vocab: VocabCard[];
  mistakes: MistakeRecord[];
  pronunciations: PronunciationAttempt[];
  grammarProgress: GrammarProgress[];
  dailyMission: DailyMission | null;
  missionLoading: boolean;
  onRefreshMission: () => void;
  onNavigate: (section: AppSection) => void;
  onProfileChange: (updates: Partial<UserProfile>) => void;
}

const WEEK_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const LEVEL_OPTIONS: CEFRLevel[] = ['A0', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

export function Dashboard({
  profile,
  lessons,
  vocab,
  mistakes,
  pronunciations,
  grammarProgress,
  dailyMission,
  missionLoading,
  onRefreshMission,
  onNavigate,
  onProfileChange,
}: Props) {
  const [ottoQuestion, setOttoQuestion] = useState('');
  const [ottoLoading, setOttoLoading] = useState(false);
  const [ottoAnswer, setOttoAnswer] = useState<{
    explanation: string;
    linguisticTerms: string[];
    examples: Array<{ german: string; english: string }>;
    miniChallenge: { prompt: string; expectedAnswer: string; hint: string };
  } | null>(null);
  const [ottoError, setOttoError] = useState<string | null>(null);
  const [challengeInput, setChallengeInput] = useState('');
  const [challengeChecked, setChallengeChecked] = useState<string | null>(null);
  const [savingLevel, setSavingLevel] = useState(false);

  const dueVocabCount = vocab.filter((v) => v.nextReviewAt <= Date.now()).length;
  const dueMistakeCount = mistakes.filter((m) => m.nextReviewAt <= Date.now() && m.masteryLevel < 100).length;
  const masteredVocab = vocab.filter((v) => v.repetitions >= 2).length;
  const masteredGrammar = grammarProgress.filter((g) => g.masteryScore >= 70).length;

  const recentScores = profile.pronunciationScores || [];
  const avgPronunciation =
    recentScores.length > 0
      ? Math.round(recentScores.reduce((a, b) => a + b, 0) / recentScores.length)
      : null;
  const pronImprovement =
    recentScores.length >= 2 ? recentScores[recentScores.length - 1] - recentScores[0] : null;

  const todayIdx = (new Date().getDay() + 6) % 7;
  const weekly = profile.weeklyMinutes?.length === 7 ? profile.weeklyMinutes : [0, 0, 0, 0, 0, 0, 0];
  const todayMinutes = weekly[todayIdx] || 0;
  const goalPct = Math.min(100, Math.round((todayMinutes / Math.max(5, profile.dailyTargetMinutes)) * 100));
  const maxWeekVal = Math.max(profile.dailyTargetMinutes, ...weekly, 15);

  const courseCompletionPct =
    lessons.length > 0
      ? Math.round(
          (lessons.reduce((acc, l) => acc + (l.completedSections?.length || 0), 0) /
            (lessons.length * 4)) *
            100
        )
      : 0;

  const handleLevelChange = async (newLevel: CEFRLevel) => {
    setSavingLevel(true);
    try {
      await updateOnboardingProfile(profile.uid, {
        level: newLevel,
        primaryGoal: profile.primaryGoal,
        explanationLanguage: profile.explanationLanguage,
        dailyTargetMinutes: profile.dailyTargetMinutes,
        currentCourseTopics: profile.currentCourseTopics || '',
        preferredAccent: profile.preferredAccent,
        onboardingComplete: true,
      });
      onProfileChange({ level: newLevel });
    } finally {
      setSavingLevel(false);
    }
  };

  const handleAskOtto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ottoQuestion.trim()) return;
    setOttoLoading(true);
    setOttoError(null);
    setChallengeChecked(null);
    setChallengeInput('');
    try {
      const res = await api.askHerrOtto({
        question: ottoQuestion.trim(),
        level: profile.level,
        explanationLanguage: profile.explanationLanguage,
        recurringMistakes: mistakes.slice(0, 4).map((m) => `${m.topic}: ${m.expectedAnswer}`),
      });
      setOttoAnswer(res);
    } catch (err) {
      setOttoError(err instanceof Error ? err.message : 'Herr Otto could not respond right now.');
    } finally {
      setOttoLoading(false);
    }
  };

  const QUICK_CARDS: Array<{
    id: AppSection;
    title: string;
    subtitle: string;
    meta: string;
    icon: typeof Mic;
    accentColor: string;
  }> = [
    {
      id: 'pronunciation',
      title: 'Pronunciation Lab',
      subtitle: 'Record German speech, compare transcripts, and drill Ich-Laut, umlauts & stress.',
      meta: `${pronunciations.length} attempts logged`,
      icon: Mic,
      accentColor: 'text-[#D94B45]',
    },
    {
      id: 'grammar',
      title: 'Grammar Detective',
      subtitle: 'Spot the pattern in real sentences before unlocking structured German rules.',
      meta: `${masteredGrammar}/17 topics mastered`,
      icon: Compass,
      accentColor: 'text-[#17243A]',
    },
    {
      id: 'conversation',
      title: 'Conversation Arena',
      subtitle: 'Speak or write in 10 real-life scenarios in Practice or Immersion mode.',
      meta: `${profile.conversationsCompleted} dialogues finished`,
      icon: MessageSquare,
      accentColor: 'text-[#17243A]',
    },
    {
      id: 'vocabulary',
      title: 'Vocabulary Quest',
      subtitle: 'Practice articles, plurals, recall, listening & sentence building with SRS.',
      meta: `${dueVocabCount} due today · ${vocab.length} total`,
      icon: BookOpen,
      accentColor: 'text-[#C28D1B]',
    },
    {
      id: 'course',
      title: 'My Course',
      subtitle: 'Upload PDFs, textbook photos, or notes for course-grounded lessons & quizzes.',
      meta: `${lessons.length} uploaded lessons`,
      icon: Sparkles,
      accentColor: 'text-[#17243A]',
    },
    {
      id: 'mistakes',
      title: 'Mistake Hunter',
      subtitle: 'Target your recurring grammar, case, spelling, and speaking slips.',
      meta: `${dueMistakeCount} needing revision`,
      icon: SearchCheck,
      accentColor: 'text-[#D94B45]',
    },
  ];

  return (
    <div className="space-y-8">
      {/* Workspace secondary toolbar for Germany Adventure & Progress Center */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#17243A]/10">
        <div className="flex items-center gap-3 text-xs sm:text-sm text-[#435066] font-mono-tabular">
          <span className="font-semibold text-[#17243A]">Level {profile.level}</span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1">
            <Flame className="w-3.5 h-3.5 text-[#D94B45]" />
            {profile.streak} day streak
          </span>
          <span aria-hidden="true">·</span>
          <span>{profile.xp} XP</span>
          <span aria-hidden="true">·</span>
          <span>Goal {todayMinutes}/{profile.dailyTargetMinutes} min</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => onNavigate('adventure')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white border border-[#17243A]/12 text-xs font-medium text-[#17243A] hover:bg-[#EAE8E0] transition-colors whitespace-nowrap shrink-0"
          >
            <MapPin className="w-3.5 h-3.5 text-[#D94B45]" />
            <span>Germany Adventure</span>
          </button>
          <button
            onClick={() => onNavigate('progress')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white border border-[#17243A]/12 text-xs font-medium text-[#17243A] hover:bg-[#EAE8E0] transition-colors whitespace-nowrap shrink-0"
          >
            <TrendingUp className="w-3.5 h-3.5 text-[#17243A]" />
            <span>Progress Center</span>
          </button>
        </div>
      </div>

      {/* Hero Split: Herr Otto Greeting + Daily Mission (Focal Anchor) */}
      <div className="grid lg:grid-cols-12 gap-6 items-stretch">
        {/* Herr Otto Greeting & Level Quick-Adjust */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-[#17243A]/10 p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="flex items-start gap-4">
              <HerrOttoAvatar size="md" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-[#D94B45]">Herr Otto · Personal Tutor</p>
                <h1 className="font-display text-2xl font-semibold text-[#17243A] leading-tight">
                  Guten Tag, {profile.displayName.split(' ')[0]}!
                </h1>
                <p className="text-xs text-[#435066] mt-1">
                  {profile.currentCourseTopics
                    ? `Current focus: ${profile.currentCourseTopics}`
                    : profile.primaryGoal}
                </p>
              </div>
            </div>

            <p className="text-sm text-[#17243A] bg-[#F5F4EF] p-4 rounded-xl leading-relaxed">
              {dailyMission?.greeting ||
                (mistakes.length > 0
                  ? `Let’s sharpen your "${mistakes[0].topic}" today—repetition turns tricky German patterns into second nature.`
                  : 'Ready for active practice? Start with one spoken sentence or upload today’s class notes.')}
            </p>
          </div>

          <div className="pt-4 border-t border-[#17243A]/8 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <label htmlFor="dash-level" className="text-xs font-medium text-[#435066]">
                CEFR Level:
              </label>
              <select
                id="dash-level"
                value={profile.level === 'unsure' ? 'A1' : profile.level}
                disabled={savingLevel}
                onChange={(e) => handleLevelChange(e.target.value as CEFRLevel)}
                className="px-2.5 py-1 rounded-lg border border-[#17243A]/15 bg-[#F5F4EF] text-xs font-semibold text-[#17243A]"
              >
                {LEVEL_OPTIONS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            </div>
            <div className="text-right">
              <span className="text-xs text-[#435066] font-mono-tabular">
                Daily goal: {goalPct}%
              </span>
              <div className="w-28 h-1.5 bg-[#EAE8E0] rounded-full overflow-hidden mt-1">
                <div
                  className="h-full bg-[#E5B44F] transition-all"
                  style={{ width: `${goalPct}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Prominent Daily Mission */}
        <div className="lg:col-span-7 bg-[#17243A] text-white rounded-2xl p-6 sm:p-7 flex flex-col justify-between space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs text-[#E5B44F] font-medium">
                <Target className="w-4 h-4" />
                <span>Today’s Adaptive Mission</span>
              </div>
              <h2 className="font-display text-2xl font-semibold text-white mt-1">
                {dailyMission?.missionTitle || 'Focused German Practice Plan'}
              </h2>
            </div>
            <button
              onClick={onRefreshMission}
              disabled={missionLoading}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0"
            >
              {missionLoading ? 'Adapting...' : 'Refresh Mission'}
            </button>
          </div>

          {missionLoading && !dailyMission ? (
            <div className="py-8 flex items-center gap-3 text-sm text-white/75">
              <Loader2 className="w-4 h-4 animate-spin text-[#E5B44F]" />
              <span>Herr Otto is reviewing your lessons, mistakes, and due vocabulary...</span>
            </div>
          ) : (
            <div className="space-y-3">
              {(dailyMission?.steps || [
                {
                  id: 's1',
                  module: 'pronunciation' as const,
                  title: 'Speak 3 sentences in Pronunciation Lab',
                  reason: 'Build muscle memory for Ich-Laut and rounded umlauts.',
                  xpReward: 25,
                },
                {
                  id: 's2',
                  module: (dueMistakeCount > 0 ? 'mistakes' : 'grammar') as 'mistakes' | 'grammar',
                  title:
                    dueMistakeCount > 0
                      ? `Review ${dueMistakeCount} tracked mistake${dueMistakeCount > 1 ? 's' : ''}`
                      : 'Complete 1 Grammar Detective discovery',
                  reason:
                    dueMistakeCount > 0
                      ? 'Spaced repetition targets your highest-frequency error.'
                      : 'Discover how German cases and verb placement work.',
                  xpReward: 30,
                },
                {
                  id: 's3',
                  module: (lessons.length > 0 ? 'course' : 'vocabulary') as 'course' | 'vocabulary',
                  title:
                    lessons.length > 0
                      ? `Practice "${lessons[0].title}"`
                      : `Review ${Math.max(5, dueVocabCount)} vocabulary cards`,
                  reason:
                    lessons.length > 0
                      ? 'Reinforce your most recent uploaded class material.'
                      : 'Keep articles and plural forms fresh in active recall.',
                  xpReward: 25,
                },
              ]).map((step, index) => (
                <button
                  key={step.id}
                  onClick={() => onNavigate(step.module)}
                  className="w-full text-left p-4 rounded-xl bg-white/8 hover:bg-white/14 transition-colors flex items-center justify-between gap-4 group"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-white/70 font-mono-tabular">
                      <span>0{index + 1}</span>
                      <span aria-hidden="true">·</span>
                      <span>+{step.xpReward} XP</span>
                    </div>
                    <p className="text-sm font-semibold text-white mt-0.5 truncate">
                      {step.title}
                    </p>
                    <p className="text-xs text-white/75 mt-0.5 line-clamp-1">{step.reason}</p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-[#E5B44F] shrink-0 group-hover:translate-x-0.5 transition-transform" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 4-column Key Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-[#17243A]/10 p-5">
          <span className="text-xs text-[#435066]">Vocabulary Learned</span>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-2xl font-semibold font-mono-tabular text-[#17243A]">
              {masteredVocab}
            </span>
            <span className="text-xs text-[#435066] font-mono-tabular">
              of {vocab.length} cards
            </span>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#17243A]/10 p-5">
          <span className="text-xs text-[#435066]">Grammar Mastered</span>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-2xl font-semibold font-mono-tabular text-[#17243A]">
              {masteredGrammar}
            </span>
            <span className="text-xs text-[#435066] font-mono-tabular">of 17 topics</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#17243A]/10 p-5">
          <span className="text-xs text-[#435066]">Pronunciation Avg</span>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-2xl font-semibold font-mono-tabular text-[#17243A]">
              {avgPronunciation !== null ? `${avgPronunciation}%` : '—'}
            </span>
            <span className="text-xs text-[#435066] font-mono-tabular">
              {pronImprovement !== null
                ? `${pronImprovement >= 0 ? '+' : ''}${pronImprovement}% trend`
                : `${pronunciations.length} checks`}
            </span>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#17243A]/10 p-5">
          <span className="text-xs text-[#435066]">Course Progress</span>
          <div className="mt-1 flex items-baseline justify-between">
            <span className="text-2xl font-semibold font-mono-tabular text-[#17243A]">
              {lessons.length > 0 ? `${courseCompletionPct}%` : '0'}
            </span>
            <span className="text-xs text-[#435066] font-mono-tabular">
              {lessons.length} {lessons.length === 1 ? 'lesson' : 'lessons'}
            </span>
          </div>
        </div>
      </div>

      {/* Quick-Access Learning Modules (6 Core Cards) */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between">
          <h2 className="font-display text-xl font-semibold text-[#17243A]">
            Training Studios
          </h2>
          <span className="text-xs text-[#435066]">
            Choose an active practice mode
          </span>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {QUICK_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.id}
                onClick={() => onNavigate(card.id)}
                className="bg-white rounded-2xl border border-[#17243A]/10 p-6 text-left hover:border-[#17243A]/30 hover:shadow-sm transition-all flex flex-col justify-between gap-4 group"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <Icon className={`w-5 h-5 ${card.accentColor}`} />
                    <ArrowRight className="w-4 h-4 text-[#435066] group-hover:text-[#17243A] group-hover:translate-x-0.5 transition-all" />
                  </div>
                  <h3 className="font-display text-lg font-semibold text-[#17243A]">
                    {card.title}
                  </h3>
                  <p className="text-sm text-[#435066] leading-relaxed">
                    {card.subtitle}
                  </p>
                </div>
                <span className="text-xs text-[#435066] font-mono-tabular pt-3 border-t border-[#17243A]/8">
                  {card.meta}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Bottom Split: Weekly Practice Chart + Ask Herr Otto Linguistic Coach */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-white rounded-2xl border border-[#17243A]/10 p-6 space-y-5">
          <div className="flex items-baseline justify-between">
            <div>
              <h3 className="font-display text-lg font-semibold text-[#17243A]">
                Weekly Practice Rhythm
              </h3>
              <p className="text-xs text-[#435066]">
                Minutes practiced each day (target {profile.dailyTargetMinutes} min)
              </p>
            </div>
            <span className="text-xs font-mono-tabular text-[#17243A] font-semibold">
              {weekly.reduce((a, b) => a + b, 0)} min total
            </span>
          </div>

          <div className="h-36 flex items-end justify-between gap-2 pt-4">
            {weekly.map((mins, idx) => {
              const hPct = Math.max(6, Math.round((mins / maxWeekVal) * 100));
              const isToday = idx === todayIdx;
              return (
                <div key={WEEK_LABELS[idx]} className="flex-1 flex flex-col items-center gap-2">
                  <span className="text-[11px] font-mono-tabular text-[#435066]">{mins}m</span>
                  <div className="w-full h-20 bg-[#F5F4EF] rounded-lg flex items-end overflow-hidden">
                    <div
                      className={`w-full rounded-t-md transition-all ${
                        isToday ? 'bg-[#D94B45]' : 'bg-[#17243A]/75'
                      }`}
                      style={{ height: `${hPct}%` }}
                    />
                  </div>
                  <span
                    className={`text-xs ${
                      isToday ? 'font-semibold text-[#17243A]' : 'text-[#435066]'
                    }`}
                  >
                    {WEEK_LABELS[idx]}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Ask Herr Otto: Active Linguistic Coach */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-[#17243A]/10 p-6 space-y-4">
          <div>
            <h3 className="font-display text-lg font-semibold text-[#17243A]">
              Ask Herr Otto About Any German Rule
            </h3>
            <p className="text-xs text-[#435066] mt-0.5">
              Never a bare translation—get clear structure, examples, and a quick check-your-understanding challenge.
            </p>
          </div>

          <form onSubmit={handleAskOtto} className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={ottoQuestion}
              onChange={(e) => setOttoQuestion(e.target.value)}
              placeholder='e.g. Why is it "ich gebe dem Mann" instead of "den Mann"?'
              className="flex-1 px-4 py-2.5 rounded-xl border border-[#17243A]/15 bg-[#F5F4EF]/50 text-sm focus:outline-none focus:ring-2 focus:ring-[#17243A]"
            />
            <button
              type="submit"
              disabled={ottoLoading || !ottoQuestion.trim()}
              className="px-5 py-2.5 rounded-xl bg-[#17243A] text-white text-sm font-medium hover:bg-[#17243A]/90 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {ottoLoading ? 'Thinking...' : 'Ask Herr Otto'}
            </button>
          </form>

          {ottoError && (
            <p className="text-xs text-[#D94B45]">{ottoError}</p>
          )}

          {ottoAnswer && (
            <div className="p-5 rounded-xl bg-[#F5F4EF] space-y-4">
              <p className="text-sm text-[#17243A] leading-relaxed">{ottoAnswer.explanation}</p>
              {ottoAnswer.linguisticTerms?.length > 0 && (
                <div className="text-xs text-[#435066]">
                  Key terms: {ottoAnswer.linguisticTerms.join(' · ')}
                </div>
              )}
              <div className="grid sm:grid-cols-2 gap-3">
                {ottoAnswer.examples.map((ex, i) => (
                  <div key={i} className="bg-white p-3 rounded-lg border border-[#17243A]/8 flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-[#17243A]">{ex.german}</p>
                      <p className="text-xs text-[#435066] mt-0.5">{ex.english}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => speakGerman(ex.german)}
                      aria-label={`Listen to ${ex.german}`}
                      className="p-1.5 rounded-lg hover:bg-[#F5F4EF] text-[#17243A] shrink-0"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
              {ottoAnswer.miniChallenge && (
                <div className="pt-3 border-t border-[#17243A]/10 space-y-2">
                  <p className="text-xs font-semibold text-[#17243A]">
                    Mini-Challenge: {ottoAnswer.miniChallenge.prompt}
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={challengeInput}
                      onChange={(e) => setChallengeInput(e.target.value)}
                      placeholder="Type your German answer..."
                      className="flex-1 px-3 py-2 rounded-lg border border-[#17243A]/15 bg-white text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const clean = (s: string) => s.trim().toLowerCase().replace(/[.!?]/g, '');
                        const ok = clean(challengeInput) === clean(ottoAnswer.miniChallenge.expectedAnswer);
                        setChallengeChecked(
                          ok
                            ? `Richtig! "${ottoAnswer.miniChallenge.expectedAnswer}" is spot on.`
                            : `Target answer: "${ottoAnswer.miniChallenge.expectedAnswer}" — Hint: ${ottoAnswer.miniChallenge.hint}`
                        );
                      }}
                      className="px-3.5 py-2 rounded-lg bg-[#17243A] text-white text-xs font-medium whitespace-nowrap"
                    >
                      Check
                    </button>
                  </div>
                  {challengeChecked && (
                    <p className="text-xs text-[#17243A] font-medium">{challengeChecked}</p>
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
