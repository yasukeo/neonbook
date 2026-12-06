import { NotebookWorkspace } from "@/components/NotebookWorkspace";

export default async function NotebookPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <NotebookWorkspace notebookId={id} />;
}
