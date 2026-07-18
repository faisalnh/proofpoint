import Link from "next/link";
import { AlertTriangle, CalendarDays, ChevronRight, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { ObservationListItem } from "../types";
import {
  formatObservationDate,
  observationActionLabel,
  observationHref,
  observationTitle,
  personName,
} from "../utils";
import { ObservationProgress } from "./ObservationProgress";
import { ObservationStatusBadge } from "./ObservationStatusBadge";

export function ObservationCard({ item }: { item: ObservationListItem }) {
  const href = observationHref(item);
  return (
    <Card className="overflow-hidden border-border/60 bg-card/80">
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate font-semibold">{personName(item.staff)}</p>
            <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
              {observationTitle(item)}
            </p>
          </div>
          <ObservationStatusBadge status={item.status} />
        </div>
        <div className="mt-4 grid gap-3 text-sm text-muted-foreground">
          <div className="flex items-center gap-2">
            <UserRound className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="truncate">Manager: {personName(item.manager)}</span>
          </div>
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Due {formatObservationDate(item.dueAt)}</span>
            {item.isOverdue && (
              <span className="inline-flex items-center gap-1 font-medium text-destructive">
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" /> Overdue
              </span>
            )}
          </div>
          <ObservationProgress item={item} />
        </div>
        <Button asChild className="mt-5 w-full justify-between">
          <Link href={href}>
            {observationActionLabel(item)}
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}
