import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import {
  BookOpen,
  Compass,
  Home,
  Loader2,
  MapPin,
  MessageSquare,
  Mic,
  SearchCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  AppSection,
  ConversationRecord,
  CourseLesson,
  DailyMission,
  GrammarProgress,
  MistakeRecord,
  PronunciationAttempt,
  UserProfile,
  VocabCard,
} from './types';
import { auth, testFirestoreConnection } from './lib/firebase';
import {
  fetchOrCreateUserProfile,
  fetchUserWorkspaceData,
} from './lib/store';
import { api } from './lib/api';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthGate } from './components/AuthGate';
import { OnboardingView } from './components/OnboardingView';
import { TopBar } from './components/TopBar';
import { Dashboard } from './components/Dashboard';
import { PronunciationLab } from './components/PronunciationLab';
import { GrammarDetective } from './components/GrammarDetective';
import { ConversationArena } from './components/ConversationArena';
import { VocabularyQuest } from './components/VocabularyQuest';
import { MyCourse } from './components/MyCourse';
import { MistakeHunter } from './components/MistakeHunter';
import { GermanyAdventure } from './components/GermanyAdventure';
import { ProgressCenter } from './components/ProgressCenter';
import { StudyProfileModal } from './components/StudyProfileModal';

function DeutschQuestApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [bootError, setBootError] = useState<string | null>(null);

  const [section, setSection] = useState<AppSection>('dashboard');
  const [showProfileModal, setShowProfileModal] = useState(false);

  // Learner workspace state
  const [lessons, setLessons] = useState<CourseLesson[]>([]);
  const [vocab, setVocab] = useState<VocabCard[]>([]);
  const [mistakes, setMistakes] = useState<MistakeRecord[]>([]);
  const [pronunciations, setPronunciations] = useState<PronunciationAttempt[]>([]);
  const [grammarProgress, setGrammarProgress] = useState<GrammarProgress[]>([]);
  const [conversations, setConversations] = useState<ConversationRecord[]>([]);

  // Daily Mission
  const [dailyMission, setDailyMission] = useState<DailyMission | null>(null);
  const [missionLoading, setMissionLoading] = useState(false);

  useEffect(() => {
    testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setUser(fbUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const refreshDailyMission = useCallback(
    async (
      prof: UserProfile,
      lessonList: CourseLesson[],
      mistakeList: MistakeRecord[],
      vocabList: VocabCard[]
    ) => {
      setMissionLoading(true);
      try {
        const res = (await api.generateDailyMission({
          level: prof.level,
          primaryGoal: prof.primaryGoal,
          recentLessonTitle: lessonList[0]?.title,
          weakTopics: mistakeList.slice(0, 4).map((m) => m.topic),
          dueVocabCount: vocabList.filter((v) => v.nextReviewAt <= Date.now()).length,
        })) as unknown as DailyMission;
        if (res?.steps?.length) {
          setDailyMission(res);
        }
      } catch {
        // Dashboard has graceful fallback mission if AI endpoint is temporarily busy
      } finally {
        setMissionLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!authReady || !user) {
      setProfile(null);
      return;
    }

    let cancelled = false;
    (async () => {
      setLoadingWorkspace(true);
      setBootError(null);
      try {
        const prof = await fetchOrCreateUserProfile(
          user.uid,
          user.displayName || 'German Learner',
          user.email || ''
        );
        const data = await fetchUserWorkspaceData(user.uid);
        if (cancelled) return;
        setProfile(prof);
        setLessons(data.lessons);
        setVocab(data.vocab);
        setMistakes(data.mistakes);
        setPronunciations(data.pronunciations);
        setGrammarProgress(data.grammarProgress);
        setConversations(data.conversations);

        if (prof.onboardingComplete) {
          refreshDailyMission(prof, data.lessons, data.mistakes, data.vocab);
        }
      } catch (err) {
        if (!cancelled) {
          setBootError(
            err instanceof Error ? err.message : 'Unable to load your DeutschQuest workspace.'
          );
        }
      } finally {
        if (!cancelled) setLoadingWorkspace(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, user, refreshDailyMission]);

  const upsertMistakeState = (m: MistakeRecord) => {
    setMistakes((prev) => {
      const idx = prev.findIndex((item) => item.id === m.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = m;
        return next;
      }
      return [m, ...prev];
    });
  };

  const mergeProfile = (updates?: Partial<UserProfile>) => {
    if (!updates) return;
    setProfile((prev) => (prev ? { ...prev, ...updates } : prev));
  };

  if (!authReady || (user && loadingWorkspace && !profile)) {
    return (
      <div className="min-h-screen bg-[#F5F4EF] flex items-center justify-center p-6">
        <div className="flex items-center gap-3 text-sm text-[#17243A]">
          <Loader2 className="w-5 h-5 animate-spin text-[#D94B45]" />
          <span>Loading your DeutschQuest workspace...</span>
        </div>
      </div>
    );
  }

  if (bootError) {
    return (
      <div className="min-h-screen bg-[#F5F4EF] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-2xl border border-[#17243A]/10 p-6 space-y-4">
          <h2 className="font-display text-xl font-semibold text-[#17243A]">
            Could not open your profile
          </h2>
          <p className="text-sm text-[#435066]">{bootError}</p>
          <button
            onClick={() => window.location.reload()}
            className="px-4 py-2 rounded-xl bg-[#17243A] text-white text-xs font-medium"
          >
            Try Again
          </button>
        </div>
      </div>
    );
  }

  if (!user || !profile) {
    return <AuthGate />;
  }

  if (!profile.onboardingComplete) {
    return (
      <OnboardingView
        profile={profile}
        onComplete={(updated, createdLesson) => {
          const nextProf = { ...profile, ...updated };
          setProfile(nextProf);
          if (createdLesson) setLessons((prev) => [createdLesson, ...prev]);
          fetchUserWorkspaceData(profile.uid).then((d) => {
            setVocab(d.vocab);
            refreshDailyMission(
              nextProf,
              createdLesson ? [createdLesson, ...lessons] : lessons,
              mistakes,
              d.vocab
            );
          });
        }}
      />
    );
  }

  const WORKSPACE_TABS: Array<{ id: AppSection; label: string; icon: typeof Home }> = [
    { id: 'dashboard', label: 'Home', icon: Home },
    { id: 'pronunciation', label: 'Pronounce', icon: Mic },
    { id: 'grammar', label: 'Grammar', icon: Compass },
    { id: 'conversation', label: 'Speak', icon: MessageSquare },
    { id: 'vocabulary', label: 'Vocab', icon: BookOpen },
    { id: 'course', label: 'Course', icon: Sparkles },
    { id: 'mistakes', label: 'Mistakes', icon: SearchCheck },
    { id: 'adventure', label: 'Map', icon: MapPin },
    { id: 'progress', label: 'Progress', icon: TrendingUp },
  ];

  return (
    <div className="min-h-screen bg-[#F5F4EF] text-[#17243A] pb-20 md:pb-12">
      <div className="md:sticky md:top-0 md:z-30">
        <TopBar
          activeSection={section}
          onNavigate={setSection}
          onOpenSettings={() => setShowProfileModal(true)}
        />
      </div>

      {/* Compact secondary studio strip for direct 1-click access to all 9 sections */}
      <div className="bg-white/60 border-b border-[#17243A]/8 hidden md:block">
        <div className="max-w-7xl mx-auto px-6 py-2 flex items-center gap-2 overflow-x-auto">
          {WORKSPACE_TABS.map((t) => {
            const Icon = t.icon;
            const active = section === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setSection(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#17243A] text-white'
                    : 'text-[#435066] hover:bg-[#EAE8E0] hover:text-[#17243A]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
        {section === 'dashboard' && (
          <Dashboard
            profile={profile}
            lessons={lessons}
            vocab={vocab}
            mistakes={mistakes}
            pronunciations={pronunciations}
            grammarProgress={grammarProgress}
            dailyMission={dailyMission}
            missionLoading={missionLoading}
            onRefreshMission={() =>
              refreshDailyMission(profile, lessons, mistakes, vocab)
            }
            onNavigate={setSection}
            onProfileChange={mergeProfile}
          />
        )}

        {section === 'pronunciation' && (
          <PronunciationLab
            profile={profile}
            lessons={lessons}
            history={pronunciations}
            mistakes={mistakes}
            onAttemptSaved={(attempt, profUp) => {
              setPronunciations((prev) => [attempt, ...prev]);
              mergeProfile(profUp);
            }}
            onMistakeLogged={upsertMistakeState}
          />
        )}

        {section === 'grammar' && (
          <GrammarDetective
            profile={profile}
            lessons={lessons}
            grammarProgress={grammarProgress}
            mistakes={mistakes}
            onProgressUpdated={(gp, profUp) => {
              setGrammarProgress((prev) => {
                const idx = prev.findIndex((item) => item.topicId === gp.topicId);
                if (idx >= 0) {
                  const next = [...prev];
                  next[idx] = gp;
                  return next;
                }
                return [gp, ...prev];
              });
              mergeProfile(profUp);
            }}
            onMistakeLogged={upsertMistakeState}
          />
        )}

        {section === 'conversation' && (
          <ConversationArena
            profile={profile}
            mistakes={mistakes}
            onSessionSaved={(rec, profUp) => {
              setConversations((prev) => [rec, ...prev]);
              mergeProfile(profUp);
            }}
            onMistakeLogged={upsertMistakeState}
            onVocabAdded={(card) => setVocab((prev) => [card, ...prev])}
          />
        )}

        {section === 'vocabulary' && (
          <VocabularyQuest
            profile={profile}
            vocab={vocab}
            mistakes={mistakes}
            onVocabChanged={(list, profUp) => {
              setVocab(list);
              mergeProfile(profUp);
            }}
            onMistakeLogged={upsertMistakeState}
            onPracticePronunciation={() => setSection('pronunciation')}
          />
        )}

        {section === 'course' && (
          <MyCourse
            profile={profile}
            lessons={lessons}
            mistakes={mistakes}
            onLessonCreated={(lesson, profUp) => {
              setLessons((prev) => [lesson, ...prev]);
              mergeProfile(profUp);
            }}
            onLessonUpdated={(updated) => {
              setLessons((prev) =>
                prev.map((l) => (l.id === updated.id ? updated : l))
              );
            }}
            onLessonDeleted={(id) => {
              setLessons((prev) => prev.filter((l) => l.id !== id));
            }}
            onVocabAdded={(card) => setVocab((prev) => [card, ...prev])}
            onMistakeLogged={upsertMistakeState}
          />
        )}

        {section === 'mistakes' && (
          <MistakeHunter
            profile={profile}
            mistakes={mistakes}
            onMistakeUpdated={(m, profUp) => {
              upsertMistakeState(m);
              mergeProfile(profUp);
            }}
          />
        )}

        {section === 'adventure' && (
          <GermanyAdventure profile={profile} onNavigate={setSection} />
        )}

        {section === 'progress' && (
          <ProgressCenter
            profile={profile}
            lessons={lessons}
            vocab={vocab}
            mistakes={mistakes}
            pronunciations={pronunciations}
            grammarProgress={grammarProgress}
            conversations={conversations}
            onNavigate={setSection}
          />
        )}
      </main>

      {/* Compact Mobile Bottom Nav (<= 15% viewport height) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 h-14 bg-white border-t border-[#17243A]/10 flex items-center justify-around px-1">
        {WORKSPACE_TABS.slice(0, 5).map((t) => {
          const Icon = t.icon;
          const active = section === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setSection(t.id)}
              className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1 rounded-lg text-[10px] font-medium ${
                active ? 'text-[#D94B45]' : 'text-[#435066]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{t.label}</span>
            </button>
          );
        })}
        <button
          onClick={() =>
            setSection((prev) =>
              prev === 'course'
                ? 'mistakes'
                : prev === 'mistakes'
                  ? 'adventure'
                  : prev === 'adventure'
                    ? 'progress'
                    : 'course'
            )
          }
          className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1 rounded-lg text-[10px] font-medium ${
            ['course', 'mistakes', 'adventure', 'progress'].includes(section)
              ? 'text-[#D94B45]'
              : 'text-[#435066]'
          }`}
        >
          <Sparkles className="w-4 h-4" />
          <span>More</span>
        </button>
      </nav>

      {showProfileModal && (
        <StudyProfileModal
          profile={profile}
          onClose={() => setShowProfileModal(false)}
          onSaved={mergeProfile}
          onSignOut={() => {
            setShowProfileModal(false);
            signOut(auth);
          }}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <DeutschQuestApp />
    </ErrorBoundary>
  );
}
