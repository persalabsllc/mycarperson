import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  ChevronRight,
  MapPin,
  BriefcaseBusiness,
  Star,
  Fingerprint,
  ArrowUpRight,
} from "lucide-react";
import { publicRecommendations } from "@/lib/recommendations";
import { getRelationship } from "@/lib/network";
import { ConnectionControls } from "@/components/connection-controls";
import networkStyles from "@/components/network.module.css";
import { CustomerReviews } from "@/components/customer-reviews";
import { WorkTimeline } from "@/components/work-timeline";
import { workTimeline } from "@/lib/work-history";
import { findPublicPerson } from "@/lib/published-directory";
import { exampleCard } from "@/lib/public-people";
import { profiles, initials } from "@/lib/profiles";
import { Avatar } from "@/components/profile-card";
import { PreviewNote } from "@/components/shell";
import {
  ShareProfile,
  ContactCard,
  ReviewForm,
} from "@/components/profile-actions";

type Props = { params: Promise<{ slug: string }> };
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const sample = profiles.find((p) => p.slug === slug);
  const person = sample || (await findPublicPerson(slug))?.card;
  if (!person)
    return {
      title: "Person not found",
      robots: { index: false, follow: false },
    };
  return {
    title: `${person.name} — ${person.role}${sample ? " (Example)" : ""}`,
    description: `${sample ? "Example profile. " : ""}${person.name}, ${person.role} in ${person.city}, ${person.state}. ${person.headline}`,
    robots: { index: !sample, follow: !sample },
  };
}
function Stars({ rating }: { rating: number }) {
  return (
    <span className="stars" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          aria-hidden="true"
          key={n}
          size={15}
          fill={n <= rating ? "currentColor" : "none"}
        />
      ))}
    </span>
  );
}

export default async function ProfilePage({ params }: Props) {
  const { slug } = await params;
  const sample = profiles.find((p) => p.slug === slug);
  const published = sample ? null : await findPublicPerson(slug);
  const card = sample ? exampleCard(sample) : published?.card;
  const details = sample || published?.member.draft;
  if (!card || !details) notFound();
  const person = { ...card, phone: details.phone, email: details.email };
  const history = published ? workTimeline(published.member.draft) : sample?.experience ?? [];
  const first = person.name.split(" ")[0];
  const [relationship, recommendations] = published
    ? await Promise.all([getRelationship(person.slug), publicRecommendations(published.member.accountId)])
    : [null, []];
  return (
    <div className="page-width inner-page">
      <div className="breadcrumbs">
        <Link href="/">Find your person</Link>
        <ChevronRight size={13} />
        <span>{person.name}</span>
      </div>
      {sample && (
        <PreviewNote>
          This is a fictional example profile with illustrative reviews, work
          history, and contact details.
        </PreviewNote>
      )}
      <div className="profile-cover">
        <div>
          <span className="eyebrow">THE PERSON BEHIND THE PROFILE</span>
          <h2>{person.headline}</h2>
        </div>
        <ShareProfile person={person} />
      </div>
      <div className="profile-layout">
        <div className="profile-main">
          <section className="profile-identity">
            <Avatar
              name={person.name}
              color={person.color}
              photo={person.photoUrl}
              large
            />
            <h1>{person.name}</h1>
            <p className="profile-role">
              {person.role} at <strong>{person.dealership}</strong>
            </p>
            <div className="profile-meta">
              <span>
                <MapPin size={16} />
                {person.city}, {person.state}
              </span>
              <span>
                <BriefcaseBusiness size={16} />
                {person.years === 0
                  ? "New to automotive"
                  : `${person.years} ${person.years === 1 ? "year" : "years"} in automotive`}
              </span>
              <a className="rating" href="#reviews">
                {person.reviewCount > 0 && (
                  <>
                    <Star size={15} fill="currentColor" />
                    <strong>{person.rating}</strong> ·{" "}
                  </>
                )}
                {person.reviewCount || "No"} {person.sample && "sample "}
                {person.reviewCount === 1 ? "review" : "reviews"}
              </a>
            </div>
            <div className="tag-row">
              {person.specialties.map((s) => (
                <span className="tag" key={s}>
                  {s}
                </span>
              ))}
            </div>
            {relationship && <div className={networkStyles.profileActions}>
              <ConnectionControls handle={person.slug} status={relationship.status} revision={relationship.revision} />
            </div>}
          </section>
          <nav className="profile-tabs" aria-label="Profile sections">
            {(details.bio || person.brands.length > 0 || sample) && (
              <a href="#about">About {first}</a>
            )}
            <a href="#reviews">Reviews ({person.reviewCount})</a>
            <a href="#experience">Experience</a>
          </nav>
          {(details.bio || person.brands.length > 0 || sample) && (
            <section className="profile-content-section" id="about">
              <h2>A little about me</h2>
              {details.bio && <p>{details.bio}</p>}
              <dl className="detail-pairs">
                {person.brands.length > 0 && (
                  <div>
                    <dt>BRANDS I KNOW</dt>
                    <dd>
                      <div className="tag-row">
                        {person.brands.map((b) => (
                          <span className="tag" key={b}>
                            {b}
                          </span>
                        ))}
                      </div>
                    </dd>
                  </div>
                )}
                {sample && (
                  <div>
                    <dt>LET’S TALK IN</dt>
                    <dd>{sample.languages.join(" · ")}</dd>
                  </div>
                )}
              </dl>
            </section>
          )}
          {sample ? (
            <section className="profile-content-section" id="reviews">
              <div className="reviews-heading">
                <h2>From the driver’s seat</h2>
                <ReviewForm name={person.name} />
              </div>
              <div className="reviews-summary">
                <span className="review-score">{person.rating}</span>
                <div>
                  <Stars rating={Math.round(Number(person.rating))} />
                  <p>
                    {sample.reviews.length} illustrative reviews · Not verified
                    customer feedback
                  </p>
                </div>
              </div>
              {sample.reviews.map((review) => (
                <article className="review" key={review.name}>
                  <div className="review-top">
                    <span className="review-initial" aria-hidden="true">
                      {initials(review.name)}
                    </span>
                    <div className="review-author">
                      <strong>{review.name}</strong>
                      <p>
                        {new Intl.DateTimeFormat("en-US", {
                          month: "long",
                          day: "numeric",
                          year: "numeric",
                          timeZone: "UTC",
                        }).format(new Date(review.date))}
                      </p>
                    </div>
                    <Stars rating={review.rating} />
                  </div>
                  <h3>{review.title}</h3>
                  <p>{review.body}</p>
                  <span className="tag">{review.experience} · Sample</span>
                </article>
              ))}
            </section>
          ) : (
            published && (
              <CustomerReviews reviews={published.reviews} />
            )
          )}
          <section className="profile-content-section" id="experience">
            <div className="experience-heading">
              <h2>My road so far</h2>
              {relationship?.status === "self" && (
                <Link className="text-link" href="/studio#work-history">Edit work history</Link>
              )}
            </div>
            <WorkTimeline entries={history} recommendations={recommendations} own={relationship?.status === "self"} />
          </section>
        </div>
        <aside className="profile-aside">
          <ContactCard person={person} />
          {sample && <div className="profile-promo">
            <Fingerprint size={31} />
            <h3>There’s a place for your story, too.</h3>
            <p>
              In the car business? Start building a profile that puts your name
              first.
            </p>
            <Link className="text-link" href="/studio">
              Build your profile <ArrowUpRight size={17} />
            </Link>
          </div>}
        </aside>
      </div>
    </div>
  );
}
