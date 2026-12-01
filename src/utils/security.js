const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

/**
 * Generate a high-entropy registration or ticket code using Web Crypto API.
 * Output matches ^(JPF|TKT)-2027-[A-Z0-9]{8}$
 */
export function generateSecureCode(prefix) {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  let suffix = '';
  for (let i = 0; i < bytes.length; i += 1) {
    suffix += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return `${prefix}-2027-${suffix}`;
}

/**
 * Mask a person's name before storing it in the public lookup collection
 * so full names and personal details are not exposed on public lookup.
 */
export function maskDisplayName(name) {
  const cleaned = String(name || '').trim();
  if (!cleaned) return 'Peserta';
  return cleaned
    .split(/\s+/)
    .map((part, idx) => {
      if (idx === 0 && part.length > 2) {
        return part.slice(0, 2) + '*'.repeat(Math.min(4, part.length - 2));
      }
      if (part.length <= 1) return part;
      return part[0] + '*'.repeat(Math.min(3, part.length - 1));
    })
    .join(' ');
}

/**
 * Validate hex color (#RRGGBB) before applying to CSS custom properties.
 */
export function sanitizeHexColor(value, fallback) {
  return /^#[0-9a-fA-F]{6}$/.test(String(value || '').trim()) ? value.trim() : fallback;
}

/**
 * Validate image URLs to block javascript:, data:, or CSS injection payloads.
 */
export function sanitizeImageUrl(rawUrl, fallback = '') {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return fallback;

  // Allow safe relative asset paths inside the site bundle
  if (/^\.?\/?assets\/[a-zA-Z0-9._/-]+$/.test(trimmed)) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.href;
    }
  } catch {
    return fallback;
  }

  return fallback;
}

/**
 * Neutralize CSV formula injection (=, +, -, @, tab, CR) and quote properly.
 */
export function sanitizeCsvCell(raw) {
  let str = String(raw ?? '').replace(/\r?\n/g, ' ');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

/**
 * Normalize Indonesian WhatsApp / phone numbers while checking basic validity.
 */
export function isValidPhone(phone) {
  const cleaned = String(phone || '').trim();
  return /^[0-9+\-\s]{8,20}$/.test(cleaned);
}

/**
 * Validate public registration/ticket code syntax before querying Firestore.
 */
export function isValidPublicCode(code) {
  return /^(JPF|TKT)-2027-[A-Z0-9]{8}$/.test(String(code || '').trim().toUpperCase());
}
