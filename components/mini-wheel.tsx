"use client";

import { drawWheel } from "@/components/wheel-tool";
import { toCss } from "@/lib/color";
import type { DetectedHarmony } from "@/lib/harmony-detect";
import { harmonyPoints } from "@/lib/harmonies";
import type { Rgba } from "@/lib/model";
import { pointToXY, type WheelPoint } from "@/lib/wheel";

const SIZE = 112;
/** Noir au centre : les sombres, qui occupent peu de place dans une palette, restent dans un petit disque. */
const DARK_CENTER = true;

export type MiniWheelDot = {
  key: string;
  /** Position sur la roue : angle RJB et valeur. */
  point: Pick<WheelPoint, "hue" | "l">;
  color: Rgba;
  /** Rayon du point, en px. */
  radius: number;
  /** Liseré de sélection (couleur CSS), sinon contour sombre discret. */
  ring?: string;
  title: string;
};

/** Petite roue en lecture seule : des couleurs placées par teinte et valeur, et les rayons d'une harmonie. */
export function MiniWheel({ dots, harmony, label }: { dots: MiniWheelDot[]; harmony: DetectedHarmony | null; label: string }) {
  const R = SIZE / 2 - 4;
  return (
    <div role="img" aria-label={label} className="relative shrink-0" style={{ width: SIZE, height: SIZE }}>
      <canvas
        ref={(el) => {
          if (el) drawWheel(el, 1, DARK_CENTER, false, SIZE);
        }}
        aria-hidden
        className="absolute inset-0 opacity-40"
        style={{ width: SIZE, height: SIZE }}
      />
      <svg viewBox={`${-SIZE / 2} ${-SIZE / 2} ${SIZE} ${SIZE}`} className="absolute inset-0" aria-hidden>
        {harmony &&
          harmony.kind !== "monochrome" &&
          harmonyPoints(harmony.kind, harmony.base).map((p, i) => {
            const end = pointToXY({ hue: p.hue, l: 1 }, R, DARK_CENTER);
            return (
              <line
                key={i}
                x1={0}
                y1={0}
                x2={end.x}
                y2={end.y}
                stroke="#18181b"
                strokeWidth={i === 0 ? 2 : 1.25}
                strokeDasharray={i === 0 ? undefined : "3 2"}
                strokeLinecap="round"
              />
            );
          })}
        {dots.map((dot) => {
          const { x, y } = pointToXY(dot.point, R, DARK_CENTER);
          return (
            <circle
              key={dot.key}
              cx={x}
              cy={y}
              r={dot.radius}
              fill={toCss({ ...dot.color, a: 1 })}
              // Contour sombre : un blanc reste visible sur le bord blanc de la roue.
              stroke={dot.ring ?? "rgba(0, 0, 0, 0.55)"}
              strokeWidth={dot.ring ? 2.5 : 1}
            >
              <title>{dot.title}</title>
            </circle>
          );
        })}
      </svg>
    </div>
  );
}
