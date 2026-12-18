// The shape of things people type or send us, checked the same way
// everywhere (browser and server).

/** The longest address email allows. */
export const MAX_EMAIL_LENGTH = 254;

// Deliberately simple: something@something.tld, no spaces.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isEmail = (value: string): boolean => value.length <= MAX_EMAIL_LENGTH && EMAIL.test(value);

/** A registration, admin or application id. */
export const isUuid = (value: unknown): value is string => typeof value === "string" && UUID.test(value);
