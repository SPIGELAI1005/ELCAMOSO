import {
  HERO_IMAGE_HEIGHT,
  HERO_IMAGE_WIDTH,
  heroOptimizedSources,
} from "@/lib/sound/profile-hero-image";
import { cn } from "@/lib/utils";

interface HeroPictureProps {
  /** Canonical PNG URL (`/hero/...png`). WebP/AVIF are derived; the PNG URL is the fallback. */
  src: string;
  alt: string;
  className?: string;
  style?: React.CSSProperties;
  fetchPriority?: "high" | "low" | "auto";
  loading?: "eager" | "lazy";
  decoding?: "async" | "auto" | "sync";
}

/**
 * Hero still with width/height (no layout shift) and compressed variants.
 * Cars stay facing left at the original 1672×941 composition; PNGs are not replaced.
 */
export function HeroPicture({
  src,
  alt,
  className,
  style,
  fetchPriority,
  loading,
  decoding = "async",
}: HeroPictureProps) {
  const opt = heroOptimizedSources(src);
  return (
    <picture>
      {opt ? <source type="image/avif" srcSet={opt.avif} /> : null}
      {opt ? <source type="image/webp" srcSet={opt.webp} /> : null}
      <img
        src={src}
        alt={alt}
        width={opt?.width ?? HERO_IMAGE_WIDTH}
        height={opt?.height ?? HERO_IMAGE_HEIGHT}
        decoding={decoding}
        {...(fetchPriority ? { fetchPriority } : {})}
        {...(loading ? { loading } : {})}
        className={cn(className)}
        style={style}
      />
    </picture>
  );
}
