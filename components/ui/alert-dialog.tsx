"use client";

import { AlertDialog as Primitive } from "radix-ui";
import type { ComponentProps } from "react";
import { Button } from "./button";
import { cn } from "@/lib/utils";

/** A square sheet for what cannot be undone, at the bottom of a phone, in the middle of a computer: it only closes with an answer. */
export const AlertDialog = Primitive.Root;
export const AlertDialogTrigger = Primitive.Trigger;

export function AlertDialogContent({ className, ...props }: ComponentProps<typeof Primitive.Content>) {
  return <Primitive.Portal><Primitive.Overlay className="sheet-shade" /><Primitive.Content className={cn("sheet", className)} {...props} /></Primitive.Portal>;
}
export const AlertDialogHeader = ({ className, ...props }: ComponentProps<"div">) => <div className={cn("sheet-head", className)} {...props} />;
/** Cancel first, then the action, a band from the left edge. */
export const AlertDialogFooter = ({ className, ...props }: ComponentProps<"div">) => <div className={cn("sheet-foot", className)} {...props} />;
export const AlertDialogTitle = ({ className, ...props }: ComponentProps<typeof Primitive.Title>) => <Primitive.Title className={cn("sheet-title", className)} {...props} />;
export const AlertDialogDescription = ({ className, ...props }: ComponentProps<typeof Primitive.Description>) => <Primitive.Description className={cn("sheet-text", className)} {...props} />;
export const AlertDialogCancel = (props: ComponentProps<typeof Primitive.Cancel>) => <Button variant="secondary" asChild><Primitive.Cancel {...props} /></Button>;
