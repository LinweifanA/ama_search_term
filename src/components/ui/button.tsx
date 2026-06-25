import { ButtonHTMLAttributes } from "react";

import { cn } from "@/lib/utils";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost";
};

export function Button({
  className,
  variant = "primary",
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex h-10 items-center justify-center gap-2 rounded-md px-4 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50",
        variant === "primary" && "bg-ocean text-white hover:bg-[#255a70]",
        variant === "secondary" &&
          "border border-line bg-white text-ink hover:bg-paper",
        variant === "ghost" && "text-ink hover:bg-paper",
        className,
      )}
      {...props}
    />
  );
}
