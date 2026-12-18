import { Card, LoadingLabel, Skeleton } from "@/components/ui";

/** The dashboard's outline while registrations load. */
export default function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <LoadingLabel>Loading registrations</LoadingLabel>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        {Array.from({ length: 6 }, (_, i) => (
          <Card key={i} className="space-y-2 p-4">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-8 w-16" />
            <Skeleton className="h-3 w-24" />
          </Card>
        ))}
      </div>
      <Card className="overflow-hidden">
        <div className="space-y-3 border-b border-line p-4">
          <Skeleton className="h-11 w-full rounded-md" />
          <div className="flex gap-2">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-11 w-32 rounded-md" />
            ))}
          </div>
        </div>
        {Array.from({ length: 6 }, (_, i) => (
          <SkeletonRow key={i} />
        ))}
      </Card>
    </div>
  );
}

function SkeletonRow() {
  return (
    <div className="flex items-center gap-3 border-t border-line p-4 first:border-t-0">
      <Skeleton className="h-9 w-9 shrink-0 rounded-full" />
      <div className="flex-1 space-y-2">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-3 w-56 max-w-full" />
      </div>
      <Skeleton className="hidden h-6 w-24 md:block" />
      <Skeleton className="hidden h-9 w-40 rounded-md md:block" />
    </div>
  );
}
