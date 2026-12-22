const HONORIFIC_REGEX = /^(mr\.?|mrs\.?|ms\.?|miss|dr\.?|engr\.?|prof\.?|mx\.?|sir|madam)\s+/i;

/**
 * Removes leading honorifics strictly for computing clean initials
 * (e.g. "Mr Bilal Yousaf" -> "Bilal Yousaf" so initials are "BY", never "MY").
 */
export function stripHonorific(rawName: string): string {
  let clean = (rawName || '').replace(/\s+/g, ' ').trim();
  while (HONORIFIC_REGEX.test(clean)) {
    clean = clean.replace(HONORIFIC_REGEX, '').trim();
  }
  return clean || (rawName || '').trim();
}

/**
 * Formats display name keeping required honorifics cleanly normalized
 * (e.g. "mr. bilal yousaf" -> "Mr Bilal Yousaf", "miss sara ali" -> "Miss Sara Ali").
 */
export function formatDisplayName(rawName: string): string {
  const trimmed = (rawName || '').replace(/\s+/g, ' ').trim();
  if (!trimmed) return '';
  const match = trimmed.match(/^(mr|mrs|ms|miss|dr|engr|prof|mx|sir|madam)\.?\s+(.*)$/i);
  if (match) {
    const titleRaw = match[1].toLowerCase();
    const rest = match[2].trim();
    const titleMap: Record<string, string> = {
      mr: 'Mr',
      mrs: 'Mrs',
      ms: 'Ms',
      miss: 'Miss',
      dr: 'Dr',
      engr: 'Engr',
      prof: 'Prof',
      mx: 'Mx',
      sir: 'Sir',
      madam: 'Madam',
    };
    return `${titleMap[titleRaw] || match[1]} ${rest}`;
  }
  return trimmed;
}

/**
 * Computes clean 2-letter initials after skipping honorifics
 * ("Mr Bilal Yousaf" -> "BY", "Miss Sara Ali" -> "SA").
 */
export function getCleanInitials(rawName: string): string {
  const clean = stripHonorific(rawName);
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '★';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
