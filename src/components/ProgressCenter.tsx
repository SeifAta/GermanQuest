import { ArrowRight, Clock, MessageSquare, Mic, Sparkles } from 'lucide-react';
import {
  AppSection,
  ConversationRecord,
  CourseLesson,
  GrammarProgress,
  MistakeRecord,
  PronunciationAttempt,
  UserProfile,
  VocabCard,
} from '../types';

interface Props {
  profile: UserProfile;
  lessons: CourseLesson[];
  vocab: VocabCard[];
  mistakes: MistakeRecord[];
  pronunciations: PronunciationAttempt[];
  grammarProgress: GrammarProgress[];
  conversations: ConversationRecord[];
  onNavigate: (section: AppSection) => void;
}

export function ProgressCenter({
  profile,
  lessons,
  vocab,
  mistakes,
  pronunciations,
  grammarProgress,
  conversations,
  onNavigate,
}: Props) {
  const masteredVocab = vocab.filter((v) => v.repetitions >= 2 && v.correctCount > v.incorrectCount).length;
  const totalExercisesDone =
    grammarProgress.reduce((a, g) => a + g.exercisesCompleted, 0) +
    pronunciations.length +
    conversations.length;

  const avgListening =
    profile.listeningAttempts > 0
      ? Math.round(profile.listeningScoreSum / profile.listeningAttempts)
      : null;

  const pronScores = profile.pronunciationScores || [];
  const latestPron = pronScores.length > 0 ? pronScores[pronScores.length - 1] : null;

  const topMistakes = [...mistakes]
    .filter((m) => m.masteryLevel < 100)
    .sort((a, b) => b.frequency - a.frequency)
    .slice(0, 5);

  const weakGrammar = [...grammarProgress]
    .filter((g) => g.masteryScore < 65)
    .sort((a, b) => a.masteryScore - b.masteryScore)
    .slice(0, 4);

  return (
    <div className="space-y-8">
      <div>
        <p className="text-xs font-medium text-[#D94B45]">Transparent Learning Analytics</p>
        <h1 className="font-display text-3xl font-semibold text-[#17243A]">
          Progress Center
        </h1>
        <p className="text-sm text-[#435066] mt-1 max-w-2xl">
          DeutschQuest separates exercise volume from demonstrated retention and accuracy—no inflated single-number fluency claims.
        </p>
      </div>

      {/* Distinction: Completed Activity vs Demonstrated Ability */}
      <div className="grid md:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-[#17243A]/10 p-6 space-y-4">
          <h2 className="font-display text-lg font-semibold text-[#17243A]">
            Completed Practice Activity
          </h2>
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div className="p-4 rounded-xl bg-[#F5F4EF]">
              <span className="text-xs text-[#435066] flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" /> Total Practice Time
              </span>
              <span className="text-2xl font-semibold font-mono-tabular text-[#17243A] mt-1 block">
                {profile.totalPracticeMinutes} min
              </span>
            </div>
            <div className="p-4 rounded-xl bg-[#F5F4EF]">
              <span className="text-xs text-[#435066]">Exercises &amp; Sessions</span>
              <span className="text-2xl font-semibold font-mono-tabular text-[#17243A] mt-1 block">
                {totalExercisesDone}
              </span>
            </div>
            <div className="p-4 rounded-xl bg-[#F5F4EF]">
              <span className="text-xs text-[#435066] flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5" /> Dialogues Finished
              </span>
              <span className="text-2xl font-semibold font-mono-tabular text-[#17243A] mt-1 block">
                {conversations.length}
              </span>
            </div>
            <div className="p-4 rounded-xl bg-[#F5F4EF]">
              <span className="text-xs text-[#435066]">Uploaded Lessons</span>
              <span className="text-2xl font-semibold font-mono-tabular text-[#17243A] mt-1 block">
                {lessons.length}
              </span>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#17243A]/10 p-6 space-y-4">
          <h2 className="font-display text-lg font-semibold text-[#17243A]">
            Demonstrated Language Ability
          </h2>
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div className="p-4 rounded-xl bg-[#E8EEF4]/60">
              <span className="text-xs text-[#435066]">SRS Retained Words</span>
              <span className="text-2xl font-semibold font-mono-tabular text-[#17243A] mt-1 block">
                {masteredVocab} / {vocab.length}
              </span>
            </div>
            <div className="p-4 rounded-xl bg-[#E8EEF4]/60">
              <span className="text-xs text-[#435066]">Grammar Topics &ge;70%</span>
              <span className="text-2xl font-semibold font-mono-tabular text-[#17243A] mt-1 block">
                {grammarProgress.filter((g) => g.masteryScore >= 70).length} / 17
              </span>
            </div>
            <div className="p-4 rounded-xl bg-[#E8EEF4]/60">
              <span className="text-xs text-[#435066] flex items-center gap-1.5">
                <Mic className="w-3.5 h-3.5" /> Latest Speech Clarity
              </span>
              <span className="text-2xl font-semibold font-mono-tabular text-[#17243A] mt-1 block">
                {latestPron !== null ? `${latestPron}%` : '—'}
              </span>
            </div>
            <div className="p-4 rounded-xl bg-[#E8EEF4]/60">
              <span className="text-xs text-[#435066]">Listening Recall Avg</span>
              <span className="text-2xl font-semibold font-mono-tabular text-[#17243A] mt-1 block">
                {avgListening !== null ? `${avgListening}%` : '—'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Weak Topics & Recommended Next Practice */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-white rounded-2xl border border-[#17243A]/10 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-[#17243A]">
              Most Frequent Mistakes &amp; Weak Spots
            </h2>
            <button
              onClick={() => onNavigate('mistakes')}
              className="text-xs font-medium text-[#D94B45] hover:underline"
            >
              Open Mistake Hunter
            </button>
          </div>

          {topMistakes.length === 0 && weakGrammar.length === 0 ? (
            <p className="text-sm text-[#435066]">
              No recurring weak spots recorded yet. Complete exercises in Grammar Detective or Pronunciation Lab to build diagnostic insights.
            </p>
          ) : (
            <div className="space-y-2.5">
              {topMistakes.map((m) => (
                <div
                  key={m.id}
                  className="p-4 rounded-xl bg-[#F5F4EF] flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <span className="text-xs font-semibold text-[#D94B45]">
                      {m.category} · {m.frequency}x
                    </span>
                    <p className="text-sm font-semibold text-[#17243A] truncate">{m.topic}</p>
                    <p className="text-xs text-[#435066] truncate">Target: {m.expectedAnswer}</p>
                  </div>
                  <span className="text-xs font-mono-tabular text-[#17243A] shrink-0">
                    {m.masteryLevel}% mastery
                  </span>
                </div>
              ))}
              {weakGrammar.map((g) => (
                <div
                  key={g.id}
                  className="p-4 rounded-xl bg-[#E8EEF4]/50 flex items-center justify-between gap-4"
                >
                  <div>
                    <span className="text-xs font-semibold text-[#17243A]">Grammar Topic</span>
                    <p className="text-sm font-semibold text-[#17243A]">{g.topicTitle}</p>
                  </div>
                  <span className="text-xs font-mono-tabular text-[#17243A]">
                    {g.masteryScore}%
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recommended Next Practice */}
        <div className="lg:col-span-5 bg-[#17243A] text-white rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-xs text-[#E5B44F] font-medium">
            <Sparkles className="w-4 h-4" />
            <span>Recommended Next Steps</span>
          </div>
          <h2 className="font-display text-xl font-semibold">Where to focus next</h2>

          <div className="space-y-3">
            <button
              onClick={() => onNavigate(topMistakes.length > 0 ? 'mistakes' : 'grammar')}
              className="w-full p-4 rounded-xl bg-white/10 hover:bg-white/15 text-left flex items-center justify-between gap-3"
            >
              <div>
                <span className="text-sm font-semibold block">
                  {topMistakes.length > 0
                    ? `Drill "${topMistakes[0].topic}"`
                    : 'Investigate Akkusativ & Articles'}
                </span>
                <span className="text-xs text-white/75">
                  {topMistakes.length > 0
                    ? 'Directly target your highest-frequency slip'
                    : 'Build case mastery through discovery'}
                </span>
              </div>
              <ArrowRight className="w-4 h-4 text-[#E5B44F] shrink-0" />
            </button>

            <button
              onClick={() => onNavigate('pronunciation')}
              className="w-full p-4 rounded-xl bg-white/10 hover:bg-white/15 text-left flex items-center justify-between gap-3"
            >
              <div>
                <span className="text-sm font-semibold block">Record 3 German Sentences</span>
                <span className="text-xs text-white/75">
                  Track your clarity trend across attempts
                </span>
              </div>
              <ArrowRight className="w-4 h-4 text-[#E5B44F] shrink-0" />
            </button>

            <button
              onClick={() => onNavigate('conversation')}
              className="w-full p-4 rounded-xl bg-white/10 hover:bg-white/15 text-left flex items-center justify-between gap-3"
            >
              <div>
                <span className="text-sm font-semibold block">Try an Immersion Dialogue</span>
                <span className="text-xs text-white/75">
                  Put active vocabulary into natural conversation
                </span>
              </div>
              <ArrowRight className="w-4 h-4 text-[#E5B44F] shrink-0" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
