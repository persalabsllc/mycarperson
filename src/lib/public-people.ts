import { averageRating, profiles, type Profile } from "./profiles";

export type DirectoryPerson = Pick<
  Profile,
  | "slug"
  | "name"
  | "role"
  | "dealership"
  | "city"
  | "state"
  | "headline"
  | "specialties"
  | "brands"
  | "years"
  | "color"
> & {
  sample: boolean;
  photoUrl?: string;
  reviewCount: number;
  rating: string | null;
};

export type ContactPerson = Pick<
  Profile,
  "slug" | "name" | "role" | "dealership" | "city" | "state" | "email" | "phone"
> & { sample: boolean };

export function exampleCard(profile: Profile): DirectoryPerson {
  const {
    slug,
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
    reviews,
  } = profile;
  return {
    slug,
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
    sample: true,
    rating: averageRating(reviews),
    reviewCount: reviews.length,
  };
}

export const exampleCards = profiles.map(exampleCard);
