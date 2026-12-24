import assert from "node:assert/strict";
import { createServer } from "node:http";
import { registerHooks } from "node:module";
import test, { after } from "node:test";

// The real axios client against a local server whose refresh answer varies.
let refreshStatus = 200;
const server = createServer((request, response) => {
    if (request.url === "/auth/refresh") {
        if (refreshStatus === null) return request.socket.destroy();
        response.writeHead(refreshStatus, { "Content-Type": "application/json" });
        return response.end(JSON.stringify(refreshStatus === 200 ? { accessToken: "new" } : {}));
    }
    response.writeHead(request.headers.authorization === "Bearer new" ? 200 : 401);
    return response.end("{}");
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
after(() => server.close());
process.env.EXPO_PUBLIC_API_URL = `http://127.0.0.1:${server.address().port}`;

const auth = (globalThis.__sessionAuth = {
    accessToken: "old",
    refreshToken: "refresh",
    signOuts: [],
    setTokens: async ({ accessToken }) => { auth.accessToken = accessToken; },
    clearAuth: async (options) => { auth.signOuts.push(options); },
});
registerHooks({
    resolve(specifier, context, nextResolve) {
        return specifier.endsWith("/store/authStore")
            ? {
                url: "data:text/javascript,export const useAuthStore = { getState: () => globalThis.__sessionAuth };",
                shortCircuit: true,
            }
            : nextResolve(specifier, context);
    },
});
const { default: api } = await import("../axios.ts");

const requestWith = async (status) => {
    refreshStatus = status;
    auth.accessToken = "old";
    auth.signOuts = [];
    return api.post("/anything", {}).then(() => "ok", () => "failed");
};

test("a refresh that fails without the server refusing it keeps the user signed in", async () => {
    for (const status of [null, 500, 503, 429]) {
        assert.equal(await requestWith(status), "failed");
        assert.deepEqual(auth.signOuts, [], `status ${status}`);
    }
});

test("a refused refresh ends the session but keeps work not uploaded yet", async () => {
    assert.equal(await requestWith(401), "failed");
    assert.deepEqual(auth.signOuts, [{ expired: true }]);
});

test("a good refresh retries the request", async () => {
    assert.equal(await requestWith(200), "ok");
    assert.deepEqual(auth.signOuts, []);
});
