import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useId, useState } from "react";
import { DRIVE_DISPLAY_SIZES, type DriveDisplaySize } from "@/lib/drive/display-size";

export function DriveDisplaySizePicker({
  size,
  onChange,
  disabled = false,
}: {
  size: DriveDisplaySize;
  onChange: (size: DriveDisplaySize) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <fieldset
      disabled={disabled}
      aria-describedby={id + "-hint"}
      className="w-full min-w-0 max-w-sm disabled:opacity-65"
    >
      <legend className="mb-2 text-xs tracking-[0.16em] text-foreground/90 uppercase">
        Drive display size
      </legend>
      <div className="grid grid-cols-4 gap-1.5">
        {DRIVE_DISPLAY_SIZES.map((option) => (
          <label key={option} className="min-w-0">
            <input
              type="radio"
              name={id}
              value={option}
              checked={size === option}
              onChange={() => onChange(option)}
              className="peer sr-only"
            />
            <span className="flex min-h-12 cursor-pointer items-center justify-center rounded-full border border-border px-1 text-sm tabular-nums hover:border-foreground/60 peer-checked:border-foreground peer-checked:bg-foreground peer-checked:text-background peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring peer-disabled:cursor-default">
              {option}×
            </span>
          </label>
        ))}
      </div>
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground" id={id + "-hint"}>
        {disabled
          ? "Stop the drive to change display size."
          : "Set before you drive. Enlarges the main controls and readouts on this browser."}
      </p>
    </fieldset>
  );
}

/** Compact shortcut beside Share Sound. The four choices never occupy the Drive layout. */
export function DriveDisplaySizeShortcut({
  size,
  onChange,
}: {
  size: DriveDisplaySize;
  onChange: (size: DriveDisplaySize) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="absolute right-0 inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-border bg-background/70 px-2.5 text-xs tabular-nums hover:border-foreground/60 focus-visible:outline-2 focus-visible:outline-offset-2"
          aria-label={`Drive display size: ${size}×`}
          title="Drive display size"
        >
          {size}×
        </button>
      </PopoverTrigger>
      <PopoverContent
        aria-label="Drive display size options"
        className="w-[min(20rem,calc(100vw-1.5rem))] rounded-2xl"
        sideOffset={8}
        collisionPadding={12}
      >
        <DriveDisplaySizePicker
          size={size}
          onChange={(option) => {
            onChange(option);
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
