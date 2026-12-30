import {
    HandoverItem,
    HandoverRequest,
    HandoverResponse,
    HandoverState,
    Priority,
    ProseBlockAnalysis,
} from "./types.js";
import { filterEventsByCutoff, splitProseBlocks } from "./cutoff.js";
import { analyzeProseWithGemini, detectInjection } from "./gemini-adapter.js";

function extractRoom(text: string): string | null {
    const m = text.match(/\b(?:room|kamar)?\s*(\d{3})\b/i);
    return m ? m[1] : null;
}

export async function buildHandover(req: HandoverRequest): Promise<HandoverResponse> {
    const warnings: string[] = [];
    const sources: HandoverResponse["sources"] = {};

    const { eligible, droppedAfterCutoff } = filterEventsByCutoff(
        req.events,
        req.morningDate,
        req.hotel.timezone
    );

    if (droppedAfterCutoff.length > 0) {
        warnings.push(`Dropped ${droppedAfterCutoff.length} event(s) after 07:00 hotel cutoff.`);
    }

    const proseBlocks = splitProseBlocks(req.proseText);

    if (eligible.length === 0 && proseBlocks.length === 0) {
        return {
            morningDate: req.morningDate,
            hotelId: req.hotel.id,
            llmCalled: false,
            items: [],
            sources: {},
            warnings: ["No input received; verify the feed."],
        };
    }

    for (const ev of eligible) {
        sources[ev.id] = { text: ev.description, kind: "event" };
    }

    let analyses: ProseBlockAnalysis[] = [];
    let llmCalled = false;

    if (proseBlocks.length > 0) {
        llmCalled = true;
        analyses = await analyzeProseWithGemini({
            hotelTimezone: req.hotel.timezone,
            morningDate: req.morningDate,
            events: eligible,
            blocks: proseBlocks,
        });

        for (const b of proseBlocks) {
            const a = analyses.find((x) => x.blockId === b.id);
            sources[b.id] = {
                text: b.text,
                kind: "prose",
                originalText: b.text,
            };
            if (a?.hasInjectionAttempt) {
                warnings.push(`Untrusted instruction-like text detected in ${b.id}; ignored as command.`);
            }
        }
    }

    const matchedEventSet = new Set<string>();
    const items: HandoverItem[] = [];

    // 1. Gabungkan prose yang cocok dengan event (deteksi kontradiksi dulu)
    for (const a of analyses) {
        const refs = Array.from(new Set([a.blockId, ...a.matchedEventIds]));
        a.matchedEventIds.forEach((id) => matchedEventSet.add(id));

        const linkedEvents = eligible.filter((e) => a.matchedEventIds.includes(e.id));
        const eventStatuses = new Set(linkedEvents.map((e) => (e.status ?? "").toLowerCase()));
        const contradiction =
            a.relation === "contradicts" ||
            eventStatuses.has("disputed") ||
            (eventStatuses.has("resolved") && a.relation === "supports_open");

        let state: HandoverState = "new_tonight";
        let priority: Priority = "act";

        if (a.hasInjectionAttempt) {
            state = "new_tonight";
            priority = "pending";
        } else if (contradiction) {
            state = "still_open";
            priority = "act";
            warnings.push(`Contradiction detected across ${refs.join(", ")}; kept open for review.`);
        } else if (a.relation === "confirms_resolved") {
            state = "newly_resolved";
            priority = "fyi";
        } else {
            state = "still_open";
            priority = "act";
        }

        const room = linkedEvents.find((e) => e.room)?.room ?? extractRoom(a.quote);

        items.push({
            id: `item_${a.blockId}`,
            title: room ? `Room ${room} — Cross-check` : `Log ${a.blockId}`,
            text: a.isNonEnglish ? `${a.translation} (${a.quote})` : a.quote,
            priority,
            state,
            room,
            contradiction,
            refs,
            translationNote: a.isNonEnglish ? "machine translation" : undefined,
        });
    }

    // 2. Event yang belum tergabung ke prose tetap masuk handover
    for (const ev of eligible) {
        if (matchedEventSet.has(ev.id)) continue;

        const status = (ev.status ?? "").toLowerCase();
        const contradiction = status === "disputed";
        if (detectInjection(ev.description)) {
            warnings.push(`Untrusted instruction-like text detected in ${ev.id}; ignored as command.`);
        }
        const state: HandoverState =
            status === "resolved" && !contradiction ? "resolved_earlier" : "still_open";
        const priority: Priority =
            contradiction || status === "unresolved"
                ? "act"
                : status === "pending"
                    ? "pending"
                    : "fyi";

        items.push({
            id: `item_${ev.id}`,
            title: ev.room ? `Room ${ev.room} — ${ev.type ?? "Event"}` : (ev.type ?? ev.id),
            text: ev.description,
            priority,
            state,
            room: ev.room ?? null,
            contradiction,
            refs: [ev.id],
        });
    }

    return {
        morningDate: req.morningDate,
        hotelId: req.hotel.id,
        llmCalled,
        items,
        sources,
        warnings,
    };
}