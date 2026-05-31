import { z } from "zod";

const uuidParamSchema = z.string().uuid();

export function parseUuidParam(value: string | undefined) {
    const parsed = uuidParamSchema.safeParse(value);

    if (!parsed.success) {
        return null;
    }

    return parsed.data;
}
