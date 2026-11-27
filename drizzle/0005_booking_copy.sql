-- Phase 4 copy (plan 4.9): deposit-based process steps and FAQ. Only touches
-- rows that still have the original seed wording, so edits made in the admin survive.

UPDATE "settings"
SET "value" = '[{"title":"Request a date","body":"Pick a package and a free date in the booking form. Nothing is charged yet."},{"title":"I accept and send deposit details","body":"If the date works, I hold it for you and send payment details by email."},{"title":"Pay the ₱500 deposit to confirm","body":"Your booking is confirmed once the deposit arrives. Then we plan the concept, outfits and location."},{"title":"Shoot day","body":"Relaxed direction on the day so you can focus on being yourself."},{"title":"Photos within a week","body":"Your edited gallery is delivered online, ready to download and share."}]'::jsonb,
    "updated_at" = now()
WHERE "key" = 'process'
  AND "value" = '[{"title":"Request a date","body":"Pick a package and send your preferred date through the booking form."},{"title":"Confirm and plan","body":"I reply to confirm availability and send details for the ₱500 deposit that secures your date. Then we talk through the concept, outfits and location."},{"title":"Shoot day","body":"Relaxed direction on the day so you can focus on being yourself."},{"title":"Receive your photos","body":"Your edited gallery is delivered online, ready to download and share."}]'::jsonb;
--> statement-breakpoint
UPDATE "faq"
SET "a" = 'Not yet. The form sends a request. If the date is free, I accept it and send details for the ₱500 reservation deposit. Your date is booked once the deposit is received.',
    "updated_at" = now()
WHERE "q" = 'Is my date booked once I send the form?'
  AND "a" = 'Not yet. The form sends a request. I reply to confirm whether the date is free, and it is only booked after that.';
--> statement-breakpoint
INSERT INTO "faq" ("q", "a", "active", "sort")
SELECT v.q, v.a, true, v.sort
FROM (VALUES
  ('Is the deposit refundable?', 'The ₱500 deposit is non-refundable, except if I have to cancel the shoot. Then you get it back in full.', 1),
  ('Can I reschedule?', 'Yes, once, with at least 5 days’ notice, and your deposit carries over. With less notice, it counts as a cancellation. A second reschedule needs a new deposit. Use the link in your confirmation email to ask for a new date.', 2),
  ('What if I’m running late?', 'Message me as soon as you can. Arriving 30 minutes to 1 hour late without notice counts as a no-show, and the deposit is forfeited.', 3),
  ('Can I use the photos for my business?', 'The photos are for personal use, including your own social media with credit. Business or commercial use needs a separate licence. Ask me for a quote.', 6)
) AS v(q, a, sort)
WHERE NOT EXISTS (SELECT 1 FROM "faq" f WHERE f."q" = v.q);
--> statement-breakpoint
-- Slot the original questions around the new ones (seed wording only).
UPDATE "faq" SET "sort" = 4 WHERE "q" = 'Where do shoots happen?' AND "sort" = 1;
--> statement-breakpoint
UPDATE "faq" SET "sort" = 5 WHERE "q" = 'How long until I get my photos?' AND "sort" = 2;
--> statement-breakpoint
UPDATE "faq" SET "sort" = 7 WHERE "q" = 'Can I add people or a video later?' AND "sort" = 3;
