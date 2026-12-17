import { useState } from 'react';
import { Check, Upload, FileText, ArrowRight, Loader2 } from 'lucide-react';
import { CEFRLevel, CourseLesson, UserProfile } from '../types';
import { HerrOttoAvatar } from './HerrOttoAvatar';
import { api } from '../lib/api';
import { createLessonRecord, seedStarterVocabIfEmpty, updateOnboardingProfile } from '../lib/store';

interface Props {
  profile: UserProfile;
  onComplete: (updated: Partial<UserProfile>, createdLesson?: CourseLesson) => void;
}

const LEVELS: Array<{ value: CEFRLevel; label: string; desc: string }> = [
  { value: 'A0', label: 'A0', desc: 'Complete beginner' },
  { value: 'A1', label: 'A1', desc: 'Foundational basics' },
  { value: 'A2', label: 'A2', desc: 'Everyday routines' },
  { value: 'B1', label: 'B1', desc: 'Independent speaker' },
  { value: 'B2', label: 'B2', desc: 'Upper intermediate' },
  { value: 'C1', label: 'C1', desc: 'Advanced fluency' },
  { value: 'C2', label: 'C2', desc: 'Near-native mastery' },
  { value: 'unsure', label: 'Unsure', desc: 'Let Herr Otto adapt' },
];

export function OnboardingView({ profile, onComplete }: Props) {
  const [level, setLevel] = useState<CEFRLevel>(profile.level || 'A1');
  const [primaryGoal, setPrimaryGoal] = useState(
    profile.primaryGoal || 'Speak German confidently in my course and daily life'
  );
  const [explanationLanguage, setExplanationLanguage] = useState(
    profile.explanationLanguage || 'English'
  );
  const [dailyTargetMinutes, setDailyTargetMinutes] = useState(profile.dailyTargetMinutes || 15);
  const [currentCourseTopics, setCurrentCourseTopics] = useState(profile.currentCourseTopics || '');
  const [preferredAccent, setPreferredAccent] = useState(
    profile.preferredAccent || 'Standard German / Hochdeutsch'
  );

  // Immediate optional course notes upload
  const [courseNotesText, setCourseNotesText] = useState('');
  const [courseFile, setCourseFile] = useState<{ name: string; mimeType: string; base64: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      setError('Please choose a file smaller than 8 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      setCourseFile({ name: file.name, mimeType: file.type || 'text/plain', base64 });
      setError(null);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await updateOnboardingProfile(profile.uid, {
        level,
        primaryGoal,
        explanationLanguage,
        dailyTargetMinutes,
        currentCourseTopics,
        preferredAccent,
        onboardingComplete: true,
      });

      await seedStarterVocabIfEmpty(profile.uid);

      let createdLesson: CourseLesson | undefined;
      if (courseNotesText.trim() || courseFile) {
        const extracted = await api.extractCourseMaterial({
          level,
          textContent: courseNotesText.trim() || undefined,
          fileBase64: courseFile?.base64,
          mimeType: courseFile?.mimeType,
          sourceLabel: courseFile?.name || 'Onboarding Course Notes',
        });
        createdLesson = await createLessonRecord(profile.uid, {
          title: String(extracted.title || 'My First Course Lesson'),
          sourceType: (extracted.sourceType as CourseLesson['sourceType']) || 'notes',
          sourceLabel: String(extracted.sourceLabel || 'Onboarding Notes'),
          rawExcerpt: String(extracted.rawExcerpt || ''),
          explanation: String(extracted.explanation || ''),
          aiNotes: String(extracted.aiNotes || ''),
          vocabulary: Array.isArray(extracted.vocabulary) ? extracted.vocabulary : [],
          grammarRules: Array.isArray(extracted.grammarRules) ? extracted.grammarRules : [],
          exampleSentences: Array.isArray(extracted.exampleSentences) ? extracted.exampleSentences : [],
          verbConjugations: Array.isArray(extracted.verbConjugations) ? extracted.verbConjugations : [],
          importantExpressions: Array.isArray(extracted.importantExpressions) ? extracted.importantExpressions : [],
          commonMistakes: Array.isArray(extracted.commonMistakes) ? extracted.commonMistakes : [],
          pronunciationChallenges: Array.isArray(extracted.pronunciationChallenges)
            ? extracted.pronunciationChallenges
            : [],
          completedSections: [],
          assessmentScore: 0,
        });
      }

      onComplete(
        {
          level,
          primaryGoal,
          explanationLanguage,
          dailyTargetMinutes,
          currentCourseTopics,
          preferredAccent,
          onboardingComplete: true,
        },
        createdLesson
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save your learning profile.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F4EF] py-10 px-4 sm:px-6">
      <div className="max-w-3xl mx-auto space-y-8">
        <div className="flex items-center gap-4 bg-white p-6 rounded-2xl border border-[#17243A]/10 shadow-sm">
          <HerrOttoAvatar size="lg" />
          <div>
            <p className="text-xs font-medium text-[#D94B45]">Willkommen bei DeutschQuest</p>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#17243A]">
              Let’s tailor your German coaching plan
            </h1>
            <p className="text-sm text-[#435066] mt-1">
              Herr Otto adapts exercises, vocabulary, and speaking pace to your real German course.
            </p>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-2xl border border-[#17243A]/10 shadow-sm p-6 sm:p-8 space-y-8"
        >
          {/* 1. German Level */}
          <div className="space-y-3">
            <label className="block text-sm font-semibold text-[#17243A]">
              1. What is your current German level?
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {LEVELS.map((item) => {
                const active = level === item.value;
                return (
                  <button
                    type="button"
                    key={item.value}
                    onClick={() => setLevel(item.value)}
                    className={`p-3 rounded-xl border text-left transition-colors ${
                      active
                        ? 'bg-[#17243A] text-white border-[#17243A]'
                        : 'bg-[#F5F4EF]/60 text-[#17243A] border-[#17243A]/12 hover:bg-[#EAE8E0]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-sm">{item.label}</span>
                      {active && <Check className="w-4 h-4 text-[#E5B44F]" />}
                    </div>
                    <span className={`text-xs block mt-0.5 ${active ? 'text-white/80' : 'text-[#435066]'}`}>
                      {item.desc}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Primary Goal & Explanation Language */}
          <div className="grid sm:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label htmlFor="primary-goal" className="block text-sm font-semibold text-[#17243A]">
                2. Primary learning goal
              </label>
              <input
                id="primary-goal"
                type="text"
                value={primaryGoal}
                onChange={(e) => setPrimaryGoal(e.target.value)}
                maxLength={200}
                required
                placeholder="e.g. Pass Goethe A2, prepare for studying in Munich"
                className="w-full px-4 py-2.5 rounded-xl border border-[#17243A]/15 bg-[#F5F4EF]/50 text-sm focus:outline-none focus:ring-2 focus:ring-[#17243A]"
              />
            </div>

            <div className="space-y-2">
              <label htmlFor="explanation-lang" className="block text-sm font-semibold text-[#17243A]">
                3. Preferred explanation language
              </label>
              <select
                id="explanation-lang"
                value={explanationLanguage}
                onChange={(e) => setExplanationLanguage(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-[#17243A]/15 bg-[#F5F4EF]/50 text-sm focus:outline-none focus:ring-2 focus:ring-[#17243A]"
              >
                <option value="English">English</option>
                <option value="German (Simple)">Simple German (Einfaches Deutsch)</option>
                <option value="Arabic">Arabic</option>
                <option value="Spanish">Spanish</option>
                <option value="French">French</option>
              </select>
            </div>
          </div>

          {/* 4. Daily Target & Accent */}
          <div className="grid sm:grid-cols-2 gap-6">
            <div className="space-y-2">
              <label htmlFor="daily-target" className="block text-sm font-semibold text-[#17243A]">
                4. Daily practice target ({dailyTargetMinutes} minutes)
              </label>
              <input
                id="daily-target"
                type="range"
                min={5}
                max={60}
                step={5}
                value={dailyTargetMinutes}
                onChange={(e) => setDailyTargetMinutes(Number(e.target.value))}
                className="w-full accent-[#17243A]"
              />
              <div className="flex justify-between text-xs text-[#435066] font-mono-tabular">
                <span>5 min</span>
                <span>15 min</span>
                <span>30 min</span>
                <span>60 min</span>
              </div>
            </div>

            <div className="space-y-2">
              <label htmlFor="accent-select" className="block text-sm font-semibold text-[#17243A]">
                5. Preferred pronunciation model
              </label>
              <select
                id="accent-select"
                value={preferredAccent}
                onChange={(e) => setPreferredAccent(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-[#17243A]/15 bg-[#F5F4EF]/50 text-sm focus:outline-none focus:ring-2 focus:ring-[#17243A]"
              >
                <option value="Standard German / Hochdeutsch">Standard German (Hochdeutsch)</option>
                <option value="Hochdeutsch — Slow & Clear">Hochdeutsch (Extra-clear learner pace)</option>
              </select>
            </div>
          </div>

          {/* 6. Current course topics */}
          <div className="space-y-2">
            <label htmlFor="course-topics" className="block text-sm font-semibold text-[#17243A]">
              6. What topics are you currently studying in class?
            </label>
            <input
              id="course-topics"
              type="text"
              value={currentCourseTopics}
              onChange={(e) => setCurrentCourseTopics(e.target.value)}
              maxLength={500}
              placeholder="e.g. Akkusativ articles, ordering food, modal verbs, Perfekt tense"
              className="w-full px-4 py-2.5 rounded-xl border border-[#17243A]/15 bg-[#F5F4EF]/50 text-sm focus:outline-none focus:ring-2 focus:ring-[#17243A]"
            />
          </div>

          {/* 7. Optional Immediate Course Upload */}
          <div className="p-5 rounded-xl bg-[#E8EEF4]/60 border border-[#17243A]/10 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="font-display text-base font-semibold text-[#17243A]">
                  Optional: Import your current course notes right now
                </h3>
                <p className="text-xs text-[#435066] mt-0.5">
                  Upload a PDF, textbook photo, or paste vocabulary/grammar notes so Herr Otto builds your first lesson immediately.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white border border-[#17243A]/15 text-xs font-medium text-[#17243A] hover:bg-[#F5F4EF] cursor-pointer whitespace-nowrap shrink-0">
                <Upload className="w-3.5 h-3.5" />
                <span>{courseFile ? 'Replace File' : 'Upload PDF / Image'}</span>
                <input
                  type="file"
                  accept=".pdf,.txt,.md,image/png,image/jpeg,image/webp"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>

            {courseFile && (
              <div className="flex items-center justify-between text-xs bg-white px-3.5 py-2 rounded-lg border border-[#17243A]/10">
                <span className="flex items-center gap-2 font-medium text-[#17243A]">
                  <FileText className="w-4 h-4 text-[#D94B45]" />
                  {courseFile.name}
                </span>
                <button
                  type="button"
                  onClick={() => setCourseFile(null)}
                  className="text-[#435066] hover:text-[#D94B45]"
                >
                  Remove
                </button>
              </div>
            )}

            <textarea
              rows={3}
              value={courseNotesText}
              onChange={(e) => setCourseNotesText(e.target.value)}
              placeholder="Or paste vocabulary lists, class examples, or grammar notes here..."
              className="w-full px-4 py-2.5 rounded-xl border border-[#17243A]/12 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#17243A]"
            />
          </div>

          {error && (
            <div className="p-4 rounded-xl bg-[#D94B45]/10 border border-[#D94B45]/30 text-sm text-[#992B26]">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-4 pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2.5 px-6 py-3 rounded-xl bg-[#17243A] text-white font-medium text-sm hover:bg-[#17243A]/90 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{courseFile || courseNotesText.trim() ? 'Extracting notes & building plan...' : 'Setting up your dashboard...'}</span>
                </>
              ) : (
                <>
                  <span>Start Learning with Herr Otto</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
