import { useState } from 'react';
import { BookOpen } from 'lucide-react';

interface Props {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function HerrOttoAvatar({ size = 'md', className = '' }: Props) {
  const [imgFailed, setImgFailed] = useState(false);

  const dims =
    size === 'sm'
      ? 'w-11 h-11 rounded-xl'
      : size === 'lg'
        ? 'w-24 h-24 rounded-2xl'
        : 'w-16 h-16 rounded-2xl';

  if (imgFailed) {
    return (
      <div
        className={`${dims} bg-[#E8EEF4] border border-[#17243A]/15 flex items-center justify-center shrink-0 ${className}`}
        aria-label="Herr Otto, your German coach"
      >
        <BookOpen className="w-1/2 h-1/2 text-[#17243A]" />
      </div>
    );
  }

  return (
    <img
      src="/src/assets/images/herr_otto_mascot_1797524760788.jpg"
      alt="Herr Otto, your personal German tutor"
      referrerPolicy="no-referrer"
      onError={() => setImgFailed(true)}
      className={`${dims} object-cover border border-[#17243A]/12 bg-[#F5F4EF] shrink-0 ${className}`}
    />
  );
}
