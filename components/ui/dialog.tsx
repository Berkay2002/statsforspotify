"use client";

import { Dialog as Primitive } from "radix-ui";
import { X } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** A square sheet: at the bottom of a phone, in the middle of a computer. The action in the footer is a band from its left edge. */
export const Dialog = Primitive.Root;
export const DialogTrigger = Primitive.Trigger;
export const DialogClose = Primitive.Close;

export function DialogContent({ className, children, showCloseButton = true, ...props }: ComponentProps<typeof Primitive.Content> & { showCloseButton?: boolean }) {
  return (
    <Primitive.Portal>
      <Primitive.Overlay className="sheet-shade" />
      <Primitive.Content className={cn("sheet", className)} {...props}>
        {children}
        {showCloseButton && <Primitive.Close className="sheet-close" aria-label="Close"><X aria-hidden /></Primitive.Close>}
      </Primitive.Content>
    </Primitive.Portal>
  );
}
export const DialogHeader = ({ className, ...props }: ComponentProps<"div">) => <div className={cn("sheet-head", className)} {...props} />;
/** Cancel first, then the action. */
export const DialogFooter = ({ className, ...props }: ComponentProps<"div">) => <div className={cn("sheet-foot", className)} {...props} />;
export const DialogTitle = ({ className, ...props }: ComponentProps<typeof Primitive.Title>) => <Primitive.Title className={cn("sheet-title", className)} {...props} />;
export const DialogDescription = ({ className, ...props }: ComponentProps<typeof Primitive.Description>) => <Primitive.Description className={cn("sheet-text", className)} {...props} />;
