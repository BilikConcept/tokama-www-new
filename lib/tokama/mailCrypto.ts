import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/** AES-256-GCM for the booking mailbox password. Key material comes from TOKAMA_MAIL_SECRET. */
function key() {
  const secret = process.env.TOKAMA_MAIL_SECRET?.trim();
  if (!secret || secret.length < 16) throw new Error("Brak TOKAMA_MAIL_SECRET (min. 16 znaków) w zmiennych środowiskowych.");
  return createHash("sha256").update(secret).digest();
}

export function encryptMailSecret(plain: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64"), cipher.getAuthTag().toString("base64"), data.toString("base64")].join(".");
}

export function decryptMailSecret(payload: string) {
  const [version, iv, tag, data] = payload.split(".");
  if (version !== "v1" || !iv || !tag || !data) throw new Error("Nieprawidłowy format zaszyfrowanego hasła.");
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64"));
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]).toString("utf8");
}
