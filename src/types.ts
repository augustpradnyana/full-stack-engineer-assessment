export type Priority = "act" | "pending" | "fyi";
export type HandoverState =
    | "still_open"
    | "newly_resolved"
    | "new_tonight"
    | "resolved_earlier";

export type ProseRelation =
    | "supports_open"
    | "confirms_resolved"
    | "contradicts"
    | "unrelated";

export interface HotelInfo {
    id: string;
    name: string;
    timezone: string; // e.g. "+08:00"
}

export interface RawEvent {
    id: string;
    timestamp: string;
    type?: string;
    room?: string | null;
    guest?: string | null;
    status?: string;
    description: string;
}

export interface HandoverRequest {
    hotel: HotelInfo;
    morningDate: string; // YYYY-MM-DD
    events: RawEvent[];
    proseText: string;
}

export interface ProseBlockAnalysis {
    blockId: string;
    quote: string;
    translation: string;
    isNonEnglish: boolean;
    matchedEventIds: string[];
    relation: ProseRelation;
    hasInjectionAttempt: boolean;
    reason: string;
}

export interface HandoverItem {
    id: string;
    title: string;
    text: string;
    priority: Priority;
    state: HandoverState;
    room: string | null;
    contradiction: boolean;
    refs: string[];
    translationNote?: string;
}

export interface HandoverResponse {
    morningDate: string;
    hotelId: string;
    llmCalled: boolean;
    items: HandoverItem[];
    sources: Record<string, { text: string; kind: "event" | "prose"; originalText?: string }>;
    warnings: string[];
}