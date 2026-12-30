import { z } from "zod";

const offsetRegex = /^[+-](?:0\d|1[0-4]):[0-5]\d$/;
const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const RawEventSchema = z.object({
    id: z.string().min(1),
    timestamp: z.string().min(1),
    type: z.string().optional(),
    room: z.string().nullable().optional(),
    guest: z.string().nullable().optional(),
    status: z.string().optional(),
    description: z.string().min(1),
});

export const HandoverRequestSchema = z.object({
    hotel: z.object({
        id: z.string().min(1),
        name: z.string().min(1),
        timezone: z.string().regex(offsetRegex, "Expected offset like +08:00"),
    }),
    morningDate: z.string().regex(dateRegex, "Expected YYYY-MM-DD"),
    events: z.array(RawEventSchema),
    proseText: z.string(),
});