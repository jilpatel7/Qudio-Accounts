export const clientSections = [
  { slug: "", title: "Overview", live: true },
  { slug: "engagements", title: "Engagements", live: true },
  { slug: "work", title: "Work & Tasks", live: true },
  { slug: "documents", title: "Documents", live: true },
  { slug: "compliance", title: "Compliance", live: true },
  { slug: "billing", title: "Billing", live: true },
  { slug: "contacts", title: "Contacts & Access", live: true },
  { slug: "activity", title: "Activity", live: true },
] as const;
export const clientEventLabels: Record<string, string> = {
  "client.created": "Client profile created",
  "client.updated": "Client profile updated",
  "client.archived": "Client archived",
  "client.restored": "Client restored",
  "contact.created": "Contact added",
  "contact.updated": "Contact updated",
  "contact.removed": "Contact removed",
  "assignments.updated": "Staff access updated",
};
