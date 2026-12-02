import { SearchClient } from "@/components/search/search-client";

export const dynamic = "force-dynamic";

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; type?: string }>;
}) {
  const params = await searchParams;
  return <SearchClient initialQuery={params.q || ""} initialType={params.type || "all"} />;
}
