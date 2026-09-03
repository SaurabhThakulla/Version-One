import test from "node:test";
import assert from "node:assert/strict";

import {
    AURA_REMINDER_ALERT,
    AURA_REMINDER_CHANNEL_ID,
    DAILY_AURA_REMINDERS,
    MINIMUM_DAILY_REMINDERS,
    RETIRED_AURA_CHANNEL_IDS,
    RETIRED_AURA_NOTIFICATION_IDS,
    findOffAppReminderTerms,
} from "../auraReminderSchedule.ts";

/**
 * The reminder schedule is only observable a day at a time on a real device, so
 * the things that went wrong before are asserted here instead: the set silently
 * shrinking to one notification, and copy asking for a feature the app does not
 * have.
 */

test("at least four reminders fire every day", () => {
    // The regression: scheduleDailyAuraReminders filtered the set down to the
    // evening entry alone, so the other times sat in this list looking
    // scheduled while the device received one notification a day.
    assert.ok(
        DAILY_AURA_REMINDERS.length >= MINIMUM_DAILY_REMINDERS,
        `expected at least ${MINIMUM_DAILY_REMINDERS} daily reminders, found ${DAILY_AURA_REMINDERS.length}`
    );
});

test("every reminder has its own identifier", () => {
    // Scheduling reuses the identifier, so a duplicate silently overwrites the
    // earlier reminder and quietly costs a notification a day.
    const identifiers = DAILY_AURA_REMINDERS.map(
        ({ identifier }) => identifier
    );

    assert.equal(new Set(identifiers).size, identifiers.length);
});

test("reminders are spread across waking hours", () => {
    const minutesOfDay = DAILY_AURA_REMINDERS.map(
        ({ hour, minute }) => hour * 60 + minute
    ).sort((left, right) => left - right);

    assert.ok(minutesOfDay[0] >= 7 * 60, "first reminder must not land before 7am");
    assert.ok(
        minutesOfDay[minutesOfDay.length - 1] <= 22 * 60,
        "last reminder must not land after 10pm"
    );

    minutesOfDay.forEach((minutes, index) => {
        if (index === 0) return;
        assert.ok(
            minutes - minutesOfDay[index - 1] >= 60,
            "reminders must be at least an hour apart so they do not stack up"
        );
    });
});

test("no reminder asks for something the app cannot do", () => {
    // Hydration reminders shipped against an app with no water logging: the
    // notification asked for something with nowhere to record it.
    DAILY_AURA_REMINDERS.forEach(({ identifier, title, body }) => {
        assert.deepEqual(
            findOffAppReminderTerms(`${title} ${body}`),
            [],
            `reminder "${identifier}" mentions a feature this app does not have`
        );
    });
});

test("retired reminders are not also live ones", () => {
    // The cleanup path cancels every retired id. Listing a live reminder there
    // would delete it from the queue on the next refresh.
    const liveIdentifiers = new Set(
        DAILY_AURA_REMINDERS.map(({ identifier }) => identifier)
    );

    RETIRED_AURA_NOTIFICATION_IDS.forEach((identifier) => {
        assert.equal(
            liveIdentifiers.has(identifier),
            false,
            `"${identifier}" is scheduled and cancelled at the same time`
        );
    });
});

test("reminders are audible", () => {
    // All three of these were off at once: the Android channel had no sound and
    // no vibration, and the content muted iOS on top of it. The reminders fired
    // on time and in silence, which a user cannot tell apart from broken.
    assert.equal(AURA_REMINDER_ALERT.channelSound, "default");
    assert.equal(AURA_REMINDER_ALERT.enableVibrate, true);
    assert.equal(AURA_REMINDER_ALERT.contentSound, true);
});

test("the active channel is not one of the retired ones", () => {
    // Android channels are immutable, so corrected sound settings only reach an
    // install that already has the old channel under a new id. Reusing a
    // retired id would ship the fix and change nothing on real devices.
    assert.ok(
        !RETIRED_AURA_CHANNEL_IDS.includes(AURA_REMINDER_CHANNEL_ID),
        `${AURA_REMINDER_CHANNEL_ID} is retired; bump the version`
    );
});

test("the silent channel is retired so it stops being used", () => {
    assert.ok(RETIRED_AURA_CHANNEL_IDS.includes("aura-reminders-v2"));
});
