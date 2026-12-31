// Presentational primitives for the onboarding wizard's agent arc, ported from
// the onboarding prototype onto the repo's design tokens. No backend logic
// lives here — these are pure view pieces.
import type { ReactNode } from "react";
import { cn } from "../../lib/utils";

/** Display heading + supporting lede, ported from the prototype's hero type. */
export function OnboardingHeading({
  title,
  lede,
  center,
}: {
  title: ReactNode;
  lede?: ReactNode;
  center?: boolean;
}) {
  return (
    <div className={cn("space-y-2", center && "text-center")}>
      <h1 className="text-(length:--text-onboarding-title) font-semibold leading-(--leading-onboarding-title) tracking-tight text-foreground">
        {title}
      </h1>
      {lede ? (
        <p className="text-base leading-relaxed text-muted-foreground">{lede}</p>
      ) : null}
    </div>
  );
}
