import { RawEvent } from "./types.js";

function parseOffsetMinutes(offset: string): number {
    const sign = offset.startsWith("-") ? -1 : 1;
    const [hh, mm] = offset.slice(1).split(":").map(Number);
    return sign * (hh * 60 + mm);
}

/**
 * Mengembalikan epoch ms untuk pukul 07:00:00 pada morningDate di timezone hotel.
 */
export function getCutoffEpochMs(morningDate: string, timezone: string): number {
    const offsetMin = parseOffsetMinutes(timezone);
    const [y, m, d] = morningDate.split("-").map(Number);
    // 07:00 local = UTC - offset
    return Date.UTC(y, m - 1, d, 7, 0, 0) - offsetMin * 60_000;
}

export function filterEventsByCutoff(
    events: RawEvent[],
    morningDate: string,
    timezone: string
): { eligible: RawEvent[]; droppedAfterCutoff: string[] } {
    const cutoffMs = getCutoffEpochMs(morningDate, timezone);
    const eligible: RawEvent[] = [];
    const droppedAfterCutoff: string[] = [];

    for (const ev of events) {
        const ts = Date.parse(ev.timestamp);
        if (Number.isNaN(ts)) {
            droppedAfterCutoff.push(ev.id);
            continue;
        }
        if (ts <= cutoffMs) {
            eligible.push(ev);
        } else {
            droppedAfterCutoff.push(ev.id);
        }
    }

    return { eligible, droppedAfterCutoff };
}

export function splitProseBlocks(proseText: string): Array<{ id: string; text: string }> {
    const normalized = proseText.normalize("NFC").replace(/\r\n/g, "\n").trim();
    if (!normalized) return [];

    const parts = normalized
        .split(/\n{2,}|(?=^[-*•]\s+)/m)
        .map((s) => s.trim())
        .filter(Boolean);

    return parts.map((text, idx) => ({
        id: `prose_${idx + 1}`,
        text,
    }));
}