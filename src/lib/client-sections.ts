export const clientSections = [
  { slug: "", title: "Overview", live: true },
  { slug: "engagements", title: "Engagements", live: false },
  { slug: "work", title: "Work & Tasks", live: false },
  { slug: "documents", title: "Documents", live: false },
  { slug: "compliance", title: "Compliance", live: false },
  { slug: "billing", title: "Billing", live: false },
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
