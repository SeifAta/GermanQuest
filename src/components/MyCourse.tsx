import { useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Edit3,
  FileText,
  Loader2,
  Plus,
  Save,
  Trash2,
  Upload,
  Volume2,
} from 'lucide-react';
import {
  CourseLesson,
  MistakeRecord,
  UserProfile,
  VocabCard,
} from '../types';
import { api } from '../lib/api';
import { speakGerman } from '../lib/audio';
import {
  addVocabCardRecord,
  awardUserProgress,
  createLessonRecord,
  logOrIncrementMistake,
  removeLessonRecord,
  updateLessonContent,
  updateLessonProgress,
} from '../lib/store';

interface Props {
  profile: UserProfile;
  lessons: CourseLesson[];
  mistakes: MistakeRecord[];
  onLessonCreated: (lesson: CourseLesson, profileUpdates: Partial<UserProfile>) => void;
  onLessonUpdated: (lesson: CourseLesson) => void;
  onLessonDeleted: (lessonId: string) => void;
  onVocabAdded: (card: VocabCard) => void;
  onMistakeLogged: (mistake: MistakeRecord) => void;
}

type LessonTab =
  | 'overview'
  | 'vocabulary'
  | 'grammar'
  | 'pronunciation'
  | 'exercises'
  | 'assessment';

export function MyCourse({
  profile,
  lessons,
  mistakes,
  onLessonCreated,
  onLessonUpdated,
  onLessonDeleted,
  onVocabAdded,
  onMistakeLogged,
}: Props) {
  const [selectedId, setSelectedId] = useState<string>(lessons[0]?.id || '');
  const [activeTab, setActiveTab] = useState<LessonTab>('overview');

  // Upload form
  const [showUpload, setShowUpload] = useState(lessons.length === 0);
  const [titleHint, setTitleHint] = useState('');
  const [textNotes, setTextNotes] = useState('');
  const [fileData, setFileData] = useState<{ name: string; mimeType: string; base64: string } | null>(
    null
  );
  const [extracting, setExtracting] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Editing extracted lesson
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editExplanation, setEditExplanation] = useState('');
  const [editAiNotes, setEditAiNotes] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Grounded Practice / Assessment
  const [practiceLoading, setPracticeLoading] = useState(false);
  const [questions, setQuestions] = useState<
    Array<{
      id: string;
      type: 'multiple-choice' | 'fill-blank' | 'translation';
      prompt: string;
      options?: string[];
      expectedAnswer: string;
      explanation: string;
      sourceTag: string;
    }>
  >([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [graded, setGraded] = useState(false);
  const [practiceError, setPracticeError] = useState<string | null>(null);

  const selectedLesson = lessons.find((l) => l.id === selectedId) || lessons[0] || null;

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 9 * 1024 * 1024) {
      setUploadError('File exceeds 9 MB limit. Please upload a smaller PDF or image.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const res = typeof reader.result === 'string' ? reader.result : '';
      const base64 = res.includes(',') ? res.split(',')[1] : res;
      setFileData({ name: file.name, mimeType: file.type || 'text/plain', base64 });
      setUploadError(null);
    };
    reader.readAsDataURL(file);
  };

  const handleExtract = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!textNotes.trim() && !fileData) {
      setUploadError('Please upload a PDF/image/text file or paste your course notes.');
      return;
    }
    setExtracting(true);
    setUploadError(null);
    try {
      const extracted = await api.extractCourseMaterial({
        title: titleHint.trim() || undefined,
        level: profile.level,
        textContent: textNotes.trim() || undefined,
        fileBase64: fileData?.base64,
        mimeType: fileData?.mimeType,
        sourceLabel: fileData?.name || titleHint.trim() || 'Pasted Course Notes',
      });

      const created = await createLessonRecord(profile.uid, {
        title: String(extracted.title || titleHint || 'Course Lesson'),
        sourceType: (extracted.sourceType as CourseLesson['sourceType']) || 'notes',
        sourceLabel: String(extracted.sourceLabel || 'Uploaded Notes'),
        rawExcerpt: String(extracted.rawExcerpt || ''),
        explanation: String(extracted.explanation || ''),
        aiNotes: String(extracted.aiNotes || ''),
        vocabulary: Array.isArray(extracted.vocabulary) ? extracted.vocabulary : [],
        grammarRules: Array.isArray(extracted.grammarRules) ? extracted.grammarRules : [],
        exampleSentences: Array.isArray(extracted.exampleSentences) ? extracted.exampleSentences : [],
        verbConjugations: Array.isArray(extracted.verbConjugations) ? extracted.verbConjugations : [],
        importantExpressions: Array.isArray(extracted.importantExpressions)
          ? extracted.importantExpressions
          : [],
        commonMistakes: Array.isArray(extracted.commonMistakes) ? extracted.commonMistakes : [],
        pronunciationChallenges: Array.isArray(extracted.pronunciationChallenges)
          ? extracted.pronunciationChallenges
          : [],
        completedSections: [],
        assessmentScore: 0,
      });

      const profUp = await awardUserProgress(profile.uid, profile, {
        xp: 25,
        minutes: 3,
        badgeId: 'course-grounded',
      });

      onLessonCreated(created, profUp);
      setSelectedId(created.id);
      setShowUpload(false);
      setTitleHint('');
      setTextNotes('');
      setFileData(null);
      setActiveTab('overview');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to extract course content.');
    } finally {
      setExtracting(false);
    }
  };

  const beginEdit = () => {
    if (!selectedLesson) return;
    setEditTitle(selectedLesson.title);
    setEditExplanation(selectedLesson.explanation || '');
    setEditAiNotes(selectedLesson.aiNotes || '');
    setEditing(true);
  };

  const saveEdit = async () => {
    if (!selectedLesson) return;
    setSavingEdit(true);
    try {
      await updateLessonContent(profile.uid, selectedLesson.id, {
        title: editTitle.trim() || selectedLesson.title,
        explanation: editExplanation,
        aiNotes: editAiNotes,
      });
      onLessonUpdated({
        ...selectedLesson,
        title: editTitle.trim() || selectedLesson.title,
        explanation: editExplanation,
        aiNotes: editAiNotes,
      });
      setEditing(false);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleLoadPractice = async (mode: 'exercises' | 'assessment') => {
    if (!selectedLesson) return;
    setPracticeLoading(true);
    setPracticeError(null);
    setQuestions([]);
    setAnswers({});
    setGraded(false);
    try {
      const res = await api.generateCoursePractice({
        lesson: selectedLesson as unknown as Record<string, unknown>,
        mode,
        level: profile.level,
      });
      setQuestions(res.questions || []);
    } catch (err) {
      setPracticeError(
        err instanceof Error ? err.message : 'Could not generate grounded practice.'
      );
    } finally {
      setPracticeLoading(false);
    }
  };

  const gradeQuestions = async (mode: 'exercises' | 'assessment') => {
    if (!selectedLesson || questions.length === 0) return;
    setGraded(true);
    let correctCount = 0;
    const norm = (s: string) => s.trim().toLowerCase().replace(/[.!?]/g, '');

    for (const q of questions) {
      const ans = answers[q.id] || '';
      const ok = norm(ans) === norm(q.expectedAnswer);
      if (ok) {
        correctCount++;
      } else {
        const logged = await logOrIncrementMistake(profile.uid, mistakes, {
          category: 'Grammar',
          topic: `${selectedLesson.title}: ${q.sourceTag}`,
          prompt: q.prompt,
          userAnswer: ans,
          expectedAnswer: q.expectedAnswer,
          explanation: q.explanation,
        });
        onMistakeLogged(logged.mistake);
      }
    }

    const score = Math.round((correctCount / questions.length) * 100);
    const nextSections = Array.from(
      new Set([...(selectedLesson.completedSections || []), mode])
    );
    await updateLessonProgress(profile.uid, selectedLesson.id, nextSections, score);
    onLessonUpdated({
      ...selectedLesson,
      completedSections: nextSections,
      assessmentScore: mode === 'assessment' ? score : selectedLesson.assessmentScore,
    });
    await awardUserProgress(profile.uid, profile, {
      xp: correctCount * 10 + 10,
      minutes: 4,
      missionStepCompleted: true,
    });
  };

  const importVocabToQuest = async (item: {
    german: string;
    english: string;
    article: string;
    plural: string;
    partOfSpeech: string;
    example: string;
  }) => {
    if (!selectedLesson) return;
    const card = await addVocabCardRecord(profile.uid, {
      german: item.german,
      english: item.english,
      article: item.article || '',
      plural: item.plural || '',
      partOfSpeech: item.partOfSpeech || 'Noun',
      category: 'Education',
      example: item.example || '',
      exampleTranslation: '',
      lessonId: selectedLesson.id,
    });
    onVocabAdded(card);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#D94B45]">Course-Grounded Learning</p>
          <h1 className="font-display text-3xl font-semibold text-[#17243A]">My Course</h1>
          <p className="text-sm text-[#435066] mt-1 max-w-2xl">
            Upload your German textbook pages, PDF lecture handouts, or class notes. DeutschQuest keeps extracted course facts separate from Herr Otto’s explanations.
          </p>
        </div>

        <button
          onClick={() => setShowUpload((v) => !v)}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#17243A] text-white text-xs font-medium hover:bg-[#17243A]/90 whitespace-nowrap shrink-0"
        >
          <Upload className="w-4 h-4 text-[#E5B44F]" />
          <span>{showUpload ? 'Close Uploader' : 'Upload Course Material'}</span>
        </button>
      </div>

      {/* Upload / Extraction Form */}
      {showUpload && (
        <form
          onSubmit={handleExtract}
          className="bg-white rounded-2xl border border-[#17243A]/10 p-6 sm:p-8 space-y-5"
        >
          <h2 className="font-display text-xl font-semibold text-[#17243A]">
            Import Lecture Notes, PDF, or Textbook Photo
          </h2>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#17243A] block">
                Lesson Title (optional)
              </label>
              <input
                type="text"
                value={titleHint}
                onChange={(e) => setTitleHint(e.target.value)}
                placeholder="e.g. Kapitel 4: Im Restaurant & Akkusativ"
                className="w-full px-4 py-2.5 rounded-xl border border-[#17243A]/15 text-sm"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#17243A] block">
                Upload PDF, Image, or Text File
              </label>
              <label className="flex items-center justify-between px-4 py-2.5 rounded-xl border border-dashed border-[#17243A]/25 bg-[#F5F4EF]/60 text-sm cursor-pointer hover:bg-[#EAE8E0]">
                <span className="truncate text-[#435066]">
                  {fileData ? fileData.name : 'Choose PDF, PNG, JPG, or TXT...'}
                </span>
                <Upload className="w-4 h-4 text-[#17243A] shrink-0" />
                <input
                  type="file"
                  accept=".pdf,.txt,.md,image/png,image/jpeg,image/webp"
                  onChange={handleFilePick}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#17243A] block">
              Paste Vocabulary Lists, Grammar Notes, or Example Sentences
            </label>
            <textarea
              rows={4}
              value={textNotes}
              onChange={(e) => setTextNotes(e.target.value)}
              placeholder="Paste your class notes here..."
              className="w-full px-4 py-3 rounded-xl border border-[#17243A]/15 text-sm"
            />
          </div>

          {uploadError && (
            <div className="p-3.5 rounded-xl bg-[#D94B45]/10 border border-[#D94B45]/30 text-xs text-[#992B26]">
              {uploadError}
            </div>
          )}

          <div className="flex justify-end gap-3">
            <button
              type="submit"
              disabled={extracting}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#17243A] text-white text-sm font-medium disabled:opacity-60"
            >
              {extracting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Extracting &amp; organizing lesson...</span>
                </>
              ) : (
                <span>Create Course Lesson</span>
              )}
            </button>
          </div>
        </form>
      )}

      {/* Lessons List + Structured Workspace */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <aside className="lg:col-span-4 bg-white rounded-2xl border border-[#17243A]/10 p-5 space-y-3">
          <h2 className="font-display text-base font-semibold text-[#17243A]">
            Uploaded Lessons ({lessons.length})
          </h2>

          {lessons.length === 0 ? (
            <p className="text-xs text-[#435066] py-4">
              No course materials uploaded yet. Add your textbook page or notes above to get started.
            </p>
          ) : (
            <div className="space-y-2">
              {lessons.map((lesson) => {
                const active = selectedLesson?.id === lesson.id;
                return (
                  <button
                    key={lesson.id}
                    onClick={() => {
                      setSelectedId(lesson.id);
                      setEditing(false);
                      setQuestions([]);
                      setActiveTab('overview');
                    }}
                    className={`w-full text-left p-3.5 rounded-xl border transition-colors ${
                      active
                        ? 'bg-[#17243A] text-white border-[#17243A]'
                        : 'bg-[#F5F4EF]/60 text-[#17243A] border-transparent hover:bg-[#EAE8E0]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold truncate">{lesson.title}</span>
                      <FileText className="w-3.5 h-3.5 shrink-0 opacity-70" />
                    </div>
                    <p className={`text-xs mt-0.5 truncate ${active ? 'text-white/75' : 'text-[#435066]'}`}>
                      {lesson.sourceLabel} · {(lesson.vocabulary || []).length} words
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </aside>

        {/* Lesson Viewer */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-[#17243A]/10 p-6 sm:p-8 space-y-6">
          {!selectedLesson ? (
            <div className="py-12 text-center space-y-3">
              <BookOpen className="w-8 h-8 text-[#435066] mx-auto" />
              <p className="text-sm text-[#435066]">
                Select an uploaded lesson or import new course material to inspect vocabulary, grammar rules, and grounded quizzes.
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[#17243A]/10">
                <div>
                  <span className="text-xs text-[#435066]">
                    Source: {selectedLesson.sourceLabel} ({selectedLesson.sourceType})
                    {selectedLesson.assessmentScore ? ` · Quiz Best: ${selectedLesson.assessmentScore}%` : ''}
                  </span>
                  <h2 className="font-display text-2xl font-semibold text-[#17243A]">
                    {selectedLesson.title}
                  </h2>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={beginEdit}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F5F4EF] text-xs font-medium text-[#17243A] hover:bg-[#EAE8E0]"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Edit Extracted Content</span>
                  </button>
                  <button
                    onClick={async () => {
                      await removeLessonRecord(profile.uid, selectedLesson.id);
                      onLessonDeleted(selectedLesson.id);
                    }}
                    className="p-2 rounded-lg text-[#435066] hover:text-[#D94B45]"
                    aria-label="Delete lesson"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {editing ? (
                <div className="p-5 rounded-xl bg-[#F5F4EF] space-y-4">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#17243A]">Lesson Title</label>
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-lg border border-[#17243A]/15 bg-white text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#17243A]">
                      Extracted Course Summary
                    </label>
                    <textarea
                      rows={3}
                      value={editExplanation}
                      onChange={(e) => setEditExplanation(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-lg border border-[#17243A]/15 bg-white text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-[#17243A]">
                      Herr Otto Supplementary Notes
                    </label>
                    <textarea
                      rows={3}
                      value={editAiNotes}
                      onChange={(e) => setEditAiNotes(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-lg border border-[#17243A]/15 bg-white text-sm"
                    />
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={saveEdit}
                      disabled={savingEdit}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#17243A] text-white text-xs font-medium"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{savingEdit ? 'Saving...' : 'Save Corrections'}</span>
                    </button>
                    <button
                      onClick={() => setEditing(false)}
                      className="px-4 py-2 rounded-lg bg-white text-xs font-medium text-[#435066]"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {/* Lesson Section Tabs */}
                  <div className="flex flex-wrap gap-1 p-1 bg-[#F5F4EF] rounded-xl">
                    {(
                      [
                        ['overview', 'Explanation'],
                        ['vocabulary', 'Vocabulary'],
                        ['grammar', 'Grammar & Verbs'],
                        ['pronunciation', 'Pronunciation'],
                        ['exercises', 'Exercises'],
                        ['assessment', 'Mini-Assessment'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        onClick={() => {
                          setActiveTab(id);
                          if (id === 'exercises' || id === 'assessment') {
                            handleLoadPractice(id);
                          }
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                          activeTab === id
                            ? 'bg-white text-[#17243A] shadow-sm'
                            : 'text-[#435066] hover:text-[#17243A]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {activeTab === 'overview' && (
                    <div className="space-y-5">
                      <div className="p-5 rounded-xl bg-[#F5F4EF] space-y-2">
                        <span className="text-xs font-semibold text-[#17243A] block">
                          Extracted from Your Course Material
                        </span>
                        <p className="text-sm text-[#17243A] leading-relaxed">
                          {selectedLesson.explanation || selectedLesson.rawExcerpt}
                        </p>
                      </div>

                      <div className="p-5 rounded-xl bg-[#E8EEF4]/60 space-y-2">
                        <span className="text-xs font-semibold text-[#D94B45] block">
                          Supplied by Herr Otto (Supplementary Tutor Explanations)
                        </span>
                        <p className="text-sm text-[#17243A] leading-relaxed">
                          {selectedLesson.aiNotes}
                        </p>
                        {(selectedLesson.commonMistakes || []).length > 0 && (
                          <div className="pt-2">
                            <span className="text-xs font-semibold text-[#17243A] block mb-1">
                              Common Pitfalls to Watch:
                            </span>
                            <ul className="list-disc pl-5 text-xs text-[#435066] space-y-1">
                              {selectedLesson.commonMistakes?.map((m, i) => (
                                <li key={i}>{m}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>

                      {(selectedLesson.importantExpressions || []).length > 0 && (
                        <div>
                          <h3 className="text-xs font-semibold text-[#435066] mb-2">
                            Important Course Expressions
                          </h3>
                          <ul className="grid sm:grid-cols-2 gap-2">
                            {selectedLesson.importantExpressions?.map((exp, idx) => (
                              <li
                                key={idx}
                                className="p-3 rounded-xl bg-[#F5F4EF]/70 text-sm text-[#17243A] flex items-center justify-between gap-2"
                              >
                                <span>{exp}</span>
                                <button
                                  type="button"
                                  onClick={() => speakGerman(exp)}
                                  className="p-1 rounded hover:bg-white"
                                >
                                  <Volume2 className="w-3.5 h-3.5" />
                                </button>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}

                  {activeTab === 'vocabulary' && (
                    <div className="space-y-3">
                      <p className="text-xs text-[#435066]">
                        Vocabulary extracted directly from your course material:
                      </p>
                      {(selectedLesson.vocabulary || []).length === 0 ? (
                        <p className="text-sm text-[#435066]">No vocabulary items detected in this upload.</p>
                      ) : (
                        <div className="space-y-2.5">
                          {selectedLesson.vocabulary?.map((v, i) => (
                            <div
                              key={i}
                              className="p-4 rounded-xl bg-[#F5F4EF]/70 flex flex-wrap items-center justify-between gap-3"
                            >
                              <div>
                                <p className="text-sm font-semibold text-[#17243A]">
                                  {v.article ? `${v.article} ` : ''}
                                  {v.german}
                                  {v.plural ? ` · Pl: ${v.plural}` : ''}
                                </p>
                                <p className="text-xs text-[#435066]">
                                  {v.english} · {v.partOfSpeech}
                                </p>
                                {v.example && (
                                  <p className="text-xs text-[#17243A]/80 mt-1 italic">
                                    “{v.example}”
                                  </p>
                                )}
                              </div>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => speakGerman(`${v.article ? v.article + ' ' : ''}${v.german}`)}
                                  className="p-2 rounded-lg bg-white border border-[#17243A]/10"
                                >
                                  <Volume2 className="w-4 h-4 text-[#17243A]" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => importVocabToQuest(v)}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#17243A] text-white text-xs font-medium"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>Add to Quest</span>
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {activeTab === 'grammar' && (
                    <div className="space-y-5">
                      {(selectedLesson.grammarRules || []).map((rule, i) => (
                        <div key={i} className="p-4 rounded-xl bg-[#F5F4EF] space-y-2">
                          <h3 className="text-sm font-semibold text-[#17243A]">{rule.title}</h3>
                          <p className="text-xs text-[#435066]">
                            <span className="font-semibold text-[#17243A]">From course: </span>
                            {rule.fromCourse}
                          </p>
                          <p className="text-xs text-[#435066]">
                            <span className="font-semibold text-[#D94B45]">Herr Otto notes: </span>
                            {rule.herrOttoExplanation}
                          </p>
                        </div>
                      ))}

                      {(selectedLesson.verbConjugations || []).length > 0 && (
                        <div className="space-y-2">
                          <h4 className="text-xs font-semibold text-[#435066]">Verb Conjugations</h4>
                          {selectedLesson.verbConjugations?.map((vc, i) => (
                            <div key={i} className="p-3.5 rounded-xl bg-[#E8EEF4]/60 text-sm">
                              <span className="font-semibold text-[#17243A]">
                                {vc.infinitive} ({vc.meaning}):{' '}
                              </span>
                              <span className="text-[#435066]">{vc.forms}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      {(selectedLesson.exampleSentences || []).length > 0 && (
                        <div className="space-y-2">
                          <h4 className="text-xs font-semibold text-[#435066]">Course Example Sentences</h4>
                          {selectedLesson.exampleSentences?.map((s, i) => (
                            <div
                              key={i}
                              className="p-3 rounded-xl bg-white border border-[#17243A]/10 flex items-center justify-between gap-2"
                            >
                              <div>
                                <p className="text-sm font-semibold text-[#17243A]">{s.german}</p>
                                <p className="text-xs text-[#435066]">{s.english}</p>
                              </div>
                              <button
                                type="button"
                                onClick={() => speakGerman(s.german)}
                                className="p-1.5 rounded-lg hover:bg-[#F5F4EF]"
                              >
                                <Volume2 className="w-4 h-4 text-[#17243A]" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {activeTab === 'pronunciation' && (
                    <div className="space-y-3">
                      <p className="text-xs text-[#435066]">
                        Key pronunciation challenges identified from this lesson’s German words and phrases:
                      </p>
                      {(selectedLesson.pronunciationChallenges || []).map((p, i) => (
                        <div
                          key={i}
                          className="p-4 rounded-xl bg-[#F5F4EF] flex items-center justify-between gap-4"
                        >
                          <div>
                            <p className="text-sm font-semibold text-[#17243A]">{p.phrase}</p>
                            <p className="text-xs text-[#D94B45] font-medium mt-0.5">{p.focusSound}</p>
                            <p className="text-xs text-[#435066] mt-0.5">{p.tip}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => speakGerman(p.phrase, { slow: true })}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-[#17243A]/12 text-xs font-medium shrink-0"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                            <span>Listen</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {(activeTab === 'exercises' || activeTab === 'assessment') && (
                    <div className="space-y-5">
                      {practiceLoading ? (
                        <div className="py-10 flex items-center gap-3 text-sm text-[#435066]">
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Building questions grounded strictly in “{selectedLesson.title}”...</span>
                        </div>
                      ) : practiceError ? (
                        <div className="p-4 rounded-xl bg-[#D94B45]/10 text-sm text-[#992B26]">
                          {practiceError}
                        </div>
                      ) : (
                        <>
                          {questions.map((q, idx) => (
                            <div key={q.id} className="p-4 rounded-xl bg-[#F5F4EF] space-y-3">
                              <div className="flex items-center justify-between text-xs text-[#435066]">
                                <span>Question {idx + 1}</span>
                                <span>Grounded in: {q.sourceTag}</span>
                              </div>
                              <p className="text-sm font-semibold text-[#17243A]">{q.prompt}</p>
                              {q.type === 'multiple-choice' && q.options ? (
                                <div className="grid sm:grid-cols-2 gap-2">
                                  {q.options.map((opt) => (
                                    <button
                                      key={opt}
                                      type="button"
                                      disabled={graded}
                                      onClick={() => setAnswers((a) => ({ ...a, [q.id]: opt }))}
                                      className={`p-2.5 rounded-lg border text-left text-xs font-medium ${
                                        answers[q.id] === opt
                                          ? 'bg-[#17243A] text-white border-[#17243A]'
                                          : 'bg-white text-[#17243A] border-[#17243A]/15'
                                      }`}
                                    >
                                      {opt}
                                    </button>
                                  ))}
                                </div>
                              ) : (
                                <input
                                  type="text"
                                  disabled={graded}
                                  value={answers[q.id] || ''}
                                  onChange={(e) =>
                                    setAnswers((a) => ({ ...a, [q.id]: e.target.value }))
                                  }
                                  placeholder="Type your German answer..."
                                  className="w-full px-3.5 py-2 rounded-lg border border-[#17243A]/15 bg-white text-sm"
                                />
                              )}

                              {graded && (
                                <div className="text-xs pt-2 border-t border-[#17243A]/10">
                                  <span className="font-semibold text-[#17243A] block">
                                    Expected: {q.expectedAnswer}
                                  </span>
                                  <span className="text-[#435066]">{q.explanation}</span>
                                </div>
                              )}
                            </div>
                          ))}

                          {questions.length > 0 && !graded && (
                            <button
                              type="button"
                              onClick={() => gradeQuestions(activeTab)}
                              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#17243A] text-white text-xs font-medium"
                            >
                              <CheckCircle2 className="w-4 h-4 text-[#E5B44F]" />
                              <span>
                                {activeTab === 'assessment' ? 'Submit Mini-Assessment' : 'Check Exercises'}
                              </span>
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
