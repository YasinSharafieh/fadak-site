import SearchClient from "./SearchClient";

export const instant = false;

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const params = await searchParams;
  const value = Array.isArray(params.q) ? params.q[0] || "" : params.q || "";
  const initialQuery = value.slice(0, 200);
  return <SearchClient key={initialQuery} initialQuery={initialQuery} />;
}
