import { redirect } from "next/navigation";

export default async function ObservationEditBridgePage({
  params,
}: {
  params: Promise<{ observationId: string }>;
}) {
  const { observationId } = await params;
  redirect(`/observations/new?observationId=${encodeURIComponent(observationId)}`);
}
