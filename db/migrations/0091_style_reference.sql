-- La référence visuelle propre au film (2026-12-11), réglée sur la page du brief : quand elle est remplie, elle remplace le nom du style de la
-- bibliothèque dans la signature de chaque prompt d'image et de plan. Vide par défaut : rien ne change pour les films existants.
ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "style_reference" text DEFAULT '' NOT NULL;
