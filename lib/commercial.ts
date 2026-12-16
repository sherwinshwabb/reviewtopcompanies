/**
 * Paid placement. The listing carries one "Sponsored" line on its category
 * card, linking to /advertising-disclosure. Contact promotions also disclose
 * the paid placement, and outbound links carry rel="sponsored". Paid links
 * keep the referrer and carry UTMs so Citadel's CRM can attribute the lead.
 */
export const goldPaidPlacement = {
  providerId: "citadel-gold",
  tag: "Sponsored",
};
export const isPaidPlacement = (providerId: string) =>
  providerId === goldPaidPlacement.providerId;
/** Paid placements are marked sponsored; other commercial links are nofollow. */
export const outboundRel = (providerId: string) =>
  isPaidPlacement(providerId)
    ? "noopener sponsored"
    : "noopener noreferrer nofollow";
