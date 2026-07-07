import { useParams } from "react-router";

import { ApplicationDetailView } from "@/features/applications/application-detail-view";

export function ApplicationDetailRoute() {
  const { id } = useParams<{ id: string }>();
  if (!id) return null;
  return <ApplicationDetailView id={id} />;
}
