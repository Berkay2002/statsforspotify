import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** A word on a thick line, never a filled box and never lower than a finger is wide. `default` is printed in the accent, for the one main action in a view. */
export const buttonVariants = cva("button", {
  variants: {
    variant: { default: "button-main", outline: "", secondary: "", ghost: "button-ghost", destructive: "button-destructive", link: "button-link" },
    size: { default: "", sm: "button-sm", icon: "button-icon" },
  },
  defaultVariants: { variant: "default", size: "default" },
});

export function Button({ className, variant, size, asChild = false, ...props }: ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "button";
  return <Comp className={cn(buttonVariants({ variant, size, className }))} {...props} />;
}
