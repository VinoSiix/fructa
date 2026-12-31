import { Compass } from "lucide-react";
import { EmptyState } from "@/components/EmptyState";

/** Nothing owned and nothing proposed yet: add a responsibility to get started. */
export function ResponsibilitiesEmpty({ onAdd }: { companyId: string; onAdd: () => void }) {
  return (
    <div className="flex flex-col items-center gap-2">
      <EmptyState
        icon={Compass}
        title="What do you own?"
        message="A responsibility is something you own, with a bar for success and a number that shows whether you are meeting it. Group them under the areas you care about, such as Fundraising or Hiring."
        action="Add a responsibility"
        onAction={onAdd}
      />
    </div>
  );
}
