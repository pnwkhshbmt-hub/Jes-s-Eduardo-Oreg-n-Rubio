import { Skeleton } from "@/components/ui/state-view";

export default function Loading() {
  return (
    <div role="status" aria-label="Cargando" className="flex flex-col gap-6">
      <Skeleton className="h-4 w-32" />
      <Skeleton className="h-12 w-2/3" />
      <div className="grid grid-cols-2 gap-3 md:gap-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-36 md:h-44" />
        ))}
      </div>
    </div>
  );
}
