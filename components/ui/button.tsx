import type { ButtonHTMLAttributes } from "react";

const variants = {
  primary: "bg-zinc-900 text-white hover:bg-zinc-700 disabled:bg-zinc-400",
  secondary: "border border-zinc-300 bg-white text-zinc-900 hover:bg-zinc-100 disabled:text-zinc-400",
  ghost: "text-zinc-700 hover:bg-zinc-100 disabled:text-zinc-400",
  danger: "text-red-700 hover:bg-red-50 disabled:text-zinc-400",
} as const;

const sizes = {
  sm: "h-7 px-2 text-xs",
  md: "h-9 px-3 text-sm",
} as const;

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof variants;
  size?: keyof typeof sizes;
  /** Bouton à bascule : rend l'état actif visible et l'expose aux lecteurs d'écran. */
  pressed?: boolean;
};

export function Button({ variant = "secondary", size = "md", pressed, className = "", ...rest }: Props) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md font-medium transition-colors disabled:cursor-not-allowed ${variants[variant]} ${sizes[size]} ${pressed ? "ring-2 ring-zinc-900 ring-offset-1" : ""} ${className}`}
      {...rest}
    />
  );
}
