import { redirect } from "next/navigation";
import { pageAccount } from "@/server/page-access";
export default async function Page() {
  await pageAccount();
  redirect("/portal");
}
