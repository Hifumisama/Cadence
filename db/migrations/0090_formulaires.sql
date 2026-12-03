-- Formulaire de création d'un film (2026-12-03) : le brouillon gardé côté serveur dès la validation du pitch, un par projet.
-- `statut` : en_cours | clappe (varchar, aucun enum). `version` protège les écritures concurrentes (écran et worker).
CREATE TABLE "formulaires" (
  "id" serial PRIMARY KEY NOT NULL,
  "project_id" integer NOT NULL,
  "statut" varchar(10) DEFAULT 'en_cours' NOT NULL,
  "contenu" jsonb NOT NULL,
  "version" integer DEFAULT 1 NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL,
  CONSTRAINT "formulaires_project_id_unique" UNIQUE("project_id")
);
--> statement-breakpoint
ALTER TABLE "formulaires" ADD CONSTRAINT "formulaires_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;
