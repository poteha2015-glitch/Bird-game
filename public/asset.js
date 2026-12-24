// The downloadable build embeds its artwork. The server serves the same files directly.
export const asset = (path) => globalThis.birdArt?.[path] ?? path
