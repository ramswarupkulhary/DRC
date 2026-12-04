import assert from "node:assert/strict";
import { test } from "node:test";
import { safeAuthRedirect } from "./authRedirect";

test("authentication redirects stay on the site", () => {
    const fallback = "/profile";
    assert.equal(safeAuthRedirect("/events/drc-ultimate-rider/register?source=popup#form", fallback), "/events/drc-ultimate-rider/register?source=popup#form");
    for (const unsafe of [null, "https://example.com", "//example.com", "/\\example.com", "/\n/example.com", "javascript:alert(1)"]) {
        assert.equal(safeAuthRedirect(unsafe, fallback), fallback);
    }
});