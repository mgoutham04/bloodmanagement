// Hashes new passwords with bcrypt and verifies legacy scrypt hashes during migration.
import bcrypt from "bcryptjs";
import { scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCallback);
const KEY_LENGTH = 64;

export async function hashPassword(password) {
  return bcrypt.hash(password, 12);
}

async function verifyLegacyPassword(password, passwordHash) {
  const [algorithm, saltHex, keyHex] = passwordHash.split("$");
  if (algorithm !== "scrypt" || !saltHex || !keyHex) return false;
  const expectedKey = Buffer.from(keyHex, "hex");
  if (expectedKey.length !== KEY_LENGTH) return false;
  const actualKey = await scrypt(password, Buffer.from(saltHex, "hex"), KEY_LENGTH);
  return timingSafeEqual(expectedKey, actualKey);
}

export async function verifyPassword(password, passwordHash) {
  if (passwordHash.startsWith("$2")) return bcrypt.compare(password, passwordHash);
  return verifyLegacyPassword(password, passwordHash);
}
