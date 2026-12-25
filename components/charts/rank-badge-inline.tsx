import { cn } from "@/lib/utils";
import { getRankMovement } from "@/lib/rank-change";

interface RankBadgeInlineProps {
  currentRank: number;
  previousRank: number | null;
  className?: string;
}

/** How a rank changed, in words and an arrow: it needs no colour. */
export default function RankBadgeInline({ 
  currentRank, 
  previousRank, 
  className 
}: RankBadgeInlineProps) {
  const { movement, delta } = getRankMovement({ previousRank, currentRank });

  if (movement === "new") {
    return (
      <span className={cn("text-xs font-medium ml-2", className)}>
        NEW
      </span>
    );
  }

  if (movement === "unchanged") {
    return (
      <span className={cn("text-xs text-muted-foreground ml-2", className)}>
        —
      </span>
    );
  }
  
  // Improved or declined
  const isImprovement = movement === "improved";
  const arrow = isImprovement ? "↑" : "↓";
  
  return (
    <span className={cn("text-xs font-medium ml-2", className)}>
      {arrow}{Math.abs(delta ?? 0)}
    </span>
  );
}
