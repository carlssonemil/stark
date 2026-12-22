import { Chip } from "@/components/exercises/new-exercise-form";
import { labelOf } from "@/lib/format";

type MuscleFilterProps = { muscles: string[]; value: string | null; onChange: (muscle: string | null) => void };

/** "All" and a choice for every muscle, on one row that scrolls. On a laptop they wrap. */
export function MuscleFilter({ muscles, value, onChange }: MuscleFilterProps) {
  return (
    <div className="no-scrollbar -mx-4 flex gap-[7px] overflow-x-auto px-4 py-1 lg:mx-0 lg:flex-wrap lg:px-0">
      <Chip selected={value === null} onClick={() => onChange(null)}>
        All
      </Chip>
      {[...new Set(muscles)].sort().map((m) => (
        <Chip key={m} selected={m === value} onClick={() => onChange(m)}>
          {labelOf(m)}
        </Chip>
      ))}
    </div>
  );
}
