import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** Decorative line icon: use adjacent text or label the parent control. */
export function UiIcon({ icon: Icon, className }: { icon: LucideIcon; className?: string }) {
  return (
    <Icon
      aria-hidden="true"
      focusable="false"
      strokeWidth={1.65}
      className={cn("size-4 shrink-0", className)}
    />
  );
}
