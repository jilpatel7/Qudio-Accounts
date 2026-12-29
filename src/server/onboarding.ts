import "server-only";
import { and, eq, isNull, sql } from "drizzle-orm";
import { getDatabase } from "./db";
import { requireFirm } from "./firms";
import { AccessError } from "./access";
import { requireClientPortalAccess } from "./portal/access";
import { client } from "./db/client-schema";
import { engagement, workItem } from "./db/operations-schema";
import { userOnboarding } from "./db/onboarding-schema";
import {
  parseOnboardingAction,
  type OnboardingData,
  type OnboardingExperience,
  type OnboardingTask,
} from "@/lib/onboarding";

async function onboardingContext(request: Request) {
  const params = new URL(request.url).searchParams;
  const firmId = params.get("firmId");
  if (!firmId || firmId.length > 128)
    throw new AccessError(400, "INVALID_FIRM", "Choose a workspace.");
  const clientId = params.get("clientId");
  if (clientId) {
    if (clientId.length > 128)
      throw new AccessError(400, "INVALID_CLIENT", "Choose a client space.");
    const context = await requireClientPortalAccess(
      request.headers,
      firmId,
      clientId,
    );
    return {
      userId: context.account.user.id,
      firmId,
      experience: "portal" as OnboardingExperience,
      base: `/portal/${firmId}/${clientId}`,
    };
  }
  const context = await requireFirm(request.headers, firmId);
  return {
    userId: context.account.user.id,
    firmId,
    experience: (["owner", "admin"].includes(context.workspace.role)
      ? "firm"
      : "employee") as OnboardingExperience,
    base: `/firm/${firmId}`,
  };
}

export async function readOnboarding(
  request: Request,
): Promise<OnboardingData> {
  const { userId, experience, firmId, base } = await onboardingContext(request);
  const db = getDatabase();
  const [state] = await db
    .select()
    .from(userOnboarding)
    .where(
      and(
        eq(userOnboarding.userId, userId),
        eq(userOnboarding.experience, experience),
      ),
    )
    .limit(1);
  const current = state?.version === 1 ? state : undefined;
  const visited = current?.visited ?? [];
  let tasks: OnboardingTask[];
  if (experience === "firm") {
    const [clients, engagements, work] = await Promise.all([
      db
        .select({ id: client.id })
        .from(client)
        .where(and(eq(client.firmId, firmId), isNull(client.archivedAt)))
        .limit(1),
      db
        .select({ id: engagement.id })
        .from(engagement)
        .where(eq(engagement.firmId, firmId))
        .limit(1),
      db
        .select({ id: workItem.id })
        .from(workItem)
        .where(eq(workItem.firmId, firmId))
        .limit(1),
    ]);
    tasks = [
      {
        id: "firm",
        title: "Set up your firm",
        description: "Your workspace is ready. Review its details any time.",
        href: `${base}/settings`,
        complete: true,
      },
      {
        id: "clients",
        title: "Add your first client",
        description: "Keep client details and contacts together.",
        href: `${base}/clients/new`,
        complete: clients.length > 0,
      },
      {
        id: "engagements",
        title: "Create an engagement",
        description: "Define a service and its period for a client.",
        href: `${base}/engagements`,
        complete: engagements.length > 0,
      },
      {
        id: "work",
        title: "Create your first work item",
        description: "Give the next task an owner and a target date.",
        href: `${base}/work`,
        complete: work.length > 0,
      },
    ];
  } else {
    const sections =
      experience === "portal"
        ? [
            [
              "requests",
              "Review document requests",
              "See what your firm needs and where to send files.",
            ],
            [
              "work",
              "Explore shared work",
              "Follow the progress your firm publishes.",
            ],
            [
              "documents",
              "Find your shared documents",
              "Access files released by your firm.",
            ],
            [
              "billing",
              "Review your invoices",
              "See issued invoices and recorded payments.",
            ],
          ]
        : [
            [
              "clients",
              "Find your assigned clients",
              "Open the client records available to you.",
            ],
            [
              "work",
              "Review your work",
              "Check assigned tasks, review work and target dates.",
            ],
            [
              "documents",
              "Explore document requests",
              "Find the files and requests linked to your work.",
            ],
          ];
    tasks = sections.map(([id, title, description]) => ({
      id,
      title,
      description,
      href: `${base}/${id}`,
      complete: visited.includes(id),
    }));
  }
  return {
    experience,
    tourState: (current?.tourState ?? "unseen") as OnboardingData["tourState"],
    checklistHidden: current?.checklistHidden ?? false,
    tasks,
  };
}

export async function updateOnboarding(request: Request, input: unknown) {
  const context = await onboardingContext(request);
  let change: ReturnType<typeof parseOnboardingAction>;
  try {
    change = parseOnboardingAction(input);
  } catch (error) {
    throw new AccessError(
      400,
      "INVALID_ONBOARDING_ACTION",
      (error as Error).message,
    );
  }
  const { action, section } = change;
  const values = {
    ...(action === "skip-tour" ? { tourState: "skipped" } : {}),
    ...(action === "complete-tour" ? { tourState: "completed" } : {}),
    ...(action === "dismiss-checklist" ? { checklistHidden: true } : {}),
    ...(action === "show-checklist" ? { checklistHidden: false } : {}),
  };
  await getDatabase()
    .insert(userOnboarding)
    .values({
      userId: context.userId,
      experience: context.experience,
      ...values,
      ...(section ? { visited: [section] } : {}),
    })
    .onConflictDoUpdate({
      target: [userOnboarding.userId, userOnboarding.experience],
      set: {
        ...values,
        ...(action === "skip-tour"
          ? {
              tourState: sql`case when ${userOnboarding.tourState} = 'completed' then 'completed' else 'skipped' end`,
            }
          : {}),
        version: 1,
        updatedAt: new Date(),
        ...(section
          ? {
              visited: sql`array(select distinct unnest(${userOnboarding.visited} || ARRAY[${section}]::text[]))`,
            }
          : {}),
      },
    });
  return { ok: true };
}
