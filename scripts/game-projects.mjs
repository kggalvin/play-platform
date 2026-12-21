import { readdir, readFile } from 'node:fs/promises';

export async function gameProjects(root = new URL('../games/', import.meta.url)) {
  const projects = [];
  for (const directory of await readdir(root, { withFileTypes: true })) {
    if (!directory.isDirectory()) continue;
    const location = new URL(`${directory.name}/`, root);
    let legacy;
    try {
      legacy = JSON.parse(await readFile(new URL('upstream.json', location), 'utf8'));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    let native = false;
    try {
      await readFile(new URL('tsconfig.json', location));
      native = true;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    if (!native && !legacy) throw new Error(`Unrecognized game project: ${directory.name}`);
    projects.push({ name: directory.name, location, native, legacy });
  }
  return projects;
}