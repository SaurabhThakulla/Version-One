import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import test from "node:test";

import { dkimSign } from "mailauth/lib/dkim/sign";

import { buildUpiUri, confirmsByItself, freeUpiAmount, parseUpiCredit, readUpiAlert, UPI_PRICES_MINOR } from "../src/services/upi.utils.js";

test("buyers in India pay 101 a month or 699 a year", () => {
    assert.deepEqual(UPI_PRICES_MINOR, { monthly: 10100, yearly: 69900 });
    assert.match(buildUpiUri(69907), /^upi:\/\/pay\?pa=9373532312-2@axl&pn=Aurax%20Fit&am=699\.07&cu=INR/);
});

test("every plan confirms by itself once the bank inbox is set", () => {
    const keys = ["UPI_GMAIL_USER", "UPI_GMAIL_APP_PASSWORD", "UPI_ALERT_DOMAINS"];
    const saved = keys.map((key) => process.env[key]);
    try {
        keys.forEach((key) => { process.env[key] = ""; });
        assert.equal(confirmsByItself(10101), false);
        keys.forEach((key) => { process.env[key] = "x"; });
        for (const price of Object.values(UPI_PRICES_MINOR)) assert.equal(confirmsByItself(price + 1), true);
    } finally {
        keys.forEach((key, i) => { if (saved[i] === undefined) delete process.env[key]; else process.env[key] = saved[i]; });
    }
});

test("no two open orders share an amount, and none asks for the round price", () => {
    assert.equal(freeUpiAmount(69900, []), 69901);
    assert.equal(freeUpiAmount(69900, [69901, 69902]), 69903);
    assert.equal(freeUpiAmount(69900, Array.from({ length: 99 }, (_, i) => 69901 + i)), null);
});

test("reads the bank's credit alerts and refuses everything else", () => {
    const reads: [string, number, string][] = [
        ["Dear Customer, Your a/c xxxx 1234 has been credited by INR 699.07 on 25-OCT-2026 by UPI_13082026_712345678901_RET_A1234567890. A/c Bal is INR 14,360.25 CR", 69907, "712345678901"],
        ["Your A/c No xx 1234 credited by INR 1,199.05 on 16-NOV-2026 with UPI RRN :712345678902. A/c Bal is INR 17,119.48 CR", 119905, "712345678902"],
    ];
    for (const [text, amountMinor, utr] of reads) assert.deepEqual(parseUpiCredit(text), { amountMinor, utr });
    for (const text of [
        "Your A/c debited by INR 699.07 with UPI RRN :712345678903",
        "Rs.699 has been credited. UPI Ref no 412345678901",
        "Rs.699.07 has been credited to your account",
        "Your statement is ready. INR 699.07 due. Ref 412345678901",
    ]) assert.equal(parseUpiCredit(text), null, text);
});

const { publicKey, privateKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "der" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
});
const inbox = "owner@gmail.com";
const config = { user: inbox, domains: ["bank.example"] };
// Every domain publishes the same key: an attacker's own signature is valid, just not the bank's.
const resolver = async () => [[`v=DKIM1; k=rsa; p=${publicKey.toString("base64")}`]];

const signedAlert = async (options: { domain?: string; from?: string; to?: string; maxBodyLength?: number } = {}) => {
    const message =
        `From: Bank Alerts <${options.from ?? "alerts@mail.bank.example"}>\r\nTo: ${options.to ?? inbox}\r\n` +
        "Subject: Credit alert\r\nDate: Wed, 09 Dec 2026 10:00:00 +0530\r\nContent-Type: text/html\r\n\r\n" +
        "<p>Your A/c credited by INR&nbsp;699.07 with UPI RRN :712345678902</p>\r\n";
    const { signatures } = await dkimSign(message, {
        canonicalization: "relaxed/relaxed",
        signatureData: [{
            signingDomain: options.domain ?? "bank.example",
            selector: "s1",
            privateKey,
            algorithm: "rsa-sha256",
            ...(options.maxBodyLength === undefined ? {} : { maxBodyLength: options.maxBodyLength }),
        }],
    });
    return signatures + message;
};
const read = (raw: string) => readUpiAlert(Buffer.from(raw), config, resolver);

test("a genuine bank alert is read", async () => {
    assert.deepEqual(await read(await signedAlert()), {
        amountMinor: 69907,
        utr: "712345678902",
        receivedAt: new Date("2026-12-09T04:30:00Z"),
    });
});

test("forged and forwarded alerts are refused", async () => {
    const good = await signedAlert();
    const forwarded = await signedAlert({ to: "someone@gmail.com" });
    const cases: Record<string, string> = {
        "addressed to someone else": forwarded,
        "our address added above theirs": `To: ${inbox}\r\n${forwarded}`,
        "signed by another domain": await signedAlert({ domain: "attacker.example" }),
        "sent from another domain": await signedAlert({ from: "alerts@attacker.example" }),
        "look-alike domain": await signedAlert({ domain: "evilbank.example", from: "alerts@evilbank.example" }),
        "amount changed after signing": good.replace("699.07", "699.99"),
        "text added past the signed part": await signedAlert({ maxBodyLength: 10 }),
        "no signature": good.slice(good.indexOf("From: Bank")),
    };
    for (const [name, raw] of Object.entries(cases)) assert.equal(await read(raw), null, name);
});

test("a failed key lookup is retried, not treated as a forgery", async () => {
    const raw = Buffer.from(await signedAlert());
    await assert.rejects(readUpiAlert(raw, config, async () => {
        throw Object.assign(new Error("timeout"), { code: "ETIMEOUT" });
    }));
});
