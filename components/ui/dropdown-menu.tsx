"use client";

import { DropdownMenu as Primitive } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export const DropdownMenu = Primitive.Root;
export const DropdownMenuTrigger = Primitive.Trigger;
export const DropdownMenuContent = ({ className, ...props }: ComponentProps<typeof Primitive.Content>) => <Primitive.Portal><Primitive.Content sideOffset={4} collisionPadding={16} className={cn("menu", className)} {...props} /></Primitive.Portal>;
export const DropdownMenuItem = ({ className, ...props }: ComponentProps<typeof Primitive.Item>) => <Primitive.Item className={cn("menu-item", className)} {...props} />;
