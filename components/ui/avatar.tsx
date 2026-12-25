"use client";

import { Avatar as Primitive } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** A person's picture, whole and square like every other picture, or the first letter of the name. */
export const Avatar = ({ className, ...props }: ComponentProps<typeof Primitive.Root>) => <Primitive.Root className={cn("[container-type:size] relative flex size-10 shrink-0", className)} {...props} />;
export const AvatarImage = ({ className, ...props }: ComponentProps<typeof Primitive.Image>) => <Primitive.Image className={cn("size-full rounded-[4px] object-cover", className)} {...props} />;
export const AvatarFallback = ({ className, ...props }: ComponentProps<typeof Primitive.Fallback>) => <Primitive.Fallback className={cn("flex size-full items-center justify-center font-poster text-[78cqh] leading-none shadow-[inset_0_-0.1875rem_0_currentColor]", className)} {...props} />;
