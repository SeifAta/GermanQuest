import { useRef, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  MessageSquare,
  Mic,
  Plus,
  Send,
  Square,
  Volume2,
} from 'lucide-react';
import {
  ConversationRecord,
  MistakeRecord,
  UserProfile,
  VocabCard,
} from '../types';
import { CONVERSATION_SCENARIOS } from '../data/curriculum';
import { api } from '../lib/api';
import { blobToBase64, getSupportedAudioMimeType, speakGerman } from '../lib/audio';
import {
  addVocabCardRecord,
  awardUserProgress,
  logOrIncrementMistake,
  saveConversationSummary,
} from '../lib/store';
import { HerrOttoAvatar } from './HerrOttoAvatar';

interface Props {
  profile: UserProfile;
  mistakes: MistakeRecord[];
  onSessionSaved: (record: ConversationRecord, profileUpdates: Partial<UserProfile>) => void;
  onMistakeLogged: (mistake: MistakeRecord) => void;
  onVocabAdded: (card: VocabCard) => void;
}

interface ChatTurn {
  id: string;
  role: 'ai' | 'user';
  text: string;
  englishHint?: string;
  showHint?: boolean;
  newWords?: Array<{ german: string; english: string }>;
  feedback?: {
    hasCorrection: boolean;
    correctedSentence: string;
    explanation: string;
    mistakeTopic: string;
  };
}

export function ConversationArena({
  profile,
  mistakes,
  onSessionSaved,
  onMistakeLogged,
  onVocabAdded,
}: Props) {
  const [selectedScenario, setSelectedScenario] = useState(CONVERSATION_SCENARIOS[0]);
  const [mode, setMode] = useState<'practice' | 'immersion'>('practice');
  const [active, setActive] = useState(false);
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Voice recording inside conversation
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  // End-of-conversation review
  const [reviewing, setReviewing] = useState(false);
  const [reviewReport, setReviewReport] = useState<{
    summaryNote: string;
    vocabularyLearned: string[];
    grammarMistakes: string[];
    incorrectConstructions: Array<{ original: string; improved: string; reason: string }>;
    alternativeExpressions: string[];
    threeRecommendations: string[];
  } | null>(null);

  const startConversation = async () => {
    setActive(true);
    setTurns([]);
    setReviewReport(null);
    setError(null);
    setSending(true);
    try {
      const res = await api.conversationTurn({
        scenario: selectedScenario.title,
        mode,
        level: profile.level,
        history: [],
        recentMistakes: mistakes.slice(0, 3).map((m) => `${m.topic}: ${m.expectedAnswer}`),
      });
      const firstTurn: ChatTurn = {
        id: `t_${Date.now()}`,
        role: 'ai',
        text: res.germanReply,
        englishHint: res.englishHint,
        newWords: res.newWords,
      };
      setTurns([firstTurn]);
      if (autoSpeak) {
        speakGerman(res.germanReply, { voice: 'Kore' }).catch(() => {});
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start conversation.');
      setActive(false);
    } finally {
      setSending(false);
    }
  };

  const sendMessage = async (textOverride?: string) => {
    const messageText = (textOverride ?? input).trim();
    if (!messageText || sending) return;
    if (!textOverride) setInput('');
    setError(null);

    const userTurn: ChatTurn = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: messageText,
    };
    const nextHistory = [...turns, userTurn];
    setTurns(nextHistory);
    setSending(true);

    try {
      const res = await api.conversationTurn({
        scenario: selectedScenario.title,
        mode,
        level: profile.level,
        userMessage: messageText,
        history: nextHistory.map((t) => ({ role: t.role, text: t.text })),
        recentMistakes: mistakes.slice(0, 3).map((m) => `${m.topic}: ${m.expectedAnswer}`),
      });

      const updatedHistory = [...nextHistory];
      if (mode === 'practice' && res.turnFeedback?.hasCorrection) {
        updatedHistory[updatedHistory.length - 1] = {
          ...userTurn,
          feedback: res.turnFeedback,
        };
        const logged = await logOrIncrementMistake(profile.uid, mistakes, {
          category: 'Grammar',
          topic: res.turnFeedback.mistakeTopic || selectedScenario.title,
          prompt: `Conversation (${selectedScenario.title})`,
          userAnswer: messageText,
          expectedAnswer: res.turnFeedback.correctedSentence,
          explanation: res.turnFeedback.explanation,
        });
        onMistakeLogged(logged.mistake);
      }

      const aiTurn: ChatTurn = {
        id: `a_${Date.now()}`,
        role: 'ai',
        text: res.germanReply,
        englishHint: res.englishHint,
        newWords: res.newWords,
      };
      setTurns([...updatedHistory, aiTurn]);
      if (autoSpeak) {
        speakGerman(res.germanReply, { voice: 'Kore' }).catch(() => {});
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Conversation turn failed.');
    } finally {
      setSending(false);
    }
  };

  const toggleVoiceInput = async () => {
    if (recording) {
      recorderRef.current?.stop();
      setRecording(false);
      return;
    }
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Microphone recording is unavailable in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = getSupportedAudioMimeType();
      const rec = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: mimeType });
        setTranscribing(true);
        try {
          const base64 = await blobToBase64(blob);
          const tr = await api.transcribeAudio(base64, mimeType);
          if (tr.transcript && tr.transcript !== '[inaudible]') {
            setInput((prev) => (prev ? `${prev} ${tr.transcript}` : tr.transcript));
          } else {
            setError('Could not hear speech clearly. Please speak closer or type your message.');
          }
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Audio transcription failed.');
        } finally {
          setTranscribing(false);
        }
      };
      recorderRef.current = rec;
      rec.start();
      setRecording(true);
    } catch {
      setError('Microphone permission denied. You can still type your German responses below.');
    }
  };

  const finishAndReview = async () => {
    if (turns.length < 2) return;
    setReviewing(true);
    setError(null);
    try {
      const report = await api.reviewConversation({
        scenario: selectedScenario.title,
        level: profile.level,
        history: turns.map((t) => ({ role: t.role, text: t.text })),
      });
      setReviewReport(report);

      for (const m of (report.mistakesToLog || []).slice(0, 3)) {
        const logged = await logOrIncrementMistake(profile.uid, mistakes, {
          category: m.category,
          topic: m.topic,
          prompt: m.prompt,
          userAnswer: m.userAnswer,
          expectedAnswer: m.expectedAnswer,
          explanation: m.explanation,
        });
        onMistakeLogged(logged.mistake);
      }

      const saved = await saveConversationSummary(profile.uid, {
        scenario: selectedScenario.title,
        mode,
        level: profile.level,
        turnsCount: turns.filter((t) => t.role === 'user').length,
        vocabularyLearned: report.vocabularyLearned || [],
        grammarMistakes: report.grammarMistakes || [],
        recommendations: report.threeRecommendations || [],
      });
      const profUp = await awardUserProgress(profile.uid, profile, {
        xp: 35,
        minutes: 5,
        conversationCompleted: true,
        badgeId: 'dialog-ready',
        missionStepCompleted: true,
      });
      onSessionSaved(saved, profUp);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate conversation review.');
    } finally {
      setReviewing(false);
    }
  };

  const saveWordToDeck = async (german: string, english: string) => {
    const card = await addVocabCardRecord(profile.uid, {
      german,
      english,
      article: '',
      plural: '',
      partOfSpeech: 'Phrase',
      category: 'Everyday life',
      example: '',
      exampleTranslation: '',
      lessonId: '',
    });
    onVocabAdded(card);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#D94B45]">Real-Life German Dialogue</p>
          <h1 className="font-display text-3xl font-semibold text-[#17243A]">
            Conversation Arena
          </h1>
          <p className="text-sm text-[#435066] mt-1 max-w-2xl">
            Practice complete German sentences with an adaptive partner calibrated to CEFR {profile.level}. Speak via microphone or type.
          </p>
        </div>

        {/* Mode Toggle */}
        <div className="flex items-center gap-1 p-1 bg-[#EAE8E0] rounded-xl w-fit">
          <button
            onClick={() => setMode('practice')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              mode === 'practice'
                ? 'bg-white text-[#17243A] shadow-sm'
                : 'text-[#435066] hover:text-[#17243A]'
            }`}
          >
            Practice Mode (Live Tips)
          </button>
          <button
            onClick={() => setMode('immersion')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              mode === 'immersion'
                ? 'bg-white text-[#17243A] shadow-sm'
                : 'text-[#435066] hover:text-[#17243A]'
            }`}
          >
            Immersion Mode
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Scenario Picker */}
        <aside className="lg:col-span-4 bg-white rounded-2xl border border-[#17243A]/10 p-5 space-y-3">
          <h2 className="font-display text-base font-semibold text-[#17243A]">
            10 Real-World Scenarios
          </h2>
          <div className="space-y-1.5 max-h-[540px] overflow-y-auto pr-1">
            {CONVERSATION_SCENARIOS.map((sc) => {
              const selected = selectedScenario.id === sc.id;
              return (
                <button
                  key={sc.id}
                  onClick={() => {
                    setSelectedScenario(sc);
                    setActive(false);
                    setTurns([]);
                    setReviewReport(null);
                  }}
                  className={`w-full text-left p-3 rounded-xl border transition-colors ${
                    selected
                      ? 'bg-[#17243A] text-white border-[#17243A]'
                      : 'bg-[#F5F4EF]/60 text-[#17243A] border-transparent hover:bg-[#EAE8E0]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold">{sc.title}</span>
                    <span className={`text-[11px] font-mono-tabular ${selected ? 'text-[#E5B44F]' : 'text-[#435066]'}`}>
                      {sc.level}
                    </span>
                  </div>
                  <p className={`text-xs mt-0.5 ${selected ? 'text-white/75' : 'text-[#435066]'}`}>
                    {sc.germanTitle} · {sc.role}
                  </p>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Dialogue Stage */}
        <div className="lg:col-span-8 space-y-6">
          <div className="bg-white rounded-2xl border border-[#17243A]/10 p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#17243A]/10">
              <div>
                <span className="text-xs text-[#435066]">
                  {selectedScenario.germanTitle} · {mode === 'practice' ? 'Practice Mode' : 'Immersion Mode'}
                </span>
                <h2 className="font-display text-xl font-semibold text-[#17243A]">
                  {selectedScenario.title}
                </h2>
              </div>

              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-2 text-xs text-[#435066] cursor-pointer mr-2">
                  <input
                    type="checkbox"
                    checked={autoSpeak}
                    onChange={(e) => setAutoSpeak(e.target.checked)}
                    className="accent-[#17243A]"
                  />
                  <span>Auto-play German</span>
                </label>

                {!active ? (
                  <button
                    onClick={startConversation}
                    disabled={sending}
                    className="px-5 py-2.5 rounded-xl bg-[#17243A] text-white text-xs font-medium hover:bg-[#17243A]/90 whitespace-nowrap"
                  >
                    Start Dialogue
                  </button>
                ) : (
                  <button
                    onClick={finishAndReview}
                    disabled={reviewing || turns.filter((t) => t.role === 'user').length === 0}
                    className="px-4 py-2 rounded-xl bg-[#D94B45] text-white text-xs font-medium hover:bg-[#c23e38] disabled:opacity-50 whitespace-nowrap"
                  >
                    {reviewing ? 'Preparing Review...' : 'Finish & Review'}
                  </button>
                )}
              </div>
            </div>

            {!active && !reviewReport && (
              <div className="py-12 text-center space-y-4">
                <div className="w-14 h-14 rounded-2xl bg-[#E8EEF4] mx-auto flex items-center justify-center">
                  <MessageSquare className="w-7 h-7 text-[#17243A]" />
                </div>
                <div className="max-w-md mx-auto space-y-1.5">
                  <h3 className="font-display text-lg font-semibold text-[#17243A]">
                    Roleplay: {selectedScenario.role}
                  </h3>
                  <p className="text-sm text-[#435066]">
                    {mode === 'practice'
                      ? 'Practice Mode gives you gentle German corrections right after each turn.'
                      : 'Immersion Mode keeps the German dialogue flowing uninterrupted until your end-of-session review.'}
                  </p>
                </div>
                <button
                  onClick={startConversation}
                  className="px-6 py-3 rounded-xl bg-[#17243A] text-white text-sm font-medium"
                >
                  Begin German Conversation
                </button>
              </div>
            )}

            {active && (
              <div className="space-y-4">
                <div className="space-y-4 max-h-[420px] overflow-y-auto pr-1">
                  {turns.map((turn) => (
                    <div
                      key={turn.id}
                      className={`flex flex-col ${
                        turn.role === 'user' ? 'items-end' : 'items-start'
                      }`}
                    >
                      <div
                        className={`max-w-[85%] rounded-2xl p-4 space-y-2 ${
                          turn.role === 'user'
                            ? 'bg-[#17243A] text-white'
                            : 'bg-[#F5F4EF] text-[#17243A]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <p className="text-sm leading-relaxed">{turn.text}</p>
                          {turn.role === 'ai' && (
                            <button
                              type="button"
                              onClick={() => speakGerman(turn.text, { voice: 'Kore' })}
                              className="p-1.5 rounded-lg bg-white border border-[#17243A]/10 shrink-0"
                              aria-label="Listen to German reply"
                            >
                              <Volume2 className="w-3.5 h-3.5 text-[#17243A]" />
                            </button>
                          )}
                        </div>

                        {turn.role === 'ai' && turn.englishHint && (
                          <div>
                            <button
                              type="button"
                              onClick={() =>
                                setTurns((prev) =>
                                  prev.map((t) =>
                                    t.id === turn.id ? { ...t, showHint: !t.showHint } : t
                                  )
                                )
                              }
                              className="text-[11px] text-[#435066] underline underline-offset-2"
                            >
                              {turn.showHint ? 'Hide English meaning' : 'Show English meaning'}
                            </button>
                            {turn.showHint && (
                              <p className="text-xs text-[#435066] mt-1">{turn.englishHint}</p>
                            )}
                          </div>
                        )}

                        {turn.role === 'ai' && turn.newWords && turn.newWords.length > 0 && (
                          <div className="pt-2 border-t border-[#17243A]/10 flex flex-wrap gap-2">
                            {turn.newWords.map((w, idx) => (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => saveWordToDeck(w.german, w.english)}
                                className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-lg bg-white border border-[#17243A]/12 text-[#17243A] hover:bg-[#E8EEF4]"
                              >
                                <Plus className="w-3 h-3 text-[#D94B45]" />
                                <span>
                                  {w.german} ({w.english})
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      {turn.feedback?.hasCorrection && (
                        <div className="mt-1.5 max-w-[85%] p-3 rounded-xl bg-[#E5B44F]/18 border border-[#E5B44F]/40 text-xs text-[#17243A] space-y-1">
                          <span className="font-semibold block">
                            Herr Otto tip · Better phrasing: “{turn.feedback.correctedSentence}”
                          </span>
                          <span className="text-[#435066] block">{turn.feedback.explanation}</span>
                        </div>
                      )}
                    </div>
                  ))}

                  {sending && (
                    <div className="flex items-center gap-2 text-xs text-[#435066]">
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Partner is responding in German...</span>
                    </div>
                  )}
                </div>

                {/* Message Composer with Mic & Text */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    sendMessage();
                  }}
                  className="pt-3 border-t border-[#17243A]/10 flex items-center gap-2"
                >
                  <button
                    type="button"
                    onClick={toggleVoiceInput}
                    disabled={transcribing}
                    title={recording ? 'Stop voice recording' : 'Speak German via microphone'}
                    className={`p-3 rounded-xl transition-colors shrink-0 ${
                      recording
                        ? 'bg-[#D94B45] text-white'
                        : 'bg-[#F5F4EF] border border-[#17243A]/15 text-[#17243A] hover:bg-[#EAE8E0]'
                    }`}
                  >
                    {transcribing ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : recording ? (
                      <Square className="w-4 h-4 fill-current" />
                    ) : (
                      <Mic className="w-4 h-4" />
                    )}
                  </button>

                  <input
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder={
                      recording
                        ? 'Listening to your German...'
                        : 'Write a complete German sentence...'
                    }
                    className="flex-1 px-4 py-2.5 rounded-xl border border-[#17243A]/15 bg-[#F5F4EF]/50 text-sm focus:outline-none focus:ring-2 focus:ring-[#17243A]"
                  />

                  <button
                    type="submit"
                    disabled={sending || !input.trim()}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#17243A] text-white text-sm font-medium disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <span>Send</span>
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>
              </div>
            )}

            {error && (
              <div className="p-3.5 rounded-xl bg-[#D94B45]/10 border border-[#D94B45]/30 text-xs text-[#992B26]">
                {error}
              </div>
            )}
          </div>

          {/* End-of-Conversation Comprehensive Review */}
          {reviewReport && (
            <div className="bg-white rounded-2xl border border-[#17243A]/10 p-6 sm:p-8 space-y-6">
              <div className="flex items-center gap-3 pb-4 border-b border-[#17243A]/10">
                <HerrOttoAvatar size="sm" />
                <div>
                  <h3 className="font-display text-xl font-semibold text-[#17243A]">
                    Herr Otto’s Dialogue Review
                  </h3>
                  <p className="text-xs text-[#435066]">{reviewReport.summaryNote}</p>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold text-[#17243A]">Vocabulary Used &amp; Learned</h4>
                  <ul className="list-disc pl-5 text-sm text-[#435066] space-y-1">
                    {(reviewReport.vocabularyLearned || []).map((v, i) => (
                      <li key={i}>{v}</li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-2">
                  <h4 className="text-xs font-semibold text-[#17243A]">Natural Alternative Expressions</h4>
                  <ul className="list-disc pl-5 text-sm text-[#435066] space-y-1">
                    {(reviewReport.alternativeExpressions || []).map((alt, i) => (
                      <li key={i}>{alt}</li>
                    ))}
                  </ul>
                </div>
              </div>

              {reviewReport.incorrectConstructions?.length > 0 && (
                <div className="space-y-2.5">
                  <h4 className="text-xs font-semibold text-[#D94B45]">
                    Sentence Constructions to Refine
                  </h4>
                  <div className="space-y-2">
                    {reviewReport.incorrectConstructions.map((item, i) => (
                      <div key={i} className="p-3.5 rounded-xl bg-[#F5F4EF] text-sm space-y-1">
                        <p className="text-[#435066] line-through">{item.original}</p>
                        <p className="font-semibold text-[#17243A]">{item.improved}</p>
                        <p className="text-xs text-[#435066]">{item.reason}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="p-4 rounded-xl bg-[#E8EEF4]/60 space-y-2">
                <h4 className="text-xs font-semibold text-[#17243A] flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-[#17243A]" />
                  <span>Three Recommendations for Next Time</span>
                </h4>
                <ol className="list-decimal pl-5 text-sm text-[#17243A] space-y-1">
                  {(reviewReport.threeRecommendations || []).map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ol>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
