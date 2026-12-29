export const onboardingExperiences = ["firm", "employee", "portal"] as const;
export type OnboardingExperience = (typeof onboardingExperiences)[number];
export const onboardingSections = [
  "clients",
  "engagements",
  "work",
  "documents",
  "requests",
  "billing",
  "compliance",
  "team",
  "automations",
  "reports",
  "notifications",
  "settings",
] as const;
export const onboardingActions = [
  "skip-tour",
  "complete-tour",
  "dismiss-checklist",
  "show-checklist",
  "visit",
] as const;
export type OnboardingAction = (typeof onboardingActions)[number];
export type OnboardingTask = {
  id: string;
  title: string;
  description: string;
  href: string;
  complete: boolean;
};
export type OnboardingData = {
  experience: OnboardingExperience;
  tourState: "unseen" | "skipped" | "completed";
  checklistHidden: boolean;
  tasks: OnboardingTask[];
};

export function parseOnboardingAction(input: unknown): {
  action: OnboardingAction;
  section?: string;
} {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw new Error("Choose a valid onboarding action.");
  const body = input as Record<string, unknown>;
  if (!onboardingActions.includes(body.action as OnboardingAction))
    throw new Error("Choose a valid onboarding action.");
  if (
    body.action === "visit" &&
    !onboardingSections.includes(
      body.section as (typeof onboardingSections)[number],
    )
  )
    throw new Error("Choose a valid section.");
  return {
    action: body.action as OnboardingAction,
    ...(body.action === "visit" ? { section: body.section as string } : {}),
  };
}
