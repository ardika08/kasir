import type { ButtonHTMLAttributes } from "react";

type SwitchProps = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
} & Pick<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "aria-label" | "aria-labelledby" | "aria-describedby" | "className"
>;

/**
 * Sakelar "buku kas": track 44×24px, knob 20px dengan jarak 2px di kedua sisi
 * (posisi simetris saat aktif maupun nonaktif). Target sentuh 44×44px.
 */
export default function Switch({
  checked,
  onChange,
  disabled,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledby,
  "aria-describedby": ariaDescribedby,
  className,
}: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledby}
      aria-describedby={ariaDescribedby}
      onClick={(event) => {
        event.stopPropagation();
        onChange(!checked);
      }}
      className={[
        "grid size-11 shrink-0 cursor-pointer place-items-center rounded-md",
        "transition-colors duration-150 ease-out",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
        disabled && "cursor-not-allowed opacity-45",
        className,
      ].join(" ")}
    >
      <span
        aria-hidden="true"
        className={[
          "relative h-6 w-11 rounded-full transition-colors duration-150 ease-out",
          disabled ? "bg-muted/35" : checked ? "bg-brand" : "bg-muted/45",
        ].join(" ")}
      >
        {/* Knob: posisi kiri 2px (left-0.5); aktif bergeser 20px (translate-x-5).
            Track 44 − knob 20 = 24; jarak kiri 2 + geser 20 = 22, jarak kanan 44 − 22 − 20 = 2. Simetris. */}
        <span
          className={[
            "absolute left-0.5 top-0.5 size-5 rounded-full",
            "transition-[transform,background-color,border-color] duration-150 ease-out",
            "motion-reduce:transition-none",
            checked ? "translate-x-5 bg-on-brand" : "translate-x-0 bg-surface border border-line",
          ].join(" ")}
        />
      </span>
    </button>
  );
}
