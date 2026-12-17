import { useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Loader2,
  Mic,
  Plus,
  Trash2,
  Volume2,
  XCircle,
} from 'lucide-react';
import { MistakeRecord, UserProfile, VocabCard } from '../types';
import { STARTER_VOCAB, VOCAB_CATEGORIES } from '../data/curriculum';
import { api } from '../lib/api';
import { speakGerman } from '../lib/audio';
import {
  addVocabCardRecord,
  awardUserProgress,
  deleteVocabCardRecord,
  logOrIncrementMistake,
  reviewVocabCardRecord,
} from '../lib/store';

interface Props {
  profile: UserProfile;
  vocab: VocabCard[];
  mistakes: MistakeRecord[];
  onVocabChanged: (updatedList: VocabCard[], profileUpdates?: Partial<UserProfile>) => void;
  onMistakeLogged: (mistake: MistakeRecord) => void;
  onPracticePronunciation: () => void;
}

type PracticeMode =
  | 'flashcards'
  | 'de-en'
  | 'en-de'
  | 'fill-blank'
  | 'listening'
  | 'sentence';

export function VocabularyQuest({
  profile,
  vocab,
  mistakes,
  onVocabChanged,
  onMistakeLogged,
  onPracticePronunciation,
}: Props) {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [practiceMode, setPracticeMode] = useState<PracticeMode>('flashcards');
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  // Recall / fill-blank / listening / sentence input
  const [typedAnswer, setTypedAnswer] = useState('');
  const [checkResult, setCheckResult] = useState<{ ok: boolean; note: string } | null>(null);
  const [checkingSentence, setCheckingSentence] = useState(false);

  // Add new word form
  const [showAdd, setShowAdd] = useState(false);
  const [newGerman, setNewGerman] = useState('');
  const [newArticle, setNewArticle] = useState('');
  const [newPlural, setNewPlural] = useState('');
  const [newEnglish, setNewEnglish] = useState('');
  const [newPos, setNewPos] = useState('Noun');
  const [newCategory, setNewCategory] = useState<string>('Everyday life');
  const [newExample, setNewExample] = useState('');
  const [savingNew, setSavingNew] = useState(false);

  const filteredCards = useMemo(() => {
    const now = Date.now();
    let list = vocab;
    if (selectedCategory === 'Due Now') {
      list = vocab.filter((c) => c.nextReviewAt <= now);
    } else if (selectedCategory !== 'All') {
      list = vocab.filter((c) => c.category === selectedCategory);
    }
    return [...list].sort((a, b) => a.nextReviewAt - b.nextReviewAt);
  }, [vocab, selectedCategory]);

  const currentCard = filteredCards[cardIndex % Math.max(1, filteredCards.length)] || null;
  const dueCount = vocab.filter((v) => v.nextReviewAt <= Date.now()).length;

  const advanceCard = () => {
    setFlipped(false);
    setTypedAnswer('');
    setCheckResult(null);
    setCardIndex((i) => (filteredCards.length > 0 ? (i + 1) % filteredCards.length : 0));
  };

  const handleSrsRating = async (quality: 'again' | 'good' | 'easy') => {
    if (!currentCard) return;
    const updates = await reviewVocabCardRecord(profile.uid, currentCard, quality);
    const updatedList = vocab.map((c) => (c.id === currentCard.id ? { ...c, ...updates } : c));
    const profUp = await awardUserProgress(profile.uid, profile, {
      xp: quality === 'again' ? 4 : 10,
      minutes: 1,
      listeningScore: practiceMode === 'listening' ? (quality === 'again' ? 40 : 95) : undefined,
      missionStepCompleted: true,
    });
    onVocabChanged(updatedList, profUp);

    if (quality === 'again') {
      const logged = await logOrIncrementMistake(profile.uid, mistakes, {
        category: practiceMode === 'listening' ? 'Listening comprehension' : 'Vocabulary',
        topic: `${currentCard.category}: ${currentCard.german}`,
        prompt: `Recall meaning & form of "${currentCard.article ? currentCard.article + ' ' : ''}${currentCard.german}"`,
        expectedAnswer: `${currentCard.article ? currentCard.article + ' ' : ''}${currentCard.german} — ${currentCard.english}`,
        explanation: currentCard.example
          ? `Example: ${currentCard.example} (${currentCard.exampleTranslation || ''})`
          : `Part of speech: ${currentCard.partOfSpeech}`,
      });
      onMistakeLogged(logged.mistake);
    }

    advanceCard();
  };

  const checkTypedPractice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentCard || !typedAnswer.trim()) return;

    const clean = (s: string) => s.trim().toLowerCase().replace(/[.!?]/g, '');
    if (practiceMode === 'sentence') {
      setCheckingSentence(true);
      try {
        const res = await api.checkVocabSentence({
          word: `${currentCard.article ? currentCard.article + ' ' : ''}${currentCard.german}`,
          sentence: typedAnswer.trim(),
          level: profile.level,
        });
        setCheckResult({
          ok: res.isCorrect,
          note: `${res.feedback} Model: "${res.correctedSentence}"`,
        });
        if (!res.isCorrect) {
          const logged = await logOrIncrementMistake(profile.uid, mistakes, {
            category: 'Grammar',
            topic: `Sentence construction with "${currentCard.german}"`,
            prompt: `Write a sentence using "${currentCard.german}"`,
            userAnswer: typedAnswer.trim(),
            expectedAnswer: res.correctedSentence,
            explanation: res.feedback,
          });
          onMistakeLogged(logged.mistake);
        }
      } finally {
        setCheckingSentence(false);
      }
      return;
    }

    let expected = currentCard.english;
    if (practiceMode === 'en-de') {
      expected = currentCard.article
        ? `${currentCard.article} ${currentCard.german}`
        : currentCard.german;
    } else if (practiceMode === 'fill-blank') {
      expected = currentCard.german;
    }

    const ok =
      clean(typedAnswer) === clean(expected) ||
      (practiceMode === 'de-en' &&
        expected
          .toLowerCase()
          .split('/')
          .some((part) => clean(typedAnswer) === clean(part)));

    setCheckResult({
      ok,
      note: ok
        ? `Richtig! "${expected}"`
        : `Expected "${expected}". ${currentCard.example ? `Example: ${currentCard.example}` : ''}`,
    });

    if (practiceMode === 'listening') {
      await awardUserProgress(profile.uid, profile, {
        xp: ok ? 12 : 4,
        minutes: 1,
        listeningScore: ok ? 100 : 30,
      });
    }

    if (!ok) {
      const logged = await logOrIncrementMistake(profile.uid, mistakes, {
        category: practiceMode === 'listening' ? 'Listening comprehension' : 'Vocabulary',
        topic: `${currentCard.category}: ${currentCard.german}`,
        prompt:
          practiceMode === 'en-de'
            ? `Translate to German (with article): "${currentCard.english}"`
            : `Recall "${currentCard.german}"`,
        userAnswer: typedAnswer.trim(),
        expectedAnswer: expected,
        explanation: `Correct form: ${expected}. ${currentCard.plural ? `Plural: ${currentCard.plural}` : ''}`,
      });
      onMistakeLogged(logged.mistake);
    }
  };

  const handleAddWord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGerman.trim() || !newEnglish.trim()) return;
    setSavingNew(true);
    try {
      const card = await addVocabCardRecord(profile.uid, {
        german: newGerman.trim(),
        english: newEnglish.trim(),
        article: newArticle.trim(),
        plural: newPlural.trim(),
        partOfSpeech: newPos,
        category: newCategory,
        example: newExample.trim(),
        exampleTranslation: '',
        lessonId: '',
      });
      onVocabChanged([card, ...vocab]);
      setNewGerman('');
      setNewArticle('');
      setNewPlural('');
      setNewEnglish('');
      setNewExample('');
      setShowAdd(false);
    } finally {
      setSavingNew(false);
    }
  };

  const handleLoadCategorySeeds = async (cat: string) => {
    const seeds = STARTER_VOCAB.filter(
      (s) =>
        (cat === 'All' || s.category === cat) &&
        !vocab.some((v) => v.german.toLowerCase() === s.german.toLowerCase())
    );
    if (seeds.length === 0) return;
    const added: VocabCard[] = [];
    for (const s of seeds.slice(0, 6)) {
      const card = await addVocabCardRecord(profile.uid, { ...s, lessonId: '' });
      added.push(card);
    }
    onVocabChanged([...added, ...vocab]);
  };

  const listeningOptions = useMemo(() => {
    if (!currentCard) return [];
    const others = vocab
      .filter((v) => v.id !== currentCard.id)
      .slice(0, 3)
      .map((v) => v.english);
    return [currentCard.english, ...others].sort();
  }, [currentCard, vocab]);

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#D94B45]">Spaced-Repetition Deck</p>
          <h1 className="font-display text-3xl font-semibold text-[#17243A]">
            Vocabulary Quest
          </h1>
          <p className="text-sm text-[#435066] mt-1">
            Master German words with articles, plurals, native audio, and 6 active recall modes · {dueCount} cards due now.
          </p>
        </div>

        <button
          onClick={() => setShowAdd((v) => !v)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#17243A] text-white text-xs font-medium whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4 text-[#E5B44F]" />
          <span>{showAdd ? 'Close Form' : 'Add Custom Word'}</span>
        </button>
      </div>

      {showAdd && (
        <form
          onSubmit={handleAddWord}
          className="bg-white rounded-2xl border border-[#17243A]/10 p-6 grid sm:grid-cols-3 gap-4"
        >
          <input
            type="text"
            placeholder="Article (der / die / das)"
            value={newArticle}
            onChange={(e) => setNewArticle(e.target.value)}
            className="px-3.5 py-2 rounded-xl border border-[#17243A]/15 text-sm"
          />
          <input
            type="text"
            required
            placeholder="German word (e.g. Bahnhof)"
            value={newGerman}
            onChange={(e) => setNewGerman(e.target.value)}
            className="px-3.5 py-2 rounded-xl border border-[#17243A]/15 text-sm"
          />
          <input
            type="text"
            placeholder="Plural (e.g. die Bahnhöfe)"
            value={newPlural}
            onChange={(e) => setNewPlural(e.target.value)}
            className="px-3.5 py-2 rounded-xl border border-[#17243A]/15 text-sm"
          />
          <input
            type="text"
            required
            placeholder="English translation"
            value={newEnglish}
            onChange={(e) => setNewEnglish(e.target.value)}
            className="px-3.5 py-2 rounded-xl border border-[#17243A]/15 text-sm"
          />
          <select
            value={newPos}
            onChange={(e) => setNewPos(e.target.value)}
            className="px-3.5 py-2 rounded-xl border border-[#17243A]/15 text-sm"
          >
            <option value="Noun">Noun</option>
            <option value="Verb">Verb</option>
            <option value="Adjective">Adjective</option>
            <option value="Adverb">Adverb</option>
            <option value="Phrase">Phrase</option>
          </select>
          <select
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value)}
            className="px-3.5 py-2 rounded-xl border border-[#17243A]/15 text-sm"
          >
            {VOCAB_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <input
            type="text"
            placeholder="Example German sentence (optional)"
            value={newExample}
            onChange={(e) => setNewExample(e.target.value)}
            className="sm:col-span-2 px-3.5 py-2 rounded-xl border border-[#17243A]/15 text-sm"
          />
          <button
            type="submit"
            disabled={savingNew}
            className="px-4 py-2 rounded-xl bg-[#17243A] text-white text-sm font-medium"
          >
            {savingNew ? 'Saving...' : 'Save to Collection'}
          </button>
        </form>
      )}

      {/* Category & Practice Mode Bar */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {['All', 'Due Now', ...VOCAB_CATEGORIES].map((cat) => (
            <button
              key={cat}
              onClick={() => {
                setSelectedCategory(cat);
                setCardIndex(0);
                setFlipped(false);
                setCheckResult(null);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                selectedCategory === cat
                  ? 'bg-[#17243A] text-white'
                  : 'bg-white border border-[#17243A]/12 text-[#435066] hover:text-[#17243A]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#EAE8E0] rounded-xl w-fit">
          {(
            [
              ['flashcards', 'Flashcards'],
              ['de-en', 'German → English'],
              ['en-de', 'English → German'],
              ['fill-blank', 'Fill-in-Blank'],
              ['listening', 'Listening ID'],
              ['sentence', 'Sentence Builder'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => {
                setPracticeMode(id);
                setFlipped(false);
                setTypedAnswer('');
                setCheckResult(null);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                practiceMode === id
                  ? 'bg-white text-[#17243A] shadow-sm'
                  : 'text-[#435066] hover:text-[#17243A]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Active Practice Stage */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-white rounded-2xl border border-[#17243A]/10 p-6 sm:p-8 space-y-6">
          {!currentCard ? (
            <div className="py-12 text-center space-y-4">
              <BookOpen className="w-8 h-8 text-[#435066] mx-auto" />
              <p className="text-sm text-[#435066]">
                No cards in “{selectedCategory}” right now.
              </p>
              <button
                onClick={() => handleLoadCategorySeeds(selectedCategory === 'Due Now' ? 'All' : selectedCategory)}
                className="px-5 py-2.5 rounded-xl bg-[#17243A] text-white text-xs font-medium"
              >
                Load Starter Cards for {selectedCategory === 'Due Now' ? 'Collection' : selectedCategory}
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between text-xs text-[#435066] font-mono-tabular">
                <span>
                  {currentCard.category} · {currentCard.partOfSpeech}
                </span>
                <span>
                  Card {(cardIndex % filteredCards.length) + 1} of {filteredCards.length}
                </span>
              </div>

              {/* FLASHCARDS */}
              {practiceMode === 'flashcards' && (
                <div className="space-y-6">
                  <div className="p-8 rounded-2xl bg-[#F5F4EF] text-center space-y-3">
                    <p className="font-display text-3xl sm:text-4xl font-semibold text-[#17243A]">
                      {currentCard.article ? `${currentCard.article} ` : ''}
                      {currentCard.german}
                    </p>
                    {currentCard.plural && (
                      <p className="text-xs text-[#435066]">Plural: {currentCard.plural}</p>
                    )}

                    <div className="pt-2 flex items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          speakGerman(
                            `${currentCard.article ? currentCard.article + ' ' : ''}${currentCard.german}`
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-[#17243A]/12 text-xs font-medium"
                      >
                        <Volume2 className="w-4 h-4" />
                        <span>Listen</span>
                      </button>
                      <button
                        type="button"
                        onClick={onPracticePronunciation}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-[#17243A]/12 text-xs font-medium"
                      >
                        <Mic className="w-4 h-4 text-[#D94B45]" />
                        <span>Practice Speaking</span>
                      </button>
                    </div>

                    {flipped && (
                      <div className="pt-5 mt-4 border-t border-[#17243A]/10 space-y-2">
                        <p className="text-lg font-semibold text-[#D94B45]">
                          {currentCard.english}
                        </p>
                        {currentCard.example && (
                          <div className="text-sm text-[#17243A]">
                            <p>“{currentCard.example}”</p>
                            {currentCard.exampleTranslation && (
                              <p className="text-xs text-[#435066]">
                                {currentCard.exampleTranslation}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {!flipped ? (
                    <button
                      type="button"
                      onClick={() => setFlipped(true)}
                      className="w-full py-3 rounded-xl bg-[#17243A] text-white text-sm font-medium"
                    >
                      Reveal Translation &amp; Example
                    </button>
                  ) : (
                    <div className="grid grid-cols-3 gap-3">
                      <button
                        type="button"
                        onClick={() => handleSrsRating('again')}
                        className="py-3 rounded-xl bg-[#D94B45]/12 text-[#992B26] text-xs font-semibold hover:bg-[#D94B45]/20"
                      >
                        Again (Review Soon)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSrsRating('good')}
                        className="py-3 rounded-xl bg-[#E8EEF4] text-[#17243A] text-xs font-semibold hover:bg-[#dce5ef]"
                      >
                        Good ({Math.max(1, currentCard.intervalDays)}d)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSrsRating('easy')}
                        className="py-3 rounded-xl bg-[#17243A] text-white text-xs font-semibold hover:bg-[#17243A]/90"
                      >
                        Easy (Extend Interval)
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* OTHER 5 ACTIVE MODES */}
              {practiceMode !== 'flashcards' && (
                <form onSubmit={checkTypedPractice} className="space-y-5">
                  <div className="p-6 rounded-2xl bg-[#F5F4EF] space-y-3">
                    {practiceMode === 'de-en' && (
                      <>
                        <span className="text-xs text-[#435066]">Translate into English:</span>
                        <p className="font-display text-2xl font-semibold text-[#17243A]">
                          {currentCard.article ? `${currentCard.article} ` : ''}
                          {currentCard.german}
                        </p>
                      </>
                    )}
                    {practiceMode === 'en-de' && (
                      <>
                        <span className="text-xs text-[#435066]">
                          Type in German {currentCard.article ? '(include article der/die/das)' : ''}:
                        </span>
                        <p className="font-display text-2xl font-semibold text-[#17243A]">
                          {currentCard.english}
                        </p>
                      </>
                    )}
                    {practiceMode === 'fill-blank' && (
                      <>
                        <span className="text-xs text-[#435066]">
                          Fill in the missing German word ({currentCard.english}):
                        </span>
                        <p className="text-lg font-semibold text-[#17243A]">
                          {currentCard.example
                            ? currentCard.example.replace(
                                new RegExp(currentCard.german, 'i'),
                                '______'
                              )
                            : `Wie sagt man "${currentCard.english}" auf Deutsch? ______`}
                        </p>
                      </>
                    )}
                    {practiceMode === 'listening' && (
                      <div className="space-y-3">
                        <span className="text-xs text-[#435066] block">
                          Listen carefully and select or type the English meaning:
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            speakGerman(
                              `${currentCard.article ? currentCard.article + ' ' : ''}${currentCard.german}`
                            )
                          }
                          className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#17243A] text-white text-sm font-medium"
                        >
                          <Volume2 className="w-4 h-4 text-[#E5B44F]" />
                          <span>Play German Word</span>
                        </button>
                        <div className="grid sm:grid-cols-2 gap-2 pt-2">
                          {listeningOptions.map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => setTypedAnswer(opt)}
                              className={`p-3 rounded-xl border text-left text-xs font-medium ${
                                typedAnswer === opt
                                  ? 'bg-[#17243A] text-white border-[#17243A]'
                                  : 'bg-white text-[#17243A] border-[#17243A]/15'
                              }`}
                            >
                              {opt}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    {practiceMode === 'sentence' && (
                      <>
                        <span className="text-xs text-[#435066]">
                          Construct an original German sentence using:
                        </span>
                        <p className="font-display text-2xl font-semibold text-[#17243A]">
                          {currentCard.article ? `${currentCard.article} ` : ''}
                          {currentCard.german} ({currentCard.english})
                        </p>
                      </>
                    )}
                  </div>

                  {practiceMode !== 'listening' && (
                    <input
                      type="text"
                      value={typedAnswer}
                      onChange={(e) => setTypedAnswer(e.target.value)}
                      placeholder={
                        practiceMode === 'sentence'
                          ? 'Write a full German sentence...'
                          : 'Type your answer...'
                      }
                      className="w-full px-4 py-3 rounded-xl border border-[#17243A]/15 text-sm"
                    />
                  )}

                  <div className="flex items-center gap-3">
                    <button
                      type="submit"
                      disabled={checkingSentence || !typedAnswer.trim()}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#17243A] text-white text-xs font-medium disabled:opacity-50"
                    >
                      {checkingSentence && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>Check Answer</span>
                    </button>
                    <button
                      type="button"
                      onClick={advanceCard}
                      className="px-4 py-2.5 rounded-xl bg-[#F5F4EF] text-xs font-medium text-[#17243A]"
                    >
                      Next Card
                    </button>
                  </div>

                  {checkResult && (
                    <div
                      className={`p-4 rounded-xl text-sm flex items-start gap-2.5 ${
                        checkResult.ok
                          ? 'bg-[#E8EEF4]/60 text-[#17243A]'
                          : 'bg-[#D94B45]/10 text-[#992B26]'
                      }`}
                    >
                      {checkResult.ok ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      )}
                      <span>{checkResult.note}</span>
                    </div>
                  )}
                </form>
              )}
            </>
          )}
        </div>

        {/* Personal Vocabulary Collection List */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-[#17243A]/10 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-[#17243A]">
              Your Collection ({filteredCards.length})
            </h2>
            <span className="text-xs font-mono-tabular text-[#435066]">
              Sorted by due review
            </span>
          </div>

          <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
            {filteredCards.map((card, idx) => (
              <div
                key={card.id}
                onClick={() => {
                  setCardIndex(idx);
                  setFlipped(false);
                  setCheckResult(null);
                }}
                className="p-3 rounded-xl bg-[#F5F4EF]/70 hover:bg-[#EAE8E0] transition-colors cursor-pointer flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#17243A] truncate">
                    {card.article ? `${card.article} ` : ''}
                    {card.german}
                  </p>
                  <p className="text-xs text-[#435066] truncate">
                    {card.english} · {card.repetitions} reps
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      speakGerman(`${card.article ? card.article + ' ' : ''}${card.german}`);
                    }}
                    className="p-1.5 rounded-lg hover:bg-white"
                    aria-label={`Listen to ${card.german}`}
                  >
                    <Volume2 className="w-3.5 h-3.5 text-[#17243A]" />
                  </button>
                  <button
                    type="button"
                    onClick={async (e) => {
                      e.stopPropagation();
                      await deleteVocabCardRecord(profile.uid, card.id);
                      onVocabChanged(vocab.filter((v) => v.id !== card.id));
                    }}
                    className="p-1.5 rounded-lg hover:bg-white text-[#435066] hover:text-[#D94B45]"
                    aria-label={`Remove ${card.german}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
