-- Les moments de la séquence (2026-12-08) : le plan garde le TEXTE de son moment (le numéro affiché vient de sa position dans le brief),
-- la scène son lieu et son moment de la journée. Colonnes facultatives : rien n'est reconstitué pour les films existants.
ALTER TABLE "plans" ADD COLUMN IF NOT EXISTS "moment" text;
--> statement-breakpoint
ALTER TABLE "scenes" ADD COLUMN IF NOT EXISTS "lieu" text;
--> statement-breakpoint
ALTER TABLE "scenes" ADD COLUMN IF NOT EXISTS "moment_journee" text;
