import { Badge } from "@/components/ui/badge";

interface RankingBadgeProps {
  isNewEntry?: boolean;
  isReentry?: boolean;
  className?: string;
}

export function RankingBadge({
  isNewEntry,
  isReentry,
  className,
}: RankingBadgeProps) {
  if (isNewEntry) {
    return (
      <Badge
        variant="default"
        className={`bg-surface ${className || ""}`}
      >
        New
      </Badge>
    );
  }

  if (isReentry) {
    return (
      <Badge
        variant="outline"
        className={`${className || ""}`}
      >
        Back
      </Badge>
    );
  }

  return null;
}
