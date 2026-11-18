import { parseFile } from './parser/routes.mjs';
import { makeTrail, confirmCoordinates } from './parser/trail.mjs';

export async function prepare(file, crs, category, tags) {
  const { routes } = await parseFile(file);
  return routes.map((input) => {
    const { name, date, notes, recorded, segments, waypoints } = confirmCoordinates(
      makeTrail(input),
      crs,
    );
    return {
      name,
      date,
      notes,
      recorded,
      segments,
      waypoints,
      category,
      tags,
      sourceCrs: crs,
      source: input.source,
    };
  });
}
