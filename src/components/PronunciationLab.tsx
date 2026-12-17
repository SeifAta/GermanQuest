import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  History,
  Loader2,
  Mic,
  Play,
  RotateCcw,
  Square,
  Volume2,
} from 'lucide-react';
import {
  CourseLesson,
  MistakeRecord,
  PronunciationAttempt,
  PronunciationDifficulty,
  PronunciationDimensions,
  UserProfile,
} from '../types';
import { PRONUNCIATION_PROMPTS } from '../data/curriculum';
import { api } from '../lib/api';
import { blobToBase64, getSupportedAudioMimeType, speakGerman } from '../lib/audio';
import { awardUserProgress, logOrIncrementMistake, savePronunciationRecord } from '../lib/store';
import { HerrOttoAvatar } from './HerrOttoAvatar';

interface Props {
  profile: UserProfile;
  lessons: CourseLesson[];
  history: PronunciationAttempt[];
  mistakes: MistakeRecord[];
  onAttemptSaved: (attempt: PronunciationAttempt, profileUpdates: Partial<UserProfile>) => void;
  onMistakeLogged: (mistake: MistakeRecord) => void;
}

const DIFFICULTIES: Array<{ id: PronunciationDifficulty; label: string }> = [
  { id: 'sounds', label: 'Individual sounds' },
  { id: 'words', label: 'Words' },
  { id: 'sentences', label: 'Short sentences' },
  { id: 'paragraphs', label: 'Paragraphs' },
  { id: 'spontaneous', label: 'Spontaneous' },
];

export function PronunciationLab({
  profile,
  lessons,
  history,
  mistakes,
  onAttemptSaved,
  onMistakeLogged,
}: Props) {
  const [difficulty, setDifficulty] = useState<PronunciationDifficulty>('sentences');
  const [targetText, setTargetText] = useState('Ich möchte einen Kaffee.');
  const [customInput, setCustomInput] = useState('');
  const [playingAudio, setPlayingAudio] = useState(false);

  // Recording state
  const [recording, setRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [micError, setMicError] = useState<string | null>(null);
  const [manualFallbackOpen, setManualFallbackOpen] = useState(false);
  const [manualTranscript, setManualTranscript] = useState('');

  // Analysis state
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [latestResult, setLatestResult] = useState<{
    recognizedText: string;
    targetText: string;
    intelligibilityScore: number;
    confidence: 'high' | 'medium' | 'low';
    uncertaintyNote?: string;
    understoodCorrectly: string;
    likelyIssues: string[];
    explanation: string;
    articulationTip: string;
    suggestedExercise: string;
    herrOttoEncouragement: string;
    dimensions: PronunciationDimensions;
  } | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    };
  }, [recordedUrl]);

  const filteredPresets = PRONUNCIATION_PROMPTS.filter((p) => p.difficulty === difficulty);
  const courseChallenges = lessons.flatMap((l) =>
    (l.pronunciationChallenges || []).map((c) => ({ ...c, lessonTitle: l.title }))
  );

  const handleSelectDifficulty = (diff: PronunciationDifficulty) => {
    setDifficulty(diff);
    const first = PRONUNCIATION_PROMPTS.find((p) => p.difficulty === diff);
    if (first) setTargetText(first.text);
    setLatestResult(null);
    setRecordedBlob(null);
    setAnalysisError(null);
  };

  const handleListen = async (slow = false) => {
    setPlayingAudio(true);
    try {
      await speakGerman(targetText, { slow, voice: 'Kore' });
    } finally {
      setPlayingAudio(false);
    }
  };

  const startRecording = async () => {
    setMicError(null);
    setAnalysisError(null);
    setRecordedBlob(null);
    if (recordedUrl) {
      URL.revokeObjectURL(recordedUrl);
      setRecordedUrl(null);
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setMicError('Microphone recording is not supported in this browser. Use the manual text check below.');
      setManualFallbackOpen(true);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = getSupportedAudioMimeType();
      const recorder = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: mimeType });
        setRecordedBlob(blob);
        setRecordedUrl(URL.createObjectURL(blob));
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setRecordingSec(0);
      timerRef.current = window.setInterval(() => {
        setRecordingSec((s) => s + 1);
      }, 1000);
    } catch {
      setMicError(
        'Microphone permission was denied or no microphone was detected. Allow microphone access in your browser settings, or use the text fallback below.'
      );
      setManualFallbackOpen(true);
    }
  };

  const stopRecording = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setRecording(false);
  };

  const analyzeAttempt = async () => {
    if (!recordedBlob && !manualTranscript.trim()) {
      setAnalysisError('Please record your voice first before requesting feedback.');
      return;
    }
    setAnalyzing(true);
    setAnalysisError(null);
    try {
      let audioBase64: string | undefined;
      let mimeType: string | undefined;
      if (recordedBlob) {
        audioBase64 = await blobToBase64(recordedBlob);
        mimeType = recordedBlob.type || 'audio/webm';
      }

      const raw = (await api.analyzePronunciation({
        targetText,
        difficulty,
        level: profile.level,
        explanationLanguage: profile.explanationLanguage,
        audioBase64,
        mimeType,
        manualTranscript: !recordedBlob ? manualTranscript.trim() : undefined,
      })) as Record<string, unknown>;

      const resultObj = {
        recognizedText: String(raw.recognizedText || ''),
        targetText: String(raw.targetText || targetText),
        intelligibilityScore: Number(raw.intelligibilityScore) || 70,
        confidence: (['high', 'medium', 'low'].includes(String(raw.confidence))
          ? String(raw.confidence)
          : 'medium') as 'high' | 'medium' | 'low',
        uncertaintyNote: String(raw.uncertaintyNote || ''),
        understoodCorrectly: String(raw.understoodCorrectly || ''),
        likelyIssues: Array.isArray(raw.likelyIssues) ? raw.likelyIssues.map(String) : [],
        explanation: String(raw.explanation || ''),
        articulationTip: String(raw.articulationTip || ''),
        suggestedExercise: String(raw.suggestedExercise || ''),
        herrOttoEncouragement: String(raw.herrOttoEncouragement || ''),
        dimensions: (raw.dimensions || {}) as PronunciationDimensions,
      };

      setLatestResult(resultObj);

      const saved = await savePronunciationRecord(profile.uid, {
        targetText: resultObj.targetText,
        recognizedText: resultObj.recognizedText,
        difficulty,
        intelligibilityScore: resultObj.intelligibilityScore,
        confidence: resultObj.confidence,
        understoodCorrectly: resultObj.understoodCorrectly,
        likelyIssues: resultObj.likelyIssues,
        explanation: resultObj.explanation,
        articulationTip: resultObj.articulationTip,
        suggestedExercise: resultObj.suggestedExercise,
        dimensions: resultObj.dimensions,
      });

      const profUpdates = await awardUserProgress(profile.uid, profile, {
        xp: 20,
        minutes: 3,
        pronunciationScore: resultObj.intelligibilityScore,
        badgeId: 'first-voice',
        missionStepCompleted: true,
      });
      onAttemptSaved(saved, profUpdates);

      const mistakeInfo = raw.mistakeToLog as
        | { shouldLog?: boolean; topic?: string; expectedAnswer?: string; explanation?: string }
        | undefined;
      if (mistakeInfo?.shouldLog && mistakeInfo.topic) {
        const logged = await logOrIncrementMistake(profile.uid, mistakes, {
          category: 'Pronunciation',
          topic: mistakeInfo.topic,
          prompt: `Pronounce cleanly: "${resultObj.targetText}"`,
          userAnswer: resultObj.recognizedText,
          expectedAnswer: mistakeInfo.expectedAnswer || resultObj.targetText,
          explanation: mistakeInfo.explanation || resultObj.articulationTip,
        });
        onMistakeLogged(logged.mistake);
      }
    } catch (err) {
      setAnalysisError(
        err instanceof Error ? err.message : 'Unable to analyze pronunciation right now.'
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const confidenceBadgeText =
    latestResult?.confidence === 'high'
      ? 'High transcription clarity'
      : latestResult?.confidence === 'low'
        ? 'Low confidence — audio was quiet or ambiguous'
        : 'Moderate certainty — speech-to-text approximation';

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#D94B45]">Core Speaking Studio</p>
          <h1 className="font-display text-3xl font-semibold text-[#17243A]">
            Pronunciation Lab
          </h1>
          <p className="text-sm text-[#435066] mt-1 max-w-2xl">
            Listen to native Hochdeutsch, record your own voice, compare the verbatim speech recognition against your target, and drill tricky German sounds.
          </p>
        </div>

        {/* Difficulty Segmented Control */}
        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#EAE8E0] rounded-xl">
          {DIFFICULTIES.map((d) => (
            <button
              key={d.id}
              onClick={() => handleSelectDifficulty(d.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                difficulty === d.id
                  ? 'bg-white text-[#17243A] shadow-sm'
                  : 'text-[#435066] hover:text-[#17243A]'
              }`}
            >
              {d.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left: Target Prompt & Recording Console */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white rounded-2xl border border-[#17243A]/10 p-6 sm:p-8 space-y-6">
            <div className="space-y-2">
              <span className="text-xs font-medium text-[#435066]">Target German</span>
              <p className="font-display text-2xl sm:text-3xl font-semibold text-[#17243A] leading-snug">
                {targetText}
              </p>
              {filteredPresets.find((p) => p.text === targetText) && (
                <div className="text-xs text-[#435066] pt-1">
                  <span>{filteredPresets.find((p) => p.text === targetText)?.english}</span>
                  <span aria-hidden="true"> · </span>
                  <span className="font-medium text-[#D94B45]">
                    Focus: {filteredPresets.find((p) => p.text === targetText)?.focus}
                  </span>
                </div>
              )}
            </div>

            {/* Audio Playback & Recording Controls */}
            <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#17243A]/10">
              <button
                onClick={() => handleListen(false)}
                disabled={playingAudio}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#E8EEF4] text-[#17243A] text-sm font-medium hover:bg-[#dce5ef] transition-colors whitespace-nowrap shrink-0"
              >
                <Volume2 className="w-4 h-4" />
                <span>Listen (Natural)</span>
              </button>

              <button
                onClick={() => handleListen(true)}
                disabled={playingAudio}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#F5F4EF] border border-[#17243A]/12 text-[#17243A] text-sm font-medium hover:bg-[#EAE8E0] transition-colors whitespace-nowrap shrink-0"
              >
                <Volume2 className="w-4 h-4" />
                <span>Slow &amp; Clear</span>
              </button>

              {!recording ? (
                <button
                  onClick={startRecording}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#D94B45] text-white text-sm font-medium hover:bg-[#c23e38] transition-colors whitespace-nowrap shrink-0"
                >
                  <Mic className="w-4 h-4" />
                  <span>{recordedBlob ? 'Record Again' : 'Record Voice'}</span>
                </button>
              ) : (
                <button
                  onClick={stopRecording}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#17243A] text-white text-sm font-medium hover:bg-[#17243A]/90 transition-colors whitespace-nowrap shrink-0"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span className="font-mono-tabular">Stop Recording ({recordingSec}s)</span>
                </button>
              )}
            </div>

            {micError && (
              <div className="p-4 rounded-xl bg-[#E5B44F]/15 border border-[#E5B44F]/40 text-xs text-[#17243A] flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-[#D94B45] shrink-0 mt-0.5" />
                <span>{micError}</span>
              </div>
            )}

            {/* Playback & Submit Recorded Audio */}
            {recordedUrl && (
              <div className="p-4 rounded-xl bg-[#F5F4EF] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <Play className="w-4 h-4 text-[#17243A] shrink-0" />
                  <audio controls src={recordedUrl} className="h-9 max-w-[230px]" />
                </div>
                <button
                  onClick={analyzeAttempt}
                  disabled={analyzing}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#17243A] text-white text-sm font-medium hover:bg-[#17243A]/90 disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  {analyzing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Analyzing speech...</span>
                    </>
                  ) : (
                    <span>Analyze Pronunciation</span>
                  )}
                </button>
              </div>
            )}

            {/* Optional Fallback Input when Mic unavailable */}
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setManualFallbackOpen((v) => !v)}
                className="text-xs text-[#435066] hover:text-[#17243A] underline underline-offset-4"
              >
                {manualFallbackOpen
                  ? 'Hide text-only transcription check'
                  : 'No microphone right now? Test via phonetic/text check'}
              </button>
              {manualFallbackOpen && (
                <div className="mt-3 flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={manualTranscript}
                    onChange={(e) => setManualTranscript(e.target.value)}
                    placeholder="Type what you pronounced or heard..."
                    className="flex-1 px-3.5 py-2 rounded-xl border border-[#17243A]/15 text-sm"
                  />
                  <button
                    type="button"
                    onClick={analyzeAttempt}
                    disabled={analyzing || !manualTranscript.trim()}
                    className="px-4 py-2 rounded-xl bg-[#17243A] text-white text-xs font-medium disabled:opacity-50 whitespace-nowrap"
                  >
                    {analyzing ? 'Checking...' : 'Check Text Attempt'}
                  </button>
                </div>
              )}
            </div>

            {analysisError && (
              <div className="p-4 rounded-xl bg-[#D94B45]/10 border border-[#D94B45]/30 text-sm text-[#992B26]">
                {analysisError}
              </div>
            )}
          </div>

          {/* Feedback Output */}
          {latestResult && (
            <div className="bg-white rounded-2xl border border-[#17243A]/10 p-6 sm:p-8 space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#17243A]/10">
                <div className="flex items-center gap-3">
                  <HerrOttoAvatar size="sm" />
                  <div>
                    <h2 className="font-display text-xl font-semibold text-[#17243A]">
                      Herr Otto’s Feedback
                    </h2>
                    <p className="text-xs text-[#435066]">{confidenceBadgeText}</p>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-xs text-[#435066] block">Intelligibility</span>
                  <span className="text-2xl font-semibold font-mono-tabular text-[#17243A]">
                    {latestResult.intelligibilityScore}%
                  </span>
                </div>
              </div>

              {/* Side-by-side comparison */}
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl bg-[#F5F4EF]">
                  <span className="text-xs text-[#435066] block">Intended Target</span>
                  <p className="text-sm font-semibold text-[#17243A] mt-1">
                    {latestResult.targetText}
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-[#E8EEF4]/60">
                  <span className="text-xs text-[#435066] block">What Was Recognized</span>
                  <p className="text-sm font-semibold text-[#17243A] mt-1">
                    {latestResult.recognizedText}
                  </p>
                </div>
              </div>

              {latestResult.uncertaintyNote && (
                <p className="text-xs text-[#435066] bg-[#E5B44F]/15 px-4 py-2.5 rounded-xl">
                  Honest note: {latestResult.uncertaintyNote}
                </p>
              )}

              <div className="space-y-3 text-sm">
                <div>
                  <span className="font-semibold text-[#17243A]">Understood clearly: </span>
                  <span className="text-[#435066]">{latestResult.understoodCorrectly}</span>
                </div>

                {latestResult.likelyIssues.length > 0 && (
                  <div>
                    <span className="font-semibold text-[#D94B45] block mb-1">
                      Focus areas to refine:
                    </span>
                    <ul className="list-disc pl-5 space-y-1 text-[#17243A]">
                      {latestResult.likelyIssues.map((issue, idx) => (
                        <li key={idx}>{issue}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div>
                  <span className="font-semibold text-[#17243A] block mb-1">Explanation:</span>
                  <p className="text-[#435066] leading-relaxed">{latestResult.explanation}</p>
                </div>

                <div className="p-4 rounded-xl bg-[#F5F4EF] space-y-2">
                  <p className="text-xs font-semibold text-[#17243A]">
                    Practical Articulation Tip
                  </p>
                  <p className="text-sm text-[#17243A]">{latestResult.articulationTip}</p>
                </div>

                <div className="p-4 rounded-xl bg-[#E8EEF4]/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <span className="text-xs font-semibold text-[#17243A] block">
                      Recommended Repetition Exercise
                    </span>
                    <p className="text-sm text-[#17243A] mt-0.5">
                      {latestResult.suggestedExercise}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setTargetText(latestResult.suggestedExercise);
                      setRecordedBlob(null);
                      setLatestResult(null);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#17243A] text-white text-xs font-medium whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Practice This Next</span>
                  </button>
                </div>
              </div>

              {/* 8 Linguistic Dimensions */}
              <div className="pt-4 border-t border-[#17243A]/10">
                <h3 className="text-xs font-semibold text-[#435066] mb-3">
                  Qualitative Pronunciation Dimensions (No fabricated acoustic telemetry)
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  {[
                    ['Consonants', latestResult.dimensions?.consonantArticulation],
                    ['Vowels & Umlauts', latestResult.dimensions?.vowelArticulation],
                    ['Syllable Clarity', latestResult.dimensions?.syllableClarity],
                    ['Word Stress', latestResult.dimensions?.wordStress],
                    ['Sentence Rhythm', latestResult.dimensions?.sentenceRhythm],
                    ['Intonation', latestResult.dimensions?.intonation],
                    ['Speaking Pace', latestResult.dimensions?.speakingPace],
                    ['Intelligibility', latestResult.dimensions?.overallIntelligibility],
                  ].map(([label, val]) => (
                    <div key={label} className="p-2.5 rounded-lg bg-[#F5F4EF]">
                      <span className="text-[#435066] block">{label}</span>
                      <span className="font-semibold text-[#17243A] mt-0.5 block">
                        {val || 'Assessed'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right: Practice Queue, Custom Text & History */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white rounded-2xl border border-[#17243A]/10 p-6 space-y-4">
            <h2 className="font-display text-lg font-semibold text-[#17243A]">
              Choose Practice Target
            </h2>

            <div className="space-y-2">
              {filteredPresets.map((item) => {
                const active = targetText === item.text;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setTargetText(item.text);
                      setLatestResult(null);
                      setRecordedBlob(null);
                    }}
                    className={`w-full text-left p-3.5 rounded-xl border transition-colors ${
                      active
                        ? 'bg-[#17243A] text-white border-[#17243A]'
                        : 'bg-[#F5F4EF]/70 text-[#17243A] border-[#17243A]/10 hover:bg-[#EAE8E0]'
                    }`}
                  >
                    <p className="text-sm font-semibold">{item.text}</p>
                    <p className={`text-xs mt-0.5 ${active ? 'text-white/75' : 'text-[#435066]'}`}>
                      {item.focus}
                    </p>
                  </button>
                );
              })}
            </div>

            {courseChallenges.length > 0 && (
              <div className="pt-3 border-t border-[#17243A]/10 space-y-2">
                <p className="text-xs font-semibold text-[#17243A]">
                  From Your Uploaded Course Lessons
                </p>
                {courseChallenges.slice(0, 4).map((c, idx) => (
                  <button
                    key={idx}
                    onClick={() => {
                      setTargetText(c.phrase);
                      setLatestResult(null);
                      setRecordedBlob(null);
                    }}
                    className="w-full text-left p-3 rounded-xl bg-[#E8EEF4]/60 hover:bg-[#E8EEF4] text-xs transition-colors"
                  >
                    <span className="font-semibold text-[#17243A] block">{c.phrase}</span>
                    <span className="text-[#435066]">
                      {c.focusSound} · {c.lessonTitle}
                    </span>
                  </button>
                ))}
              </div>
            )}

            <div className="pt-3 border-t border-[#17243A]/10 space-y-2">
              <label htmlFor="custom-pron" className="text-xs font-semibold text-[#17243A] block">
                Or practice your own German sentence
              </label>
              <div className="flex gap-2">
                <input
                  id="custom-pron"
                  type="text"
                  value={customInput}
                  onChange={(e) => setCustomInput(e.target.value)}
                  placeholder="e.g. Entschuldigung, wie spät ist es?"
                  className="flex-1 px-3 py-2 rounded-xl border border-[#17243A]/15 text-sm"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (customInput.trim()) {
                      setTargetText(customInput.trim());
                      setCustomInput('');
                      setLatestResult(null);
                      setRecordedBlob(null);
                    }
                  }}
                  className="px-3.5 py-2 rounded-xl bg-[#17243A] text-white text-xs font-medium whitespace-nowrap"
                >
                  Load
                </button>
              </div>
            </div>
          </div>

          {/* Pronunciation History */}
          <div className="bg-white rounded-2xl border border-[#17243A]/10 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-[#17243A] flex items-center gap-2">
                <History className="w-4 h-4 text-[#435066]" />
                <span>Pronunciation History</span>
              </h2>
              <span className="text-xs font-mono-tabular text-[#435066]">
                {history.length} saved
              </span>
            </div>

            {history.length === 0 ? (
              <p className="text-xs text-[#435066]">
                Your recorded attempts will appear here so you can track intelligibility and recurring sound patterns over time.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                {history.slice(0, 12).map((item) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-xl bg-[#F5F4EF]/70 border border-[#17243A]/8 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#17243A] truncate">
                        {item.targetText}
                      </p>
                      <p className="text-[11px] text-[#435066] truncate mt-0.5">
                        Heard: “{item.recognizedText}” · {item.confidence} confidence
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-mono-tabular font-semibold text-[#17243A] shrink-0">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#E5B44F]" />
                      {item.intelligibilityScore}%
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
