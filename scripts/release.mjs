export function releaseConfig(tag, apiOrigin) {
  if (!/^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(tag)) {
    throw Error("Expected a stable tag such as v1.2.3");
  }

  const url = URL.parse(apiOrigin);
  if (
    !url ||
    url.protocol !== "https:" ||
    ![url.origin, url.origin + "/"].includes(apiOrigin) ||
    !url.hostname.includes(".") ||
    /^[\d.]+$/.test(url.hostname) ||
    /\.(local|localhost|internal)$/.test(url.hostname)
  ) {
    throw Error("Set SLOP_API_ORIGIN to the production HTTPS origin without a path");
  }

  return { version: tag.slice(1), origin: url.origin };
}
