import { Card, PageTitle, Section } from "@/components/section";
import { requireAdmin } from "@/lib/admin/guard";
import { getContext } from "@/lib/data/context";
import {
  adminCardList,
  cardData,
  cardVersion,
  FORMATS,
  isMatchdayCard,
  type Format,
} from "@/lib/match-cards";
import { CLASH_DISTANCE, colourDistance } from "@/lib/team-colours";

const LABEL = {
  preview: "Preview",
  result: "Result",
  "matchday-summary": "Matchday summary",
  "matchday-honours": "Matchday Honours",
};

/** Every match card for the next matchday and the last one, in both sizes, to check on a phone. */
export default async function AdminCardsPage() {
  await requireAdmin();
  const [{ nextMd, lastMd, cards }, ctx] = await Promise.all([adminCardList(), getContext()]);
  const rows = await Promise.all(
    cards.map(async (c) => ({ ...c, d: await cardData(c.type, c.id) })),
  );

  return (
    <>
      <PageTitle
        sub={`Next matchday: ${nextMd ?? "none yet"} · Last with results: ${lastMd ?? "none yet"}. Tap an image to open it full size. The address (without ?v=) stays the same; ?v= changes when the card does.`}
      >
        Match cards
      </PageTitle>
      {rows.length === 0 && (
        <Card>No cards yet: they appear once fixtures have predictions or results.</Card>
      )}
      {rows.map(({ type, id, d }) => {
        if (!d) return null;
        const title = isMatchdayCard(d) ? `Matchday ${d.md}` : `${d.home.name} v ${d.away.name}`;
        // Same rule as the crest tiles: too-close main colours put the away club in its second colour.
        const clash =
          !isMatchdayCard(d) &&
          colourDistance(d.home.primary_colour, d.away.primary_colour) < CLASH_DISTANCE;
        const v = cardVersion(d);
        return (
          <Section key={`${type}-${id}`} title={`${LABEL[type]}: ${title}`}>
            {clash && (
              <p className="mb-2 text-sm text-muted-foreground">
                Colour clash: {!isMatchdayCard(d) && ctx.teams.get(d.away.id)?.name} uses its second
                colour on this card.
              </p>
            )}
            <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
              {(Object.keys(FORMATS) as Format[]).map((f) => {
                const src = `/api/cards/${type}/${id}?format=${f}&v=${v}`;
                return (
                  <a key={f} href={src} target="_blank" rel="noreferrer" className="block">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={src}
                      alt={`${LABEL[type]} card, ${title}, ${f === "x" ? "X (1600×900)" : "Instagram (1080×1350)"}`}
                      width={FORMATS[f].width}
                      height={FORMATS[f].height}
                      loading="lazy"
                      className="h-auto w-full rounded-lg border border-border"
                    />
                    <span className="text-xs text-muted-foreground">
                      {f === "x" ? "X · 1600×900" : "Instagram · 1080×1350"}
                    </span>
                  </a>
                );
              })}
            </div>
          </Section>
        );
      })}
    </>
  );
}
