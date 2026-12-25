"use client";

import type { ReactNode } from "react";
import { X } from "lucide-react";
import { Toaster as Sonner } from "sonner";

/** Says something above the floating bar without taking the page over. Belongs in the dock of the frame. Its owner decides when it goes. */
export function Toast({ children, action, onClose, label }: { children: ReactNode; action?: ReactNode; onClose: () => void; label?: string }) {
  return (
    <div role={label ? "region" : "status"} aria-label={label} className="toast">
      <div className="toast-text">{children}</div>
      {action}
      <button type="button" onClick={onClose} className="toast-close" aria-label="Close"><X aria-hidden /></button>
    </div>
  );
}

/** Where `toast("…")` and `toast.error("…")` from sonner are shown. In the frame once; call them from anywhere. */
export function Toaster() {
  return <Sonner position="bottom-center" offset={{ bottom: "calc(1.5rem + var(--player, 0px))" }} mobileOffset={{ bottom: "calc(6rem + var(--player, 0px) + env(safe-area-inset-bottom, 0px))", left: "var(--gutter)", right: "var(--gutter)" }} toastOptions={{ unstyled: true, classNames: { toast: "toast toast-passing", content: "toast-text", actionButton: "cut" } }} icons={{ success: null, error: null, info: null, warning: null }} />;
}
