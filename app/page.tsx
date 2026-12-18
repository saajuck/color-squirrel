import { ProjectList } from "@/components/project-list";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-6 py-10">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Color Squirrel</h1>
        <p className="text-sm text-zinc-500">Tes projets de couleurs, enregistrés dans ce navigateur.</p>
      </header>
      <ProjectList />
    </main>
  );
}
