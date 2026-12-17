import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  SearchCheck,
  Sparkles,
  Volume2,
  XCircle,
} from 'lucide-react';
import { MistakeCategory, MistakeRecord, UserProfile } from '../types';
import { api } from '../lib/api';
import { speakGerman } from '../lib/audio';
import { awardUserProgress, recordMistakePracticeResult } from '../lib/store';
import { HerrOttoAvatar } from './HerrOttoAvatar';

interface Props {
  profile: UserProfile;
  mistakes: MistakeRecord[];
  onMistakeUpdated: (updated: MistakeRecord, profileUpdates?: Partial<UserProfile>) => void;
}

const CATEGORIES: Array<'All' | 'Due Now' | MistakeCategory> = [
  'All',
  'Due Now',
  'Grammar',
  'Vocabulary',
  'Pronunciation',
  'Word order',
  'Spelling',
  'Listening comprehension',
];

export function MistakeHunter({ profile, mistakes, onMistakeUpdated }: Props) {
  const [filter, setFilter] = useState<'All' | 'Due Now' | MistakeCategory>('All');
  const [loadingDrills, setLoadingDrills] = useState(false);
  const [coachNote, setCoachNote] = useState('');
  const [drills, setDrills] = useState<
    Array<{
      mistakeId: string;
      topic: string;
      prompt: string;
      expectedAnswer: string;
      hint: string;
    }>
  >([]);
  const [drillAnswers, setDrillAnswers] = useState<Record<number, string>>({});
  const [drillResults, setDrillResults] = useState<
    Record<number, { isCorrect: boolean; explanation: string }>
  >({});
  const [checkingIdx, setCheckingIdx] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const now = Date.now();
  const filteredMistakes = useMemo(() => {
    let list = mistakes;
    if (filter === 'Due Now') {
      list = mistakes.filter((m) => m.nextReviewAt <= now && m.masteryLevel < 100);
    } else if (filter !== 'All') {
      list = mistakes.filter((m) => m.category === filter);
    }
    return [...list].sort((a, b) => b.frequency - a.frequency);
  }, [mistakes, filter, now]);

  const dueMistakes = mistakes.filter((m) => m.nextReviewAt <= now && m.masteryLevel < 100);

  const startFocusedChallenge = async () => {
    const targets = (dueMistakes.length > 0 ? dueMistakes : filteredMistakes).slice(0, 4);
    if (targets.length === 0) return;

    setLoadingDrills(true);
    setError(null);
    setDrills([]);
    setDrillAnswers({});
    setDrillResults({});

    try {
      const res = await api.generateMistakeDrills({
        mistakes: targets.map((m) => ({
          id: m.id,
          category: m.category,
          topic: m.topic,
          prompt: m.prompt,
          expectedAnswer: m.expectedAnswer,
        })),
        level: profile.level,
      });
      setCoachNote(res.coachNote);
      setDrills(res.drills || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not build Mistake Hunter drills.');
    } finally {
      setLoadingDrills(false);
    }
  };

  const checkDrill = async (idx: number) => {
    const drill = drills[idx];
    const ans = (drillAnswers[idx] || '').trim();
    if (!drill || !ans) return;

    setCheckingIdx(idx);
    try {
      const evalRes = await api.evaluateGrammarAnswer({
        mode: 'exercise',
        topicTitle: drill.topic,
        prompt: drill.prompt,
        userAnswer: ans,
        expectedAnswer: drill.expectedAnswer,
        level: profile.level,
        explanationLanguage: profile.explanationLanguage,
      });

      setDrillResults((prev) => ({
        ...prev,
        [idx]: { isCorrect: evalRes.isCorrect, explanation: evalRes.explanation },
      }));

      const targetMistake = mistakes.find((m) => m.id === drill.mistakeId);
      if (targetMistake) {
        const updates = await recordMistakePracticeResult(
          profile.uid,
          targetMistake,
          evalRes.isCorrect
        );
        const profUp = await awardUserProgress(profile.uid, profile, {
          xp: evalRes.isCorrect ? 18 : 5,
          minutes: 2,
          badgeId: evalRes.isCorrect ? 'mistake-fixer' : undefined,
          missionStepCompleted: true,
        });
        onMistakeUpdated({ ...targetMistake, ...updates }, profUp);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to evaluate drill.');
    } finally {
      setCheckingIdx(null);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#D94B45]">Spaced-Repetition Weakness Repair</p>
          <h1 className="font-display text-3xl font-semibold text-[#17243A]">
            Mistake Hunter
          </h1>
          <p className="text-sm text-[#435066] mt-1 max-w-2xl">
            Every grammar slip, word-order mix-up, or pronunciation snag is tracked here. Concepts require repeated correct revisions across spaced intervals before reaching 100% mastery.
          </p>
        </div>

        <button
          onClick={startFocusedChallenge}
          disabled={loadingDrills || mistakes.length === 0}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#17243A] text-white text-xs font-medium hover:bg-[#17243A]/90 disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          {loadingDrills ? (
            <Loader2 className="w-4 h-4 animate-spin text-[#E5B44F]" />
          ) : (
            <Sparkles className="w-4 h-4 text-[#E5B44F]" />
          )}
          <span>Launch Focused Drill ({dueMistakes.length || filteredMistakes.length} ready)</span>
        </button>
      </div>

      {/* Category Filter */}
      <div className="flex flex-wrap gap-1.5">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            onClick={() => setFilter(cat)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              filter === cat
                ? 'bg-[#17243A] text-white'
                : 'bg-white border border-[#17243A]/12 text-[#435066] hover:text-[#17243A]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-[#D94B45]/10 border border-[#D94B45]/30 text-sm text-[#992B26]">
          {error}
        </div>
      )}

      {/* Focused Challenge Area */}
      {drills.length > 0 && (
        <div className="bg-white rounded-2xl border border-[#17243A]/10 p-6 sm:p-8 space-y-5">
          <div className="flex items-center gap-3 pb-4 border-b border-[#17243A]/10">
            <HerrOttoAvatar size="sm" />
            <div>
              <h2 className="font-display text-xl font-semibold text-[#17243A]">
                Herr Otto’s Targeted Repair Challenge
              </h2>
              <p className="text-xs text-[#435066]">{coachNote}</p>
            </div>
          </div>

          <div className="space-y-4">
            {drills.map((d, idx) => {
              const res = drillResults[idx];
              return (
                <div key={idx} className="p-5 rounded-xl bg-[#F5F4EF] space-y-3">
                  <div className="flex items-center justify-between text-xs text-[#435066]">
                    <span className="font-semibold text-[#17243A]">{d.topic}</span>
                    <span>Hint: {d.hint}</span>
                  </div>
                  <p className="text-sm font-semibold text-[#17243A]">{d.prompt}</p>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      disabled={Boolean(res)}
                      value={drillAnswers[idx] || ''}
                      onChange={(e) =>
                        setDrillAnswers((prev) => ({ ...prev, [idx]: e.target.value }))
                      }
                      placeholder="Type your corrected German..."
                      className="flex-1 px-3.5 py-2 rounded-xl border border-[#17243A]/15 bg-white text-sm"
                    />
                    {!res && (
                      <button
                        type="button"
                        onClick={() => checkDrill(idx)}
                        disabled={checkingIdx === idx || !(drillAnswers[idx] || '').trim()}
                        className="px-4 py-2 rounded-xl bg-[#17243A] text-white text-xs font-medium disabled:opacity-50 whitespace-nowrap"
                      >
                        {checkingIdx === idx ? 'Checking...' : 'Check'}
                      </button>
                    )}
                  </div>

                  {res && (
                    <div className="pt-2 text-xs space-y-1">
                      <div className="flex items-center gap-1.5 font-semibold text-[#17243A]">
                        {res.isCorrect ? (
                          <CheckCircle2 className="w-4 h-4 text-[#17243A]" />
                        ) : (
                          <XCircle className="w-4 h-4 text-[#D94B45]" />
                        )}
                        <span>
                          {res.isCorrect
                            ? 'Well corrected! Spaced interval increased.'
                            : `Target: "${d.expectedAnswer}"`}
                        </span>
                      </div>
                      <p className="text-[#435066]">{res.explanation}</p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tracked Mistakes Table / Cards */}
      {filteredMistakes.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#17243A]/10 p-12 text-center space-y-3">
          <SearchCheck className="w-8 h-8 text-[#435066] mx-auto" />
          <h2 className="font-display text-lg font-semibold text-[#17243A]">
            No mistakes logged in this filter yet
          </h2>
          <p className="text-sm text-[#435066] max-w-md mx-auto">
            As you practice in Grammar Detective, Pronunciation Lab, Vocabulary Quest, or Conversation Arena, any tricky mistakes will be captured here automatically.
          </p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {filteredMistakes.map((m) => (
            <div
              key={m.id}
              className="bg-white rounded-2xl border border-[#17243A]/10 p-5 space-y-3 flex flex-col justify-between"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs text-[#435066]">
                  <span className="font-semibold text-[#D94B45]">
                    {m.category} · {m.frequency}x encountered
                  </span>
                  <span className="font-mono-tabular">
                    {m.successfulCorrections} repairs · {m.masteryLevel}% mastery
                  </span>
                </div>

                <h3 className="font-display text-base font-semibold text-[#17243A]">
                  {m.topic}
                </h3>
                <p className="text-xs text-[#435066]">{m.prompt}</p>

                <div className="p-3 rounded-xl bg-[#F5F4EF] text-xs space-y-1">
                  {m.userAnswer && (
                    <p className="text-[#435066]">
                      Your attempt: <span className="line-through">{m.userAnswer}</span>
                    </p>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-[#17243A]">
                      Target: {m.expectedAnswer}
                    </p>
                    <button
                      type="button"
                      onClick={() => speakGerman(m.expectedAnswer)}
                      className="p-1 rounded hover:bg-white shrink-0"
                    >
                      <Volume2 className="w-3.5 h-3.5 text-[#17243A]" />
                    </button>
                  </div>
                  <p className="text-[#435066] pt-1">{m.explanation}</p>
                </div>
              </div>

              <div className="pt-2">
                <div className="w-full h-1.5 bg-[#EAE8E0] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#17243A] transition-all"
                    style={{ width: `${m.masteryLevel}%` }}
                  />
                </div>
                <div className="flex justify-between text-[11px] text-[#435066] font-mono-tabular mt-1">
                  <span>
                    Last seen: {new Date(m.lastOccurrenceAt).toLocaleDateString()}
                  </span>
                  <span>
                    {m.nextReviewAt <= now ? 'Ready for review' : `Next review in ${m.intervalDays}d`}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
