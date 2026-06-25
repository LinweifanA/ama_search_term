import { SelectHTMLAttributes } from "react";

import { cn } from "@/lib/utils";

export function Select({
  className,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        "h-10 rounded-md border border-line bg-white px-3 text-sm outline-none transition focus:border-ocean focus:ring-2 focus:ring-ocean/20",
        className,
      )}
      {...props}
    />
  );
}
