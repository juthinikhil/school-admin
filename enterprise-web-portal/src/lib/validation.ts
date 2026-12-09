import type { Role } from './school.svelte';

export const USERNAME_REGEX = /^[a-z0-9][a-z0-9._-]{1,38}[a-z0-9]$/;
export const FULLNAME_REGEX = /^[A-Za-z][A-Za-z\s.'-]{1,59}$/;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const STUDENT_ID_REGEX = /^[A-Za-z0-9_-]{3,24}$/;

export function sanitizeUsernameInput(raw: string): string {
  return String(raw || '').trim().toLowerCase();
}

export function validateUsername(raw: string): string {
  const val = sanitizeUsernameInput(raw);
  if (!val) return 'Username is required.';
  if (val.length < 3 || val.length > 40) return 'Username must be between 3 and 40 characters.';
  if (!USERNAME_REGEX.test(val)) {
    return 'Username may only use letters, numbers, dot (.), underscore (_), or hyphen (-) — no spaces or special symbols.';
  }
  return '';
}

export function validateFullName(raw: string): string {
  const val = String(raw || '').trim();
  if (val.length < 2 || val.length > 60) return 'Full name must be 2 to 60 characters.';
  if (!FULLNAME_REGEX.test(val)) {
    return 'Full name can only contain letters, spaces, dots, apostrophes, and hyphens (no numbers or special symbols).';
  }
  return '';
}

export function validatePassword(raw: string, { minLength = 6 }: { minLength?: number } = {}): string {
  const val = String(raw || '');
  if (!val) return 'Password is required.';
  if (/[\x00-\x1F\x7F]/.test(val)) return 'Password contains invalid control characters.';
  if (val.trim().length < minLength) return `Password must be at least ${minLength} characters.`;
  if (val.length > 64) return 'Password must be 64 characters or fewer.';
  return '';
}

export function validateEmailOptional(raw: string): string {
  const val = String(raw || '').trim();
  if (!val) return '';
  if (!EMAIL_REGEX.test(val)) return 'Enter a valid email address (e.g. name@school.edu).';
  return '';
}

export function validatePhoneDigits(raw: string, required = true): string {
  const val = String(raw || '').trim();
  if (!val) return required ? 'Mobile phone number is required.' : '';
  if (/[A-Za-z!@#$%^&*=<>]/.test(val)) return 'Phone number must only contain digits, +, -, spaces, or parentheses.';
  const digits = val.replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 13) return 'Enter a valid 10-digit mobile number.';
  return '';
}

export function validateStudentIdOptional(raw: string, required = false): string {
  const val = String(raw || '').trim();
  if (!val) return required ? 'Student ID is required for this role.' : '';
  if (!STUDENT_ID_REGEX.test(val)) {
    return 'Student ID may only contain letters, numbers, hyphens (-), or underscores (_).';
  }
  return '';
}

export interface RoleFieldPolicy {
  gradeLabel: string;
  gradePlaceholder: string;
  gradeDisabled: boolean;
  gradeFixedValue?: string;
  gradeRequired: boolean;
  gradeHint: string;
  studentIdLabel: string;
  studentIdPlaceholder: string;
  studentIdDisabled: boolean;
  studentIdRequired: boolean;
  studentIdHint: string;
}

export function getRoleFieldPolicy(role: Role): RoleFieldPolicy {
  switch (role) {
    case 'Principal':
      return {
        gradeLabel: 'Department',
        gradePlaceholder: 'Administration',
        gradeDisabled: true,
        gradeFixedValue: 'Administration',
        gradeRequired: false,
        gradeHint: 'Disabled — Principal oversees all classes (1–10).',
        studentIdLabel: 'Linked Student ID',
        studentIdPlaceholder: 'Not applicable',
        studentIdDisabled: true,
        studentIdRequired: false,
        studentIdHint: 'Disabled — only used for Student or Parent accounts.'
      };
    case 'Teacher':
      return {
        gradeLabel: 'Subject / Homeroom',
        gradePlaceholder: 'e.g. Mathematics · Class 9',
        gradeDisabled: false,
        gradeRequired: true,
        gradeHint: 'Specify teaching subject or assigned homeroom class.',
        studentIdLabel: 'Linked Student ID',
        studentIdPlaceholder: 'Not applicable',
        studentIdDisabled: true,
        studentIdRequired: false,
        studentIdHint: 'Disabled — faculty accounts do not link to one student.'
      };
    case 'Accountant':
      return {
        gradeLabel: 'Department',
        gradePlaceholder: 'Accounts & Fees',
        gradeDisabled: true,
        gradeFixedValue: 'Accounts & Fees',
        gradeRequired: false,
        gradeHint: 'Disabled — fixed to Accounts & Fees desk.',
        studentIdLabel: 'Linked Student ID',
        studentIdPlaceholder: 'Not applicable',
        studentIdDisabled: true,
        studentIdRequired: false,
        studentIdHint: 'Disabled — only used for Student or Parent accounts.'
      };
    case 'Staff':
      return {
        gradeLabel: 'Department',
        gradePlaceholder: 'School Office & Library',
        gradeDisabled: true,
        gradeFixedValue: 'School Office & Library',
        gradeRequired: false,
        gradeHint: 'Disabled — fixed to Front Office & Library desk.',
        studentIdLabel: 'Linked Student ID',
        studentIdPlaceholder: 'Not applicable',
        studentIdDisabled: true,
        studentIdRequired: false,
        studentIdHint: 'Disabled — only used for Student or Parent accounts.'
      };
    case 'Parent':
      return {
        gradeLabel: 'Class / Grade',
        gradePlaceholder: 'Inherited from linked child',
        gradeDisabled: true,
        gradeFixedValue: '',
        gradeRequired: false,
        gradeHint: 'Disabled — automatically derived from linked student(s).',
        studentIdLabel: 'Child Student ID',
        studentIdPlaceholder: 'e.g. STU-901',
        studentIdDisabled: false,
        studentIdRequired: true,
        studentIdHint: 'Required — links parent to their child’s marks & fees.'
      };
    case 'Student':
    default:
      return {
        gradeLabel: 'Class (1–10)',
        gradePlaceholder: 'e.g. Class 9',
        gradeDisabled: false,
        gradeRequired: true,
        gradeHint: 'Select or enter the student’s class (Class 1 to Class 10).',
        studentIdLabel: 'Student ID',
        studentIdPlaceholder: 'e.g. STU-901 (optional)',
        studentIdDisabled: false,
        studentIdRequired: false,
        studentIdHint: 'Unique roll/ID key used across marks, attendance, and fees.'
      };
  }
}
