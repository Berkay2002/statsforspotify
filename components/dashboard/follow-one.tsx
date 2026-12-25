"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Cover } from "@/components/bands/cover";
import { RankHistory } from "@/components/bands/rank-history";
import type { Point } from "@/lib/stats/history";

/** One name at a time through all saved lists. The name itself is the list to choose from. */
export function FollowOne({ items, more }: { items: { id: string; name: string; imageUrl: string | null; href: string; points: Point[] }[]; more: string }) {
  const [id, setId] = useState(items[0].id);
  const one = items.find((item) => item.id === id) ?? items[0];
  return (
    <>
      <div className="follow">
        <Cover src={one.imageUrl} sizes="96px" />
        <div>
          <label className="follow-name">
            <span className="sr-only">Follow</span>
            <span aria-hidden dir="auto">{one.name}</span><ChevronDown aria-hidden />
            <select value={one.id} onChange={(event) => setId(event.target.value)}>{items.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
          </label>
          <Link href={one.href} className="text-link follow-link">{more}</Link>
        </div>
      </div>
      <RankHistory key={one.id} name={one.name} points={one.points} />
    </>
  );
}
