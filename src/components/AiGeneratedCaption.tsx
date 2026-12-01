import { cn } from "@/lib/utils";

/** Subtle, non-layout-shifting caption for AI-generated visuals. */
export function AiGeneratedCaption({
  className,
  children = "AI-generated image",
}: {
  className?: string;
  children?: string;
}) {
  return (
    <p
      className={cn(
        "pointer-events-none absolute bottom-3 left-4 z-[5] text-[10px] tracking-[0.16em] text-white/75 uppercase",
        className,
      )}
    >
      {children}
    </p>
  );
}
