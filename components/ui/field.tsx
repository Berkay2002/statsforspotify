import { ChevronDown } from "lucide-react";
import { useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** A name above (or before, when `inline`) one input or select, with help or a fault below it. */
export function Field({ label, hint, error, inline, children }: { label: string; hint?: ReactNode; error?: ReactNode; inline?: boolean; children: ReactNode }) {
  const id = useId();
  return (
    <div className={cn("field", inline && "field-inline")}>
      <label><span className="field-label">{label}</span>{children}</label>
      {(error || hint) && <p id={id} role={error ? "alert" : undefined} className="field-help" data-error={error ? "" : undefined}>{error || hint}</p>}
    </div>
  );
}

/** The browser's own list, which every phone knows how to show. */
export function Select({ className, ...props }: ComponentProps<"select">) {
  return <span className={cn("select", className)}><select {...props} /><ChevronDown aria-hidden /></span>;
}
