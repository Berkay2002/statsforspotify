import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** A line of warning inside a form or a part of a page. When a whole view is missing, use Notice. */
export const Alert = ({ className, variant, ...props }: ComponentProps<"div"> & { variant?: "default" | "destructive" }) => <div role="alert" className={cn("alert", variant === "destructive" && "text-destructive", className)} {...props} />;
export const AlertTitle = ({ className, ...props }: ComponentProps<"div">) => <div className={cn("font-semibold", className)} {...props} />;
export const AlertDescription = (props: ComponentProps<"div">) => <div {...props} />;
