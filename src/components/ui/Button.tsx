import { cva, type VariantProps } from "class-variance-authority";
import type { ButtonHTMLAttributes } from "react";
import { cn } from "../../lib/utils.ts";

export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        default:
          "bg-[var(--bg-elevated)] text-[var(--ink)] border border-[var(--line)] hover:bg-[var(--bg-subtle)]",
        primary:
          "bg-[var(--accent)] text-[var(--accent-ink)] border border-[var(--accent)] font-semibold hover:bg-[var(--accent-hover)]",
        secondary:
          "bg-[var(--bg-subtle)] text-[var(--ink)] border border-[var(--line)] hover:border-[var(--line-strong)]",
        outline:
          "bg-transparent text-[var(--ink)] border border-[var(--line)] hover:bg-[var(--bg-subtle)]",
        ghost: "bg-transparent text-[var(--ink)] hover:bg-[var(--bg-subtle)]",
        danger:
          "bg-[var(--bad-bg)] text-[var(--bad-ink)] border border-transparent font-semibold hover:opacity-90",
      },
      size: {
        sm: "h-8 px-3 text-xs rounded-lg",
        md: "h-10 px-4 text-sm",
        lg: "h-12 px-6 text-base",
        icon: "h-9 w-9 p-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "md",
    },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export function Button({
  className,
  variant,
  size,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}
