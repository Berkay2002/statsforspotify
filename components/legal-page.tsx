import "./legal-page.css";
import { Children, type ReactElement, type ReactNode } from "react";
import { PageHeading } from "@/components/page-heading";
import { PublicLayout } from "@/components/public-layout";
import { Toaster } from "@/components/ui/toast";

interface Part { id: string; title: string; children: ReactNode }

/** One part of a text with rules. Only inside LegalPage, which draws it and lists it among the contents. */
export const LegalPart = ({ children }: Part) => children;

/** A text with rules: what it says in short, its contents, and then all of it in one column. */
export function LegalPage({ title, updated, short, numbered, children }: { title: string; updated: string; short: string[]; numbered?: boolean; children: ReactElement<Part>[] }) {
  const parts = Children.map(children, ({ props }) => props);
  return (
    <PublicLayout showBackButton>
      <article className="legal">
        <PageHeading title={title} />
        <div className="legal-top">
          <section aria-label="In short">{short.map((sentence) => <p key={sentence}>{sentence}</p>)}</section>
          <nav aria-label="Contents">{parts.map((part, i) => <a key={part.id} href={`#${part.id}`}>{numbered && <span>{i + 1}</span>}{part.title}</a>)}</nav>
        </div>
        {parts.map((part, i) => (
          <section key={part.id} id={part.id} className="legal-part" aria-labelledby={`${part.id}-title`}>
            <h2 id={`${part.id}-title`}>{numbered && `${i + 1} `}{part.title}</h2>
            <div>{part.children}</div>
          </section>
        ))}
        <p className="legal-end">Last updated {updated}</p>
      </article>
      <Toaster /> {/* for what fails after somebody has come here from the settings */}
    </PublicLayout>
  );
}
