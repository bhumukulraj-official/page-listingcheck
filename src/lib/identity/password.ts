import argon2 from "argon2";

// OWASP Password Storage Cheat Sheet minimum for Argon2id (m=19 MiB, t=2, p=1).
export const ARGON2ID_PARAMS = {
  type: argon2.argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
  raw: false,
} as const;

// Pre-computed dummy hash shape generated lazily for unknown-email timing equalisation.
let dummyHashPromise: Promise<string> | null = null;

function getDummyHash(): Promise<string> {
  if (!dummyHashPromise) {
    dummyHashPromise = argon2.hash("dummy-timing-equaliser-never-matches", ARGON2ID_PARAMS);
  }
  return dummyHashPromise;
}

export async function hashPassword(plainPassword: string): Promise<string> {
  if (plainPassword.length < 12) {
    throw new Error("Password must be at least 12 characters long.");
  }
  if (plainPassword.length > 128) {
    throw new Error("Password must be at most 128 characters long.");
  }
  return argon2.hash(plainPassword, ARGON2ID_PARAMS);
}

export async function verifyPassword(hash: string | null, plainPassword: string): Promise<boolean> {
  const target = hash ?? (await getDummyHash());
  try {
    const matched = await argon2.verify(target, plainPassword);
    return hash !== null && matched;
  } catch {
    return false;
  }
}
