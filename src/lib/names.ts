const HONORIFIC_REGEX = /^(mr\.?|mrs\.?|ms\.?|miss|dr\.?|engr\.?|prof\.?|mx\.?|sir|madam)\s+/i;

/**
 * Strips leading honorific titles (e.g. "Mr Bilal Yousaf" -> "Bilal Yousaf")
 * while keeping the employee's real full name intact.
 */
export function stripHonorific(rawName: string): string {
  let clean = (rawName || '').replace(/\s+/g, ' ').trim();
  while (HONORIFIC_REGEX.test(clean)) {
    clean = clean.replace(HONORIFIC_REGEX, '').trim();
  }
  return clean || (rawName || '').trim();
}

/**
 * Computes clean initials after stripping honorifics
 * (e.g. "Mr Bilal Yousaf" -> "BY", never "MY").
 */
export function getCleanInitials(rawName: string): string {
  const clean = stripHonorific(rawName);
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '★';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
