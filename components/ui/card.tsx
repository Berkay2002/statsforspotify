import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** Not a card any more, only a part of a page. For the pages that have not been rebuilt yet: new ones use `page-part`. */
export const Card = ({ className, ...props }: ComponentProps<"section">) => <section className={cn("flex min-w-0 flex-col gap-4 py-4", className)} {...props} />;
export const CardHeader = ({ className, ...props }: ComponentProps<"div">) => <div className={cn("grid gap-1", className)} {...props} />;
export const CardTitle = ({ className, ...props }: ComponentProps<"div">) => <div className={cn("font-poster text-3xl leading-none", className)} {...props} />;
export const CardDescription = ({ className, ...props }: ComponentProps<"div">) => <div className={cn("text-muted-foreground", className)} {...props} />;
export const CardContent = (props: ComponentProps<"div">) => <div {...props} />;
