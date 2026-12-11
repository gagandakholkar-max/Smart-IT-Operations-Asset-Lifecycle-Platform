export const ASSET_STATUSES = ['Available', 'Assigned', 'Under Maintenance', 'Damaged', 'Disposed'] as const;
export const TICKET_PRIORITIES = ['Low', 'Medium', 'High', 'Critical'] as const;
export const TICKET_STATUSES = ['Open', 'In Progress', 'Resolved', 'Closed'] as const;
export const SERVICE_TYPES = ['Preventive', 'Corrective', 'Warranty', 'Upgrade'] as const;
export const USER_ROLES = ['ADMIN', 'TECHNICIAN', 'EMPLOYEE'] as const;

export type AssetStatus = (typeof ASSET_STATUSES)[number];
export type TicketPriority = (typeof TICKET_PRIORITIES)[number];
export type TicketStatus = (typeof TICKET_STATUSES)[number];
export type ServiceType = (typeof SERVICE_TYPES)[number];
export type UserRole = (typeof USER_ROLES)[number];

const SAFE_NAME_RE = /^[A-Za-z0-9 .,'&/_()-]{2,100}$/;
const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,12}$/;
const PHONE_RE = /^[0-9+() -]{7,20}$/;
const LICENSE_KEY_RE = /^[A-Za-z0-9-]{6,100}$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function requirePositiveInt(value: unknown, field: string): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(num) || num <= 0) {
    throw new ValidationError(`${field} must be a positive integer.`);
  }
  return num;
}

export function optionalPositiveInt(value: unknown, field: string): number | null {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  return requirePositiveInt(value, field);
}

export function requireText(value: unknown, field: string, maxLength = 255): string {
  if (typeof value !== 'string') {
    throw new ValidationError(`${field} is required.`);
  }
  const trimmed = value.trim();
  if (!trimmed) {
    throw new ValidationError(`${field} cannot be empty.`);
  }
  if (trimmed.length > maxLength) {
    throw new ValidationError(`${field} must not exceed ${maxLength} characters.`);
  }
  return trimmed;
}

export function optionalText(value: unknown, field: string, maxLength = 255): string {
  if (value === null || value === undefined) {
    return '';
  }
  if (typeof value !== 'string') {
    throw new ValidationError(`${field} must be text.`);
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    throw new ValidationError(`${field} must not exceed ${maxLength} characters.`);
  }
  return trimmed;
}

export function requireSafeName(value: unknown, field: string): string {
  const text = requireText(value, field, 100);
  if (!SAFE_NAME_RE.test(text)) {
    throw new ValidationError(`${field} contains invalid characters.`);
  }
  return text;
}

export function requireEmail(value: unknown): string {
  const email = requireText(value, 'Email', 100).toLowerCase();
  if (!EMAIL_RE.test(email)) {
    throw new ValidationError('Invalid email address format.');
  }
  return email;
}

export function requirePhone(value: unknown): string {
  const phone = requireText(value, 'Phone', 20);
  if (!PHONE_RE.test(phone)) {
    throw new ValidationError('Invalid phone number format.');
  }
  return phone;
}

export function requireLicenseKey(value: unknown): string {
  const key = requireText(value, 'License key', 100).toUpperCase();
  if (!LICENSE_KEY_RE.test(key)) {
    throw new ValidationError('License key must be 6-100 alphanumeric or hyphen characters.');
  }
  return key;
}

export function requireIsoDate(value: unknown, field: string): string {
  const dateStr = requireText(value, `${field} date`, 10);
  if (!ISO_DATE_RE.test(dateStr)) {
    throw new ValidationError(`${field} date must follow YYYY-MM-DD format.`);
  }
  const parsed = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== dateStr) {
    throw new ValidationError(`${field} date is not a valid calendar date.`);
  }
  return dateStr;
}

export function requireNonNegativeAmount(value: unknown, field = 'Cost'): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num) || num < 0 || num > 9999999.99) {
    throw new ValidationError(`${field} must be between 0.00 and 9,999,999.99.`);
  }
  return Math.round(num * 100) / 100;
}

export function requireEnum<T extends readonly string[]>(value: unknown, allowed: T, field: string): T[number] {
  if (typeof value !== 'string' || !allowed.includes(value.trim())) {
    throw new ValidationError(`Invalid ${field}. Allowed: ${allowed.join(', ')}`);
  }
  return value.trim() as T[number];
}

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}
