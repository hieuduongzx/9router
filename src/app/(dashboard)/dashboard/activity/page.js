import { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDashboardAuthSession } from "@/lib/auth/dashboardSession";
import { getUserById } from "@/lib/localDb";
import { Skeleton } from "@/shared/components/ui/skeleton";
import ActivityPageClient from "./ActivityPageClient";

export default async function ActivityPage() {
  const cookieStore = await cookies();
  const session = await getDashboardAuthSession(cookieStore.get("auth_token")?.value);
  const user = session?.userId ? await getUserById(session.userId) : null;
  if (!user?.isActive || user.role !== "admin") redirect("/dashboard");

  return (
    <Suspense fallback={<Skeleton className="h-[480px] rounded-lg" />}>
      <ActivityPageClient />
    </Suspense>
  );
}
