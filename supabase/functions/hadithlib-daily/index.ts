const segments = [
  "random", "a6150e", "Tahoma", "10", "normal", "ffcfcd",
  "1f95a6", "Tahoma", "11", "normal", "c9f8ff",
  "864d2b", "Traditional Arabic", "18", "bold", "ffc39f",
  "20483E", "Tahoma", "12", "normal", "6bfdd9",
  "CD8F6A", "Tahoma", "10", "normal", "fbe8dc",
  "BFAD7B", "double", "3", "fefce7", "58",
  "0", "0", "1", "0", "1", "0", "1", "0",
];

function validDay(day: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const parsed = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === day;
}

function widgetUrl(day: string) {
  const url = new URL(`https://www.hadithlib.com/hadithlibjs/${segments.map(encodeURIComponent).join("/")}/`);
  url.searchParams.set("fadak_day", day);
  return url;
}

Deno.serve(async (request) => {
  const headers = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  };
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "GET") return new Response("Method not allowed", { status: 405, headers: { ...headers, Allow: "GET, OPTIONS" } });

  const day = new URL(request.url).searchParams.get("day") || "";
  if (!validDay(day)) return new Response("Invalid day", { status: 400, headers });

  try {
    const response = await fetch(widgetUrl(day), {
      headers: {
        Accept: "text/javascript, application/javascript, */*;q=0.8",
        Referer: "https://www.hadithlib.com/hadithlibjs/add",
      },
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) return new Response("Hadithlib unavailable", { status: 502, headers });
    const script = await response.text();
    if (!script.includes("document.write") || script.length > 20_000) {
      return new Response("Unexpected Hadithlib response", { status: 502, headers });
    }
    return new Response(script, {
      headers: {
        ...headers,
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("Hadithlib unavailable", { status: 502, headers });
  }
});
