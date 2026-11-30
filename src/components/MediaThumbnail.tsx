import React, { useState } from 'react';
import { Film, Music, Image as ImageIcon } from 'lucide-react';
import { MediaType } from '@/src/types/media';
import { toDisplaySrc } from '@/src/utils/mediaSrc';

interface MediaThumbnailProps {
  src: string;
  alt: string;
  mediaType?: MediaType;
  className?: string;
}

export const MediaThumbnail: React.FC<MediaThumbnailProps> = ({
  src,
  alt,
  mediaType = 'video',
  className = 'w-16 h-16 rounded-xl',
}) => {
  const [hasError, setHasError] = useState(false);
  const displaySrc = toDisplaySrc(src);
  // A video file must render as <video> (its first frame is the thumbnail):
  // an <img> with an .mp4 src never loads and falls back to the icon, so
  // video statuses looked blank. Library covers are .jpg, so they still
  // render as images.
  const isVideoFile = /\.(mp4|mkv|webm|mov)$/i.test(src.split('?')[0]);

  const FallbackIcon =
    mediaType === 'audio' ? Music : mediaType === 'image' ? ImageIcon : Film;

  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-br from-[#0B2239] via-[#146C94] to-[#19A7CE] shrink-0 flex items-center justify-center ${className}`}
    >
      {!hasError && displaySrc ? (
        isVideoFile ? (
          <video
            src={displaySrc}
            muted
            preload="metadata"
            playsInline
            onError={() => setHasError(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <img
            src={displaySrc}
            alt={alt}
            referrerPolicy="no-referrer"
            onError={() => setHasError(true)}
            className="w-full h-full object-cover"
            loading="lazy"
          />
        )
      ) : (
        <FallbackIcon className="w-6 h-6 text-[#7FD1E8]" />
      )}
    </div>
  );
};
