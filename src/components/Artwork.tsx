import React, { useEffect, useState } from "react";
import { Music } from "lucide-react";
import { artworkUrlList, artworkUrlNowPlaying } from "../utils/artworkUrls";

interface ArtworkProps {
  src?: string;
  alt: string;
  label?: string;
  round?: boolean;
  resolution?: "list" | "hero";
  className?: string;
  size?: "sm" | "md" | "lg";
}

export const Artwork: React.FC<ArtworkProps> = ({
  src,
  alt,
  label = "",
  round = false,
  resolution = "list",
  className = "",
  size = "md",
}) => {
  const [failed, setFailed] = useState(false);
  const resolvedSrc = src
    ? resolution === "hero"
      ? artworkUrlNowPlaying(src)
      : artworkUrlList(src)
    : "";

  useEffect(() => {
    setFailed(false);
  }, [resolvedSrc]);

  const initial = (label || alt || "D").trim().charAt(0).toUpperCase();

  if (resolvedSrc && !failed) {
    return (
      <img
        src={resolvedSrc}
        alt={alt}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`w-full h-full object-cover bg-[var(--dhun-surface-variant)] ${
          round ? "rounded-full" : "rounded-[inherit]"
        } ${className}`}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`w-full h-full grid place-items-center select-none ${
        round ? "rounded-full" : "rounded-[inherit]"
      } ${className}`}
      style={{
        background:
          "linear-gradient(140deg, color-mix(in srgb, var(--dhun-accent) 42%, var(--dhun-surface-elevated)), var(--dhun-surface-variant) 62%)",
      }}
    >
      {initial ? (
        <span
          className={`font-semibold uppercase text-[var(--dhun-text-secondary)] ${
            size === "sm" ? "text-base" : size === "lg" ? "text-4xl" : "text-2xl"
          }`}
        >
          {initial}
        </span>
      ) : (
        <Music className="w-6 h-6 text-[var(--dhun-text-tertiary)]" />
      )}
    </div>
  );
};
