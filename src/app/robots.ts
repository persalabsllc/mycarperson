import type { MetadataRoute } from "next";
import { profiles } from "@/lib/profiles";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/review/",
        "/account",
        "/studio",
        "/preview",
        "/saved",
        "/moderation",
        "/examples",
        ...profiles.map((person) => `/${person.slug}$`),
      ],
    },
  };
}
