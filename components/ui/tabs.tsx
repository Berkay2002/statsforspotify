"use client";

import { Tabs as Primitive } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** Tabs that switch something on the page itself. For tabs that are links, use TabLinks in components/page-heading.tsx: they look the same. */
export const Tabs = ({ className, ...props }: ComponentProps<typeof Primitive.Root>) => <Primitive.Root className={cn("flex flex-col gap-2", className)} {...props} />;
export const TabsList = ({ className, ...props }: ComponentProps<typeof Primitive.List>) => <Primitive.List className={cn("tabs", className)} {...props} />;
export const TabsTrigger = ({ className, ...props }: ComponentProps<typeof Primitive.Trigger>) => <Primitive.Trigger className={cn("tab", className)} {...props} />;
export const TabsContent = ({ className, ...props }: ComponentProps<typeof Primitive.Content>) => <Primitive.Content className={cn("outline-none", className)} {...props} />;
