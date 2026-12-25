"use client";

import "./words.css";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";

/** A choice written out: every answer stands there as a word, and the one that holds is printed. `labelledBy` is the id of the heading beside it. */
export function Words<T extends string>({ labelledBy, value, onChange, answers }: { labelledBy: string; value: T | null; onChange: (value: T) => void; answers: readonly (readonly [value: T, word: string])[] }) {
  return (
    <RadioGroup aria-labelledby={labelledBy} value={value ?? ""} onValueChange={(next) => onChange(next as T)} className="words">
      {answers.map(([answer, word]) => <label key={answer} className="word"><RadioGroupItem value={answer} />{word}</label>)}
    </RadioGroup>
  );
}
