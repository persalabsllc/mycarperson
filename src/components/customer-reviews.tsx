import type { PublicReview } from "@/lib/review-types";
import { initials } from "@/lib/profiles";
import { ReportReview } from "./review-controls";
import styles from "./reviews.module.css";

export function CustomerReviews({ reviews }: { reviews: PublicReview[] }) {
  return <section className="profile-content-section" id="reviews" aria-labelledby="customer-review-title">
    <div className="reviews-heading"><h2 id="customer-review-title">Customer reviews</h2></div>
    {reviews.length === 0 ? <p className={styles.muted}>No customer reviews yet.</p> :
      <>
        {reviews.map(review => <article id={`review-${review.id}`} className="review" key={review.id}>
          <div className="review-top">
            <span className="review-initial" aria-hidden="true">{initials(review.name)}</span>
            <div className="review-author"><strong>{review.name}</strong>
              <p>{new Date(review.createdAt).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" })} · {review.source === "desk" ? (review.deskMethod === "code" ? "Desk review · One-time code" : "Desk review · Email confirmed") : "Customer invitation"}</p>
            </div>
            <strong className={styles.stars} aria-label={`${review.rating} out of 5 stars`}>{"★".repeat(review.rating)}<span>{"☆".repeat(5 - review.rating)}</span></strong>
          </div>
          <p className={styles.reviewText}>{review.text}</p>
          <ReportReview id={review.id} />
        </article>)}
      </>}
  </section>;
}
