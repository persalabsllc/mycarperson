import test from "node:test";
import assert from "node:assert/strict";
import { exampleCards } from "../src/lib/public-people";
import { filterPeople } from "../src/lib/profiles";
import { publicLink } from "../src/lib/public-link";

test("member search never falls back to the sample directory", () => {
  const member = {
    ...exampleCards[0],
    slug: "member-handle",
    name: "Member Name",
    sample: false,
    rating: null,
    reviewCount: 0,
  };
  const search = (query: string) =>
    filterPeople([member], (p) => p.reviewCount, query, "", "All people");
  assert.deepEqual(search("Alex Morgan"), []);
  assert.equal(search("member name")[0].slug, member.slug);
});

test("production sharing uses the permanent alias until the custom domain is connected", () => {
  const oldSite = process.env.NEXT_PUBLIC_SITE_URL;
  const oldEnv = process.env.NEXT_PUBLIC_VERCEL_ENV;
  const oldAlias = process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL;
  try {
    delete process.env.NEXT_PUBLIC_SITE_URL;
    process.env.NEXT_PUBLIC_VERCEL_ENV = "production";
    process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL =
      "mycarperson.vercel.app";
    assert.equal(
      publicLink("/my-handle", "https://mycarperson-123-preview.vercel.app"),
      "https://mycarperson.vercel.app/my-handle",
    );
    assert.equal(
      publicLink("/my-handle", "https://mycarperson.com"),
      "https://mycarperson.com/my-handle",
    );
    process.env.NEXT_PUBLIC_SITE_URL = "https://mycarperson.com";
    assert.equal(
      publicLink("/my-handle", "https://mycarperson.vercel.app"),
      "https://mycarperson.com/my-handle",
    );
  } finally {
    const restore = (key: string, value: string | undefined) => {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    };
    restore("NEXT_PUBLIC_SITE_URL", oldSite);
    restore("NEXT_PUBLIC_VERCEL_ENV", oldEnv);
    restore("NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL", oldAlias);
  }
});
