import { createRemoteJWKSet, jwtVerify } from "jose";

const local = (url: URL) =>
  import.meta.env.DEV &&
  url.protocol === "http:" &&
  ["127.0.0.1", "localhost"].includes(url.hostname);

export async function identity(request: Request, env: Env) {
  if (local(new URL(request.url))) return "local";
  const token = request.headers.get("Cf-Access-Jwt-Assertion");
  const { ACCESS_TEAM: team, ACCESS_AUD: aud, ADMIN_EMAIL: email } = env;
  if (!token || !team || !/^[a-z0-9-]+$/.test(team) || !aud || !email) return null;
  const issuer = "https://" + team + ".cloudflareaccess.com";
  try {
    const keys = createRemoteJWKSet(new URL(issuer + "/cdn-cgi/access/certs"));
    const { payload } = await jwtVerify(token, keys, {
      issuer,
      audience: aud,
      algorithms: ["RS256"],
      requiredClaims: ["exp", "email"],
    });
    if (typeof payload.email === "string" && payload.email.toLowerCase() === email.toLowerCase())
      return payload.email;
  } catch {
    return null;
  }
  return null;
}
