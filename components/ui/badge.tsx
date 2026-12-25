import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** A short word about something, set apart by weight alone. */
export const Badge = ({ className, variant, ...props }: ComponentProps<"span"> & { variant?: "default" | "secondary" | "outline" | "destructive" }) => <span className={cn("inline-flex w-fit items-center gap-1 text-sm font-semibold [&>svg]:size-4", variant === "destructive" && "text-destructive", className)} {...props} />;
