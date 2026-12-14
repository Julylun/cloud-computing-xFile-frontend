import { Suspense } from "react";
import { RecipientScreen } from "@/components/sharing-screens";

export default async function DirectFileSharePage({
  params,
}: {
  params: Promise<{ userId: string; slug: string }>;
}) {
  const { userId, slug } = await params;
  const directPath = `/${userId}/files/${slug}`;
  return (
    <Suspense fallback={<div className="sharing-loading">Opening file…</div>}>
      <RecipientScreen key={directPath} id={slug} initialPath={directPath} />
    </Suspense>
  );
}
