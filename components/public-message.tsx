import "./public-message.css";
import type { CSSProperties, ReactNode } from "react";
import { widthOf } from "@/lib/stats/bands";

/** What went wrong on a public page, across the screen, and the one way on. */
export function PublicMessage({ title, action, alert, children }: { title: string; action: ReactNode; alert?: boolean; children: ReactNode }) {
  return (
    <section className="public-message">
      <div role={alert ? "alert" : undefined}>
        <h1 style={{ "--len": widthOf(title) } as CSSProperties}>{title}</h1>
        <p>{children}</p>
      </div>
      {action}
    </section>
  );
}
