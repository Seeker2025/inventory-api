import { randomBytes, type ScryptOptions, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scryptAsync = promisify<string, Buffer, number, ScryptOptions, Buffer>(scrypt);

interface Parameters {
  cost: number;
  blockSize: number;
  parallelization: number;
}

/** Used for new hashes. Existing ones are verified with the parameters stored in them. */
const PARAMETERS: Parameters = { cost: 2 ** 15, blockSize: 8, parallelization: 3 };
const SALT_BYTES = 16;
const KEY_BYTES = 32;

/** Returns `scrypt$cost$blockSize$parallelization$salt$key`, which is all that verifying needs. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  const key = await deriveKey(password, salt, KEY_BYTES, PARAMETERS);
  return formatHash(salt, key);
}

export async function verifyPassword(password: string, passwordHash: string): Promise<boolean> {
  const [, cost, blockSize, parallelization, salt, key] = passwordHash.split("$");
  const expected = Buffer.from(key, "base64");
  const actual = await deriveKey(password, Buffer.from(salt, "base64"), expected.length, {
    cost: Number(cost),
    blockSize: Number(blockSize),
    parallelization: Number(parallelization),
  });
  return timingSafeEqual(actual, expected);
}

/** Costs as much to verify as a real hash, but no known password matches it. */
export const unmatchablePasswordHash = formatHash(randomBytes(SALT_BYTES), randomBytes(KEY_BYTES));

function formatHash(salt: Buffer, key: Buffer): string {
  const { cost, blockSize, parallelization } = PARAMETERS;
  return [
    "scrypt",
    cost,
    blockSize,
    parallelization,
    salt.toString("base64"),
    key.toString("base64"),
  ].join("$");
}

function deriveKey(
  password: string,
  salt: Buffer,
  length: number,
  { cost, blockSize, parallelization }: Parameters,
): Promise<Buffer> {
  return scryptAsync(password, salt, length, {
    cost,
    blockSize,
    parallelization,
    // scrypt needs 128 * cost * blockSize bytes; Node's default limit is just below that.
    maxmem: 256 * cost * blockSize,
  });
}
