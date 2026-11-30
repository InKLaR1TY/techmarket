export const supportsOnlineSearch = true;

export async function load(path, parameters, signal) {
  const response = await fetch(`${path}?${parameters}`, { signal });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error);
  return body;
}
