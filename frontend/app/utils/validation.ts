// input validation utilities for authentication forms

// known placeholder or disposable email domains that should not be accepted
const BLOCKED_DOMAINS = new Set([
  "test.com",
  "testing.com",
  "example.com",
  "example.org",
  "example.net",
  "sample.com",
  "domain.com",
  "mailinator.com",
  "tempmail.com",
  "throwaway.com",
  "fake.com",
  "fakeemail.com",
  "invalid.com",
  "testmail.com",
  "asdf.com",
]);

// known placeholder email prefixes often paired with popular providers
const BLOCKED_EXACT_EMAILS = new Set([
  "test@test.com",
  "admin@admin.com",
  "user@user.com",
  "email@email.com",
  "asdf@asdf.com",
  "demo@demo.com",
  "sample@sample.com",
  "fake@fake.com",
  "test@gmail.com",
  "testing@gmail.com",
  "admin@gmail.com",
  "user@example.com",
]);

// validates full name ensuring realistic names and no symbol/number-only spam
export function validateName(name: string): string | null {
  const trimmed = name.trim();

  if (!trimmed) {
    return "Name is required.";
  }

  if (trimmed.length < 3 || trimmed.length > 70) {
    return "Please enter a valid name.";
  }

  // must contain at least 2 letters
  const letterMatches = trimmed.match(/[a-zA-Z]/g);
  if (!letterMatches || letterMatches.length < 2) {
    return "Please enter a valid name.";
  }

  // cannot contain mostly digits or unusual symbols
  const validNameRegex = /^[a-zA-ZÀ-ÿ][a-zA-ZÀ-ÿ0-9' ._-]*[a-zA-ZÀ-ÿ.]$/;
  if (!validNameRegex.test(trimmed)) {
    return "Please enter a valid name.";
  }

  // ensure it does not consist primarily of numbers
  const digits = (trimmed.match(/\d/g) || []).length;
  if (digits > 2) {
    return "Please enter a valid name.";
  }

  return null;
}

// validates email address checking standard rfc format and rejecting placeholder/test domains
export function validateEmail(email: string): string | null {
  const trimmed = email.trim().toLowerCase();

  if (!trimmed) {
    return "Email is required.";
  }

  // standard email format check
  const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
  if (!emailRegex.test(trimmed)) {
    return "Please enter a valid email address.";
  }

  // check explicit dummy emails
  if (BLOCKED_EXACT_EMAILS.has(trimmed)) {
    return "Please enter a valid email address.";
  }

  const [, domain] = trimmed.split("@");
  if (!domain) {
    return "Please enter a valid email address.";
  }

  // check blocked domain list
  if (BLOCKED_DOMAINS.has(domain)) {
    return "Please enter a valid email address.";
  }

  // check domain label length
  const domainParts = domain.split(".");
  if (domainParts.some((part) => part.length === 0)) {
    return "Please enter a valid email address.";
  }

  const tld = domainParts[domainParts.length - 1];
  if (tld.length < 2) {
    return "Please enter a valid email address.";
  }

  return null;
}

// validates password ensuring security standard
export function validatePassword(password: string): string | null {
  if (!password) {
    return "Password is required.";
  }

  if (password.length < 8) {
    return "Password must be at least 8 characters.";
  }

  // check for at least 1 letter and 1 number or special character
  const hasLetter = /[a-zA-Z]/.test(password);
  const hasNumberOrSymbol = /[\d!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(password);

  if (!hasLetter || !hasNumberOrSymbol) {
    return "Password must include letters and numbers.";
  }

  return null;
}
