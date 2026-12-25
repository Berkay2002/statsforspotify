"use client";

import { Popover as Primitive } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export const Popover = Primitive.Root;
export const PopoverTrigger = Primitive.Trigger;
export const PopoverContent = ({ className, ...props }: ComponentProps<typeof Primitive.Content>) => <Primitive.Portal><Primitive.Content collisionPadding={16} className={cn("menu", className)} {...props} /></Primitive.Portal>;
