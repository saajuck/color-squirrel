import type { Rgba } from "@/lib/model";
import { toCss } from "@/lib/color";

/** Pastille de couleur sur un damier, pour que la transparence se voie. */
export function ColorChip({ color, className = "" }: { color: Rgba; className?: string }) {
  return (
    <span
      className={`relative block overflow-hidden ${className}`}
      style={{
        backgroundImage: "repeating-conic-gradient(#d4d4d8 0% 25%, #ffffff 0% 50%)",
        backgroundSize: "12px 12px",
      }}
    >
      <span className="absolute inset-0" style={{ background: toCss(color) }} />
    </span>
  );
}
