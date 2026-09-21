import crypto from "crypto";

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 72;

export const validatePassword = (password) => {
  const value = typeof password === "string" ? password : "";
  if (value.length < PASSWORD_MIN_LENGTH) return `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`;
  if (value.length > PASSWORD_MAX_LENGTH) return `Password must be at most ${PASSWORD_MAX_LENGTH} characters.`;
  if (!/[A-Za-z]/.test(value)) return "Password must contain at least one letter.";
  if (!/[0-9]/.test(value)) return "Password must contain at least one number.";
  if (/^\s|\s$/.test(value)) return "Password cannot start or end with a space.";
  return null;
};

const TEMP_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";

export const generateTemporaryPassword = () => {
  const block = () =>
    Array.from({ length: 4 }, () => TEMP_ALPHABET[crypto.randomInt(TEMP_ALPHABET.length)]).join("");
  let pwd = `${block()}-${block()}-${block()}`;
  while (!/[0-9]/.test(pwd) || !/[A-Za-z]/.test(pwd)) {
    pwd = `${block()}-${block()}-${block()}`;
  }
  return pwd;
};
