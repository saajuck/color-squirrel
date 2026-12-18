import { Suspense } from "react";
import { ProjectScreen } from "@/components/project-screen";

export default function ProjectPage({ params }: PageProps<"/projets/[id]">) {
  return (
    <Suspense fallback={<p className="p-6 text-sm text-zinc-500">Chargement…</p>}>
      <ProjectScreen params={params} />
    </Suspense>
  );
}
