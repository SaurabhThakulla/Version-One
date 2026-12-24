import { dkimVerify } from "mailauth/lib/dkim/verify";
import { simpleParser, type AddressObject } from "mailparser";

// UPI checkout for buyers in India, the same method Prepyo uses. Each order asks
// for the plan's price plus 1-99 paise that no other recent order holds, so a
// bank credit of that exact amount names its order.
//
// Prepyo reads the same bank account's alerts (119, 199, 399 and 1199 rupees).
// Never give a plan here one of its prices, or one payment could unlock both.
// Keep every price above 100 rupees: the bank emails no alert below that.
export const UPI_PRICES_MINOR: Record<string, number> = { monthly: 10100, yearly: 69900 };

const UPI_ID = "9373532312-2@axl";

// The @ stays unencoded: some UPI apps reject %40 in the payee address.
export const buildUpiUri = (amountMinor: number) =>
    `upi://pay?pa=${UPI_ID}&pn=${encodeURIComponent("Aurax Fit")}&am=${(amountMinor / 100).toFixed(2)}&cu=INR&tn=${encodeURIComponent("Aurax Fit")}`;

/** The lowest of base+1 ... base+99 paise not taken, or null. Never the round price. */
export const freeUpiAmount = (baseMinor: number, taken: number[]) => {
    for (let amount = baseMinor + 1; amount <= baseMinor + 99; amount += 1) {
        if (!taken.includes(amount)) return amount;
    }
    return null;
};

export type UpiAlertConfig = { user: string; password: string; domains: string[] };

/** The Gmail inbox the bank's alerts reach. Null: payments wait for a manual check. */
export const getUpiAlertConfig = (): UpiAlertConfig | null => {
    const user = process.env.UPI_GMAIL_USER?.trim();
    const password = process.env.UPI_GMAIL_APP_PASSWORD?.trim();
    const domains = (process.env.UPI_ALERT_DOMAINS ?? "")
        .split(",")
        .map((domain) => domain.trim().toLowerCase())
        .filter(Boolean);
    return user && password && domains.length > 0 ? { user, password, domains } : null;
};

/** Bank of Maharashtra emails no alert for a UPI credit under 100 rupees. */
export const confirmsByItself = (amountMinor: number) =>
    amountMinor >= 10_000 && getUpiAlertConfig() !== null;

export type UpiCredit = { amountMinor: number; utr: string; receivedAt: Date };

/**
 * Reads a credit alert's text. A debit alert, or one without paise or a UTR, is
 * refused: a wrong match would grant a plan nobody paid for.
 */
export const parseUpiCredit = (text: string): Omit<UpiCredit, "receivedAt"> | null => {
    if (!/\b(credited|received)\b/i.test(text) || /\bdebited\b/i.test(text)) return null;
    const amount = /(?:rs\.?|inr|₹)\s*([\d,]+)\.(\d{2})\b/i.exec(text);
    // A 12-digit reference after its label, or inside a narration such as
    // "UPI/P2A/123456789012/NAME" or "UPI_13082026_123456789012_RET_A62".
    const utr =
        /\b(?:utr|rrn|ref(?:erence)?)\b[^\d]{0,25}?(\d{12})\b/i.exec(text)?.[1] ??
        /\bUPI[/_](?:[A-Z0-9]+[/_])?(\d{12})(?:[/_]|\b)/i.exec(text)?.[1];
    if (!amount || !utr) return null;
    const amountMinor = Number(amount[1]!.replaceAll(",", "")) * 100 + Number(amount[2]);
    return amountMinor > 0 ? { amountMinor, utr } : null;
};

const inDomains = (domain: string | undefined, domains: string[]) => {
    const name = domain?.toLowerCase();
    return Boolean(name) && domains.some((item) => name === item || name!.endsWith(`.${item}`));
};

const addressesOf = (value: AddressObject | AddressObject[] | undefined) =>
    (Array.isArray(value) ? value : value ? [value] : []).flatMap((item) => item.value);

/**
 * The credit an email reports, or null if it is not a genuine alert.
 *
 * Anyone can email the inbox "INR 699.01 credited", so it counts only when one of
 * the bank's domains signed it (DKIM) with From and To under the signature, and it
 * is addressed to the inbox itself: a real alert about someone else's account,
 * re-sent here, is still addressed to them. Throws when the bank's key could not
 * be looked up, so the caller reads the email again later.
 */
export const readUpiAlert = async (
    raw: Buffer,
    config: Pick<UpiAlertConfig, "user" | "domains">,
    resolver?: (name: string, type: string) => Promise<string[][]>
): Promise<UpiCredit | null> => {
    const mail = await simpleParser(raw, { skipImageLinks: true });
    // One of each: DKIM signs the last From/To and a reader shows the first, so an
    // extra header above a signed one would pass unseen.
    const count = (key: string) => mail.headerLines.filter((line) => line.key === key).length;
    const from = addressesOf(mail.from);
    const to = addressesOf(mail.to);
    if (
        count("from") !== 1 ||
        count("to") !== 1 ||
        from.length !== 1 ||
        to.length !== 1 ||
        !inDomains(from[0]!.address?.split("@")[1], config.domains) ||
        to[0]!.address?.toLowerCase() !== config.user.toLowerCase()
    ) {
        return null;
    }

    const { results } = await dkimVerify(raw, {
        strict: true,
        ...(resolver ? { resolver: resolver as never } : {}),
    });
    const bankResults = results.filter((item) => inDomains(item.signingDomain, config.domains));
    const isSigned = bankResults.some((item) => {
        const keys = (item.signingHeaders?.keys ?? "")
            .toLowerCase()
            .split(":")
            .map((key) => key.trim());
        return (
            item.status.result === "pass" &&
            !item.canonBodyLengthLimited &&
            keys.includes("from") &&
            keys.includes("to")
        );
    });
    if (!isSigned) {
        if (bankResults.some((item) => item.status.result === "temperror")) {
            throw new Error("The bank's DKIM key could not be looked up");
        }
        return null;
    }

    const html = typeof mail.html === "string"
        ? mail.html
            .replace(/<(style|script)\b[\s\S]*?<\/\1>/gi, " ")
            .replace(/<[^>]*>/g, " ")
            .replace(/&nbsp;/gi, " ")
            .replace(/&#8377;|&#x20b9;/gi, "₹")
        : "";
    const credit = parseUpiCredit(`${mail.text ?? ""} ${html}`.replace(/\s+/g, " "));
    return credit ? { ...credit, receivedAt: mail.date ?? new Date() } : null;
};
