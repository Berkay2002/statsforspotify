import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** An unprinted piece in the place of what is on its way. It stands still. */
export const Skeleton = ({ className, ...props }: ComponentProps<"div">) => <div aria-hidden="true" className={cn("bg-surface", className)} {...props} />;
