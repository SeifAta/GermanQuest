import { useState } from 'react';
import { LogOut, X } from 'lucide-react';
import { CEFRLevel, UserProfile } from '../types';
import { updateOnboardingProfile } from '../lib/store';

interface Props {
  profile: UserProfile;
  onClose: () => void;
  onSaved: (updates: Partial<UserProfile>) => void;
  onSignOut: () => void;
}

export function StudyProfileModal({ profile, onClose, onSaved, onSignOut }: Props) {
  const [level, setLevel] = useState<CEFRLevel>(profile.level);
  const [primaryGoal, setPrimaryGoal] = useState(profile.primaryGoal);
  const [explanationLanguage, setExplanationLanguage] = useState(profile.explanationLanguage);
  const [dailyTargetMinutes, setDailyTargetMinutes] = useState(profile.dailyTargetMinutes);
  const [currentCourseTopics, setCurrentCourseTopics] = useState(profile.currentCourseTopics || '');
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateOnboardingProfile(profile.uid, {
        level,
        primaryGoal,
        explanationLanguage,
        dailyTargetMinutes,
        currentCourseTopics,
        preferredAccent: profile.preferredAccent,
        onboardingComplete: true,
      });
      onSaved({
        level,
        primaryGoal,
        explanationLanguage,
        dailyTargetMinutes,
        currentCourseTopics,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#17243A]/45 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-[#17243A]/10 max-w-lg w-full p-6 sm:p-8 space-y-6 shadow-lg">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#17243A]">Study Profile</h2>
            <p className="text-xs text-[#435066]">{profile.email}</p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close study profile"
            className="p-2 rounded-lg hover:bg-[#F5F4EF]"
          >
            <X className="w-4 h-4 text-[#17243A]" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#17243A]">CEFR Level</label>
              <select
                value={level}
                onChange={(e) => setLevel(e.target.value as CEFRLevel)}
                className="w-full px-3 py-2 rounded-xl border border-[#17243A]/15 text-sm"
              >
                {(['A0', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'unsure'] as CEFRLevel[]).map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#17243A]">Daily Target (min)</label>
              <input
                type="number"
                min={5}
                max={180}
                value={dailyTargetMinutes}
                onChange={(e) => setDailyTargetMinutes(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-[#17243A]/15 text-sm"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#17243A]">Primary Goal</label>
            <input
              type="text"
              value={primaryGoal}
              onChange={(e) => setPrimaryGoal(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-[#17243A]/15 text-sm"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#17243A]">Explanation Language</label>
            <select
              value={explanationLanguage}
              onChange={(e) => setExplanationLanguage(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[#17243A]/15 text-sm"
            >
              <option value="English">English</option>
              <option value="German (Simple)">Simple German</option>
              <option value="Arabic">Arabic</option>
              <option value="Spanish">Spanish</option>
              <option value="French">French</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-[#17243A]">Current Course Topics</label>
            <input
              type="text"
              value={currentCourseTopics}
              onChange={(e) => setCurrentCourseTopics(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl border border-[#17243A]/15 text-sm"
            />
          </div>

          <div className="pt-3 flex items-center justify-between gap-4 border-t border-[#17243A]/10">
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#D94B45] hover:underline"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-[#17243A] text-white text-xs font-medium"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
