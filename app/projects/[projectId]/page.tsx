
"use client";

import { useParams } from "next/navigation";
import ProjectWorkspace from "@/components/ProjectWorkspace";

export default function ProjectPage() {
  const params = useParams<{ projectId: string }>();
  const projectId = params.projectId;

  if (!projectId) {
    return null;
  }

  return <ProjectWorkspace projectId={projectId} />;
}
