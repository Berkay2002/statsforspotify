"use client";

import { RadioGroup as Primitive } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export const RadioGroup = ({ className, ...props }: ComponentProps<typeof Primitive.Root>) => <Primitive.Root className={cn("grid w-full gap-1", className)} {...props} />;
export const RadioGroupItem = ({ className, ...props }: ComponentProps<typeof Primitive.Item>) => <Primitive.Item className={cn("radio", className)} {...props}><Primitive.Indicator /></Primitive.Item>;
