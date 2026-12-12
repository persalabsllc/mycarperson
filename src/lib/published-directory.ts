import { cache } from "react";
import { splitTags } from "./draft";
import type { DirectoryPerson } from "./public-people";
import type { MemberProfile } from "./member-profile-types";
import { publicReviewsFor, type CustomerReview } from "./review-types";
import { readByField, readState } from "./store";

function memberCard(
  member: MemberProfile,
  reviews: { rating: number }[],
): DirectoryPerson {
  const {
    name,
    role,
    dealership,
    city,
    state,
    headline,
    specialties,
    brands,
    years,
    color,
  } = member.draft;
  return {
    slug: member.handle,
    name,
    role,
    dealership,
    city,
    state,
    headline,
    years,
    color,
    specialties: splitTags(specialties),
    brands: splitTags(brands),
    sample: false,
    photoUrl: member.photo || undefined,
    reviewCount: reviews.length,
    rating: reviews.length
      ? (
          reviews.reduce((total, review) => total + review.rating, 0) /
          reviews.length
        ).toFixed(1)
      : null,
  };
}

export async function listPublicPeople() {
  const state = await readState(["profiles", "reviews"]);
  const byAccount = new Map<string, CustomerReview[]>();
  for (const review of state.reviews) {
    const group = byAccount.get(review.accountId);
    if (group) group.push(review);
    else byAccount.set(review.accountId, [review]);
  }
  return state.profiles.map((member) =>
    memberCard(
      member,
      publicReviewsFor(byAccount.get(member.accountId) ?? [], member.accountId),
    ),
  );
}

export const findPublicPerson = cache(async (handle: string) => {
  const [member] = await readByField("profiles", "handle", handle);
  if (!member) return null;
  const reviews = publicReviewsFor(
    await readByField("reviews", "accountId", member.accountId),
    member.accountId,
  );
  return { member, reviews, card: memberCard(member, reviews) };
});
