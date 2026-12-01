import { connection } from "next/server";

import {
  CARD_TYPES,
  cardData,
  cardImage,
  cardVersion,
  FORMATS,
  type CardType,
  type Format,
} from "@/lib/match-cards";

/**
 * Match card images: /api/cards/<preview|result>/<matchId>?format=x|ig and
 * /api/cards/matchday-summary/<matchdayId>?format=x|ig. Public and stable.
 *
 * Caching: the data comes from the site's tagged caches, so a saved result
 * or a model run changes the card straight away on the server. The CDN keeps
 * a copy for five minutes; links that must change at once (the admin page,
 * posts) add ?v=<version>, which changes whenever the card's data does.
 */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ type: string; id: string }> },
) {
  await connection();
  const { type, id } = await params;
  const url = new URL(req.url);
  const format = (url.searchParams.get("format") ?? "x") as Format;
  if (!CARD_TYPES.includes(type as CardType) || !(format in FORMATS) || !/^[0-9a-f-]{36}$/.test(id))
    return new Response("Not found", { status: 404 });
  const d = await cardData(type as CardType, id);
  if (!d) return new Response("Not found", { status: 404 });
  const etag = `"${cardVersion(d)}-${format}"`;
  if (req.headers.get("if-none-match") === etag)
    return new Response(null, { status: 304, headers: { ETag: etag } });
  return cardImage(d, format, {
    headers: {
      "Cache-Control": "public, max-age=60, s-maxage=300, stale-while-revalidate=3600",
      ETag: etag,
      "Content-Disposition": `inline; filename="ballboy-sabi-${type}-${format}.png"`,
    },
  });
}
