"use client";

import { AlertDialog as Primitive } from "radix-ui";
import type { ComponentProps } from "react";
import { Button } from "./button";
import { cn } from "@/lib/utils";

/** The same sheet as Dialog, for what cannot be undone: it only closes with an answer. */
export const AlertDialog = Primitive.Root;
export const AlertDialogTrigger = Primitive.Trigger;

export function AlertDialogContent({ className, ...props }: ComponentProps<typeof Primitive.Content>) {
  return <Primitive.Portal><Primitive.Overlay className="sheet-shade" /><Primitive.Content className={cn("sheet", className)} {...props} /></Primitive.Portal>;
}
export { DialogHeader as AlertDialogHeader, DialogFooter as AlertDialogFooter } from "./dialog";
export const AlertDialogTitle = ({ className, ...props }: ComponentProps<typeof Primitive.Title>) => <Primitive.Title className={cn("sheet-title", className)} {...props} />;
export const AlertDialogDescription = ({ className, ...props }: ComponentProps<typeof Primitive.Description>) => <Primitive.Description className={cn("sheet-text", className)} {...props} />;
export const AlertDialogCancel = (props: ComponentProps<typeof Primitive.Cancel>) => <Button variant="secondary" asChild><Primitive.Cancel {...props} /></Button>;
