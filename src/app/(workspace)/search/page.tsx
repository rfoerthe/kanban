import { pageUser } from "@/features/auth/pages";
import { searchWorkspace } from "@/features/collaboration/queries";
import { SearchView } from "@/features/collaboration/workspace-views";
export default async function SearchPage({ searchParams }: PageProps<"/search">) {
  await pageUser("/search");
  const { q } = await searchParams;
  const query = typeof q === "string" ? q.trim().slice(0, 200) : "";
  return <SearchView q={query} results={query ? await searchWorkspace(query) : null} />;
}
