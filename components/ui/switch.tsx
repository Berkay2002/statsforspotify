"use client";

import { Switch as Primitive } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** Off, the band is unprinted. On, it is printed and the square has gone to the other end. */
export const Switch = ({ className, ...props }: ComponentProps<typeof Primitive.Root>) => <Primitive.Root className={cn("switch", className)} {...props}><Primitive.Thumb /></Primitive.Root>;
