"use client";

import "./words.css";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";

/** A choice written out: every answer stands there as a word, and the one that holds is printed. `awaited` has been pressed but does not hold yet. `labelledBy` is the id of the heading beside it. */
export function Words<T extends string>({ labelledBy, value, awaited, onChange, answers }: { labelledBy: string; value: T | null; awaited?: T | null; onChange: (value: T) => void; answers: readonly (readonly [value: T, word: string])[] }) {
  return (
    <RadioGroup aria-labelledby={labelledBy} aria-busy={Boolean(awaited)} value={value ?? ""} className="words">
      {/* The click and not the group's own change, which says nothing when somebody goes back to the answer that still holds. Arrow keys click too. */}
      {answers.map(([answer, word]) => <label key={answer} className="word" data-awaited={answer === awaited || undefined}><RadioGroupItem value={answer} onClick={() => onChange(answer)} />{word}</label>)}
    </RadioGroup>
  );
}
