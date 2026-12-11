// Stable per-shot sample. This affects presentation/transport only, never physics
// or sensor observations. Keep every missile, unsplit round and debris object.
export function displayProjectiles(projectiles){return projectiles.filter(p=>p.kind!=='fragment'||p.visual!==false);}
