import { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { ArrowRight, BookOpenCheck, Mic, ShieldCheck, Sparkles } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { HerrOttoAvatar } from './HerrOttoAvatar';

export function AuthGate() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignIn = async () => {
    setLoading(true);
    setError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not sign in with Google. Please allow popups and try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F4EF] text-[#17243A] flex flex-col">
      <header className="w-full max-w-6xl mx-auto px-6 py-6 flex items-center justify-between">
        <span className="font-display text-2xl font-semibold tracking-tight text-[#17243A]">
          DeutschQuest
        </span>
        <span className="text-sm text-[#435066] hidden sm:inline">
          Learn German. Speak with confidence.
        </span>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-6 py-8 lg:py-16 grid lg:grid-cols-12 gap-12 items-center">
        <div className="lg:col-span-7 space-y-6">
          <div className="flex items-center gap-2 text-xs font-medium text-[#435066]">
            <span>Personal German Coach</span>
            <span aria-hidden="true">·</span>
            <span>Pronunciation &amp; Grammar</span>
            <span aria-hidden="true">·</span>
            <span>Course-Grounded</span>
          </div>

          <h1 className="font-display text-4xl sm:text-5xl font-semibold tracking-tight text-[#17243A] leading-[1.12]">
            Don’t just memorize German. Speak it, test it, and fix what trips you up.
          </h1>

          <p className="text-base sm:text-lg text-[#435066] leading-relaxed max-w-2xl">
            DeutschQuest pairs with your real German classes. Upload your textbook pages or lecture notes, practice speaking out loud with Herr Otto, discover grammar patterns yourself, and review recurring mistakes with spaced repetition.
          </p>

          <div className="pt-2 flex flex-col sm:flex-row sm:items-center gap-4">
            <button
              onClick={handleSignIn}
              disabled={loading}
              className="inline-flex items-center justify-center gap-3 px-6 py-3.5 rounded-xl bg-[#17243A] text-white font-medium text-base hover:bg-[#17243A]/90 transition-colors disabled:opacity-60 shadow-sm whitespace-nowrap shrink-0"
            >
              <span>{loading ? 'Connecting account...' : 'Continue with Google'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-xs text-[#435066]">
              <ShieldCheck className="w-4 h-4 text-[#17243A] shrink-0" />
              <span>Saves your course lessons, voice history, and mistake tracker securely.</span>
            </div>
          </div>

          {error && (
            <div className="p-4 rounded-xl bg-[#D94B45]/10 border border-[#D94B45]/30 text-sm text-[#992B26]">
              {error}
            </div>
          )}

          <div className="pt-6 border-t border-[#17243A]/10 grid sm:grid-cols-3 gap-6">
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-[#17243A]">
                <Mic className="w-4 h-4 text-[#D94B45]" />
                <span>Pronunciation Lab</span>
              </div>
              <p className="mt-1 text-xs text-[#435066] leading-relaxed">
                Practice Ich-Laut, Ach-Laut, umlauts, and sentence stress with honest spoken feedback.
              </p>
            </div>
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-[#17243A]">
                <BookOpenCheck className="w-4 h-4 text-[#17243A]" />
                <span>My Course Grounding</span>
              </div>
              <p className="mt-1 text-xs text-[#435066] leading-relaxed">
                Turn PDFs, textbook photos, and class notes into targeted exercises and quizzes.
              </p>
            </div>
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-[#17243A]">
                <Sparkles className="w-4 h-4 text-[#C28D1B]" />
                <span>Mistake Hunter</span>
              </div>
              <p className="mt-1 text-xs text-[#435066] leading-relaxed">
                Tracks recurring case, word order, and vocabulary slips until you truly master them.
              </p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="bg-white rounded-2xl border border-[#17243A]/10 shadow-sm p-8 space-y-6">
            <div className="flex items-center gap-4">
              <HerrOttoAvatar size="lg" />
              <div>
                <p className="text-xs font-medium text-[#D94B45]">Your AI German Tutor</p>
                <h2 className="font-display text-2xl font-semibold text-[#17243A]">Herr Otto</h2>
                <p className="text-xs text-[#435066] mt-0.5">Hochdeutsch · Patient &amp; Precise</p>
              </div>
            </div>
            <blockquote className="text-sm sm:text-base text-[#17243A] leading-relaxed bg-[#F5F4EF] p-5 rounded-xl">
              “Guten Tag! I won’t just translate sentences for you. Together we’ll listen closely to your umlauts, untangle Akkusativ from Dativ, and turn today’s class notes into real speaking confidence.”
            </blockquote>
            <div className="grid grid-cols-2 gap-4 text-xs text-[#435066] pt-2 border-t border-[#17243A]/8">
              <div>
                <span className="font-semibold text-[#17243A] block">17 Grammar Topics</span>
                Discovery-first explanations
              </div>
              <div>
                <span className="font-semibold text-[#17243A] block">10 Real Scenarios</span>
                Practice &amp; Immersion modes
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
