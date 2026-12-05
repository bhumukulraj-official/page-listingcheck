import { randomBytes } from "node:crypto";

export interface Clock {
  now(): Date;
}

export interface IdSource {
  nextId(prefix: string): string;
  nextToken(byteLength?: number): string;
}

export const systemClock: Clock = {
  now: () => new Date(),
};

export const cryptoIdSource: IdSource = {
  nextId: (prefix: string) => `${prefix}_${randomBytes(12).toString("hex")}`,
  nextToken: (byteLength = 32) => randomBytes(byteLength).toString("base64url"),
};

export function createFixedClock(isoTimestamp: string): Clock {
  let currentMs = new Date(isoTimestamp).getTime();
  return {
    now: () => {
      const value = new Date(currentMs);
      currentMs += 1000;
      return value;
    },
  };
}

export function createStaticClock(isoTimestamp: string): Clock {
  const fixedMs = new Date(isoTimestamp).getTime();
  return {
    now: () => new Date(fixedMs),
  };
}

export function createSequentialIdSource(seed = "det"): IdSource {
  let counter = 0;
  return {
    nextId: (prefix: string) => {
      counter += 1;
      return `${prefix}_${seed}_${String(counter).padStart(6, "0")}`;
    },
    nextToken: (byteLength = 32) => {
      counter += 1;
      return `${seed}_token_${String(counter).padStart(6, "0")}_${"x".repeat(byteLength)}`.slice(
        0,
        Math.max(32, byteLength),
      );
    },
  };
}
