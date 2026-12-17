import { useState } from 'react';
import { Award, CheckCircle2, Lock, MapPin, ArrowRight } from 'lucide-react';
import { AppSection, UserProfile } from '../types';
import { AdventureCity, BADGE_DEFINITIONS, GERMANY_CITIES } from '../data/curriculum';

interface Props {
  profile: UserProfile;
  onNavigate: (section: AppSection) => void;
}

export function GermanyAdventure({ profile, onNavigate }: Props) {
  const [mapFailed, setMapFailed] = useState(false);
  const [selectedCity, setSelectedCity] = useState<AdventureCity>(GERMANY_CITIES[0]);
  const [cityImgFailed, setCityImgFailed] = useState<Record<string, boolean>>({});

  const unlockedSet = new Set(profile.unlockedCities || ['berlin']);
  const badgeSet = new Set(profile.earnedBadges || []);

  const citySectionTarget = (cityId: string): AppSection => {
    if (cityId === 'berlin') return 'vocabulary';
    if (cityId === 'hamburg') return 'conversation';
    if (cityId === 'munich') return 'grammar';
    if (cityId === 'cologne') return 'pronunciation';
    return 'conversation';
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#D94B45]">Consistent Learning Journey</p>
          <h1 className="font-display text-3xl font-semibold text-[#17243A]">
            Germany Adventure
          </h1>
          <p className="text-sm text-[#435066] mt-1 max-w-2xl">
            Travel across Germany as you build real skills. Unlock each city through consistent XP, pronunciation practice, grammar mastery, and dialogues.
          </p>
        </div>

        <div className="text-xs font-mono-tabular text-[#435066]">
          <span>{unlockedSet.size} of {GERMANY_CITIES.length} cities unlocked</span>
          <span aria-hidden="true"> · </span>
          <span className="font-semibold text-[#17243A]">{profile.xp} XP</span>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-stretch">
        {/* Interactive Illustrated Map */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-[#17243A]/10 p-4 sm:p-5 flex flex-col justify-between">
          <div className="relative rounded-xl overflow-hidden bg-[#EAE8E0] aspect-video">
            {!mapFailed ? (
              <img
                src="/src/assets/images/germany_adventure_map_1797524760628.jpg"
                alt="Illustrated map of Germany with Berlin, Hamburg, Cologne, Frankfurt, and Munich"
                referrerPolicy="no-referrer"
                onError={() => setMapFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-[#E8EEF4] text-sm text-[#17243A]">
                Interactive Map of Germany
              </div>
            )}

            {/* City Pin Buttons */}
            {GERMANY_CITIES.map((city) => {
              const unlocked = unlockedSet.has(city.id) || profile.xp >= city.requiredXp;
              const isSelected = selectedCity.id === city.id;
              return (
                <button
                  key={city.id}
                  onClick={() => setSelectedCity(city)}
                  style={{ left: `${city.mapCoords.x}%`, top: `${city.mapCoords.y}%` }}
                  className={`-translate-x-1/2 -translate-y-1/2 absolute inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold shadow-sm transition-transform ${
                    isSelected ? 'scale-110 ring-2 ring-[#E5B44F]' : 'hover:scale-105'
                  } ${
                    unlocked
                      ? 'bg-[#17243A] text-white'
                      : 'bg-white/95 text-[#435066] border border-[#17243A]/20'
                  }`}
                >
                  {unlocked ? (
                    <MapPin className="w-3.5 h-3.5 text-[#E5B44F]" />
                  ) : (
                    <Lock className="w-3 h-3" />
                  )}
                  <span>{city.name}</span>
                </button>
              );
            })}
          </div>

          <p className="text-xs text-[#435066] pt-3">
            Select any city pin on the map to inspect its learning stage and required milestone.
          </p>
        </div>

        {/* City Stage Detail */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-[#17243A]/10 p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            {selectedCity.image && !cityImgFailed[selectedCity.id] && (
              <div className="rounded-xl overflow-hidden aspect-[4/3] bg-[#F5F4EF]">
                <img
                  src={selectedCity.image}
                  alt={selectedCity.name}
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setCityImgFailed((prev) => ({ ...prev, [selectedCity.id]: true }))
                  }
                  className="w-full h-full object-cover"
                />
              </div>
            )}

            <div>
              <span className="text-xs font-medium text-[#D94B45]">
                {selectedCity.germanTagline}
              </span>
              <h2 className="font-display text-2xl font-semibold text-[#17243A]">
                {selectedCity.name}
              </h2>
              <p className="text-sm text-[#435066] mt-1">{selectedCity.focus}</p>
            </div>

            <div className="p-4 rounded-xl bg-[#F5F4EF] text-xs space-y-1">
              <span className="font-semibold text-[#17243A] block">Unlock Milestone</span>
              <span className="text-[#435066]">{selectedCity.requiredMilestones}</span>
            </div>
          </div>

          <button
            onClick={() => onNavigate(citySectionTarget(selectedCity.id))}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#17243A] text-white text-sm font-medium hover:bg-[#17243A]/90"
          >
            <span>Practice {selectedCity.name} Stage</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Achievement Badges */}
      <section className="space-y-4">
        <h2 className="font-display text-xl font-semibold text-[#17243A]">
          Achievement Badges
        </h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {BADGE_DEFINITIONS.map((b) => {
            const earned = badgeSet.has(b.id);
            return (
              <div
                key={b.id}
                className={`p-5 rounded-2xl border flex items-start gap-3.5 ${
                  earned
                    ? 'bg-white border-[#E5B44F]'
                    : 'bg-white/60 border-[#17243A]/10 opacity-75'
                }`}
              >
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    earned ? 'bg-[#E5B44F]/25 text-[#17243A]' : 'bg-[#EAE8E0] text-[#435066]'
                  }`}
                >
                  {earned ? (
                    <CheckCircle2 className="w-5 h-5 text-[#17243A]" />
                  ) : (
                    <Award className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[#17243A]">{b.title}</h3>
                  <p className="text-xs text-[#435066] mt-0.5">{b.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
