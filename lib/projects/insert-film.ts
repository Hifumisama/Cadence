import { episodes, projects } from "../../db/schema";
import type { Db } from "../agents/appliers/common";

/** A project (a film) and its single episode. Give it a transaction: a project without its episode cannot be opened. */
export async function insertFilm(db: Db, nom: string): Promise<number> {
  const [project] = await db.insert(projects).values({ nom }).returning({ id: projects.id });
  if (!project) throw new Error("Échec de création du projet.");
  await db.insert(episodes).values({ projectId: project.id, numero: 1, titre: "" });
  return project.id;
}
