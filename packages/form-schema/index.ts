export { evaluateBudgetFormula } from './budget-formula';

export type MemberType = 'student' | 'teacher';

export type MemberFieldType =
  'text' | 'email' | 'phone' | 'college' | 'department' | 'country' | 'select' | 'boolean';

export interface MemberFieldChoice {
  id: string;
  label: string;
}

export interface MemberFieldDefinition {
  id: string;
  type: MemberFieldType;
  label?: string;
  required: boolean;
  /** Missing means visible, so forms saved before this flag existed keep every column. */
  enabled?: boolean;
  builtIn: boolean;
  choices?: MemberFieldChoice[];
}

export interface MemberQuestionOptionsV2 {
  schemaVersion: 2;
  memberType: MemberType;
  isControlCount: boolean;
  minCount: number;
  maxCount: number;
  fields: MemberFieldDefinition[];
}

export type MemberAnswerRowV2 = Record<string, string | boolean>;
export type MemberAnswerV2 = MemberAnswerRowV2[];

export interface MemberValidationError {
  code: string;
  message: string;
  fieldId?: string;
  rowIndex?: number;
}

export interface MemberValidationResult {
  valid: boolean;
  error?: MemberValidationError;
}

const studentYearChoices: MemberFieldChoice[] = [
  { id: 'undergrad-1', label: '大一' },
  { id: 'undergrad-2', label: '大二' },
  { id: 'undergrad-3', label: '大三' },
  { id: 'undergrad-4', label: '大四' },
  { id: 'undergrad-5-plus', label: '大五以上' },
  { id: 'masters-1', label: '碩一' },
  { id: 'masters-2', label: '碩二' },
  { id: 'masters-3-plus', label: '碩三以上' },
  { id: 'doctoral', label: '博士班' }
];

const teacherTitleChoices: MemberFieldChoice[] = [
  { id: 'full-time', label: '專任' },
  { id: 'contract', label: '約聘' },
  { id: 'part-time', label: '兼任' },
  { id: 'other', label: '其他' }
];

const builtIn = (
  id: string,
  type: MemberFieldType,
  choices?: MemberFieldChoice[]
): MemberFieldDefinition => ({
  id,
  type,
  required: true,
  enabled: true,
  builtIn: true,
  ...(choices ? { choices: structuredClone(choices) } : {})
});

export function isMemberFieldVisible(field: MemberFieldDefinition): boolean {
  return field.enabled !== false;
}

export function getVisibleMemberFields(options: MemberQuestionOptionsV2): MemberFieldDefinition[] {
  return options.fields.filter(isMemberFieldVisible);
}

export function createMemberPreset(memberType: MemberType): MemberQuestionOptionsV2 {
  const common = [
    builtIn('name', 'text'),
    builtIn('identifier', 'text'),
    builtIn('email', 'email')
  ];
  const fields =
    memberType === 'student'
      ? [
          ...common,
          builtIn('phone', 'phone'),
          builtIn('college', 'college'),
          builtIn('year', 'select', studentYearChoices),
          builtIn('country', 'country')
        ]
      : [
          ...common,
          builtIn('college', 'college'),
          builtIn('department', 'department'),
          builtIn('title', 'select', teacherTitleChoices)
        ];

  return {
    schemaVersion: 2,
    memberType,
    isControlCount: false,
    minCount: 0,
    maxCount: 0,
    fields
  };
}

export function isMemberOptionsV2(value: unknown): value is MemberQuestionOptionsV2 {
  if (!isRecord(value) || value.schemaVersion !== 2) return false;
  if (value.memberType !== 'student' && value.memberType !== 'teacher') return false;
  return (
    typeof value.isControlCount === 'boolean' &&
    typeof value.minCount === 'number' &&
    typeof value.maxCount === 'number' &&
    Array.isArray(value.fields) &&
    value.fields.every(isMemberFieldDefinition)
  );
}

function isMemberFieldDefinition(value: unknown): value is MemberFieldDefinition {
  if (!isRecord(value)) return false;
  const fieldTypes: MemberFieldType[] = [
    'text',
    'email',
    'phone',
    'college',
    'department',
    'country',
    'select',
    'boolean'
  ];
  return (
    typeof value.id === 'string' &&
    fieldTypes.includes(value.type as MemberFieldType) &&
    typeof value.required === 'boolean' &&
    (value.enabled === undefined || typeof value.enabled === 'boolean') &&
    typeof value.builtIn === 'boolean' &&
    (value.choices === undefined ||
      (Array.isArray(value.choices) &&
        value.choices.every(
          (choice) =>
            isRecord(choice) && typeof choice.id === 'string' && typeof choice.label === 'string'
        )))
  );
}

export function validateMemberSchema(options: MemberQuestionOptionsV2): string | null {
  if (options.fields.length === 0) return 'Add at least one member column.';
  if (getVisibleMemberFields(options).length === 0) return 'Show at least one member column.';
  if (
    options.isControlCount &&
    (!Number.isInteger(options.minCount) ||
      !Number.isInteger(options.maxCount) ||
      options.minCount < 0 ||
      options.maxCount < options.minCount)
  ) {
    return 'Member count must use non-negative whole numbers with maximum at least minimum.';
  }
  const fieldIds = new Set<string>();
  for (const field of options.fields) {
    if (!field.id || fieldIds.has(field.id)) return 'Member column IDs must be unique.';
    fieldIds.add(field.id);
    if (!field.builtIn && !field.label?.trim()) return 'Custom member columns need a label.';
    if (field.type === 'select') {
      if (!field.choices?.length) return 'Dropdown member columns need at least one choice.';
      const choiceIds = new Set<string>();
      for (const choice of field.choices) {
        if (!choice.id || choiceIds.has(choice.id) || !choice.label.trim()) {
          return 'Dropdown choices need unique IDs and non-empty labels.';
        }
        choiceIds.add(choice.id);
      }
    }
  }
  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const defaultLabels: Record<MemberType, Record<string, { en: string; zh: string }>> = {
  student: {
    name: { en: 'Name', zh: '姓名' },
    identifier: { en: 'Student ID', zh: '學號' },
    email: { en: 'Email', zh: '電子郵件' },
    phone: { en: 'Phone', zh: '電話' },
    college: { en: 'College', zh: '學院' },
    year: { en: 'Year', zh: '年級' },
    country: { en: 'Country', zh: '國籍' }
  },
  teacher: {
    name: { en: 'Name', zh: '姓名' },
    identifier: { en: 'ID', zh: '編號' },
    email: { en: 'Email', zh: '電子郵件' },
    college: { en: 'College', zh: '學院' },
    department: { en: 'Department / Institute', zh: '系所' },
    title: { en: 'Title', zh: '職稱' }
  }
};

export type FormLocale = 'en' | 'zh' | 'zh-tw';

export function getMemberFieldLabel(
  field: MemberFieldDefinition,
  memberType: MemberType,
  locale: FormLocale = 'en'
): string {
  if (field.label?.trim()) return field.label.trim();
  const label = defaultLabels[memberType][field.id];
  if (!label) return humanize(field.id);
  return locale === 'en' ? label.en : label.zh;
}

export function getMemberChoiceLabel(field: MemberFieldDefinition, value: unknown): string {
  if (typeof value !== 'string') return '';
  return field.choices?.find((choice) => choice.id === value)?.label ?? value;
}

export function getMemberDisplayValue(
  field: MemberFieldDefinition,
  value: unknown,
  locale: FormLocale = 'en'
): string {
  if (field.type === 'boolean') {
    if (value === true) return locale === 'en' ? 'Yes' : '是';
    if (value === false) return locale === 'en' ? 'No' : '否';
    return '';
  }
  if (field.type === 'select') return getMemberChoiceLabel(field, value);
  return value === null || value === undefined ? '' : String(value);
}

function humanize(value: string): string {
  return value
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replaceAll('_', ' ')
    .replace(/^./, (character) => character.toUpperCase());
}

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const phoneRegex = /^(?:\+8869\d{8}|09\d{8})$/;

export function validateMemberAnswer(
  options: MemberQuestionOptionsV2,
  response: unknown,
  questionRequired: boolean,
  locale: FormLocale = 'en'
): MemberValidationResult {
  const text = (en: string, zh: string) => (locale === 'en' ? en : zh);
  if (response == null) {
    return questionRequired || (options.isControlCount && options.minCount > 0)
      ? invalid('required', text('Please add at least one member', '請至少新增一位成員'))
      : { valid: true };
  }
  if (!Array.isArray(response))
    return invalid('invalid_type', text('This response has an invalid format', '此回答的格式無效'));
  if (questionRequired && response.length === 0) {
    return invalid('required', text('Please add at least one member', '請至少新增一位成員'));
  }
  if (
    options.isControlCount &&
    (response.length < options.minCount || response.length > options.maxCount)
  ) {
    return invalid(
      'count_range',
      text(
        `Please provide between ${options.minCount} and ${options.maxCount} members`,
        `請填寫 ${options.minCount} 至 ${options.maxCount} 位成員`
      )
    );
  }

  const visibleFields = getVisibleMemberFields(options);
  const checksIdentifier = visibleFields.some((field) => field.id === 'identifier');
  const identifiers = new Set<string>();
  for (let rowIndex = 0; rowIndex < response.length; rowIndex += 1) {
    const row = response[rowIndex];
    if (!isRecord(row))
      return invalid(
        'invalid_type',
        text('This response has an invalid format', '此回答的格式無效')
      );
    const identifier = row.identifier;
    if (checksIdentifier && typeof identifier === 'string' && identifier.trim()) {
      if (identifiers.has(identifier.trim())) {
        return invalid(
          'duplicate_identifier',
          text('A member with this ID already exists', '已有相同學號／員工編號的成員'),
          {
            fieldId: 'identifier',
            rowIndex
          }
        );
      }
      identifiers.add(identifier.trim());
    }

    for (const field of visibleFields) {
      const value = row[field.id];
      if (field.required && isEmpty(value)) {
        const label = getMemberFieldLabel(field, options.memberType, locale);
        return invalid('field_required', text(`${label} is required`, `請填寫「${label}」`), {
          fieldId: field.id,
          rowIndex
        });
      }
      if (isEmpty(value)) continue;
      if (field.type === 'boolean' && typeof value !== 'boolean') {
        return invalid('invalid_boolean', text('Please select Yes or No', '請選擇是或否'), {
          fieldId: field.id,
          rowIndex
        });
      }
      if (field.type !== 'boolean' && typeof value !== 'string') {
        return invalid(
          'invalid_type',
          text('This field has an invalid format', '此欄位的格式無效'),
          {
            fieldId: field.id,
            rowIndex
          }
        );
      }
      if (field.type === 'email' && typeof value === 'string' && !emailRegex.test(value)) {
        return invalid('invalid_email', text('Invalid email format', '電子郵件格式無效'), {
          fieldId: field.id,
          rowIndex
        });
      }
      if (field.type === 'phone' && typeof value === 'string' && !phoneRegex.test(value)) {
        return invalid('invalid_phone', text('Invalid phone number', '電話號碼無效'), {
          fieldId: field.id,
          rowIndex
        });
      }
      if (
        field.type === 'select' &&
        typeof value === 'string' &&
        !field.choices?.some((choice) => choice.id === value)
      ) {
        return invalid('invalid_choice', text('Please select a valid option', '請選擇有效的選項'), {
          fieldId: field.id,
          rowIndex
        });
      }
    }
  }

  return { valid: true };
}

function invalid(
  code: string,
  message: string,
  detail: Pick<MemberValidationError, 'fieldId' | 'rowIndex'> = {}
): MemberValidationResult {
  return { valid: false, error: { code, message, ...detail } };
}

function isEmpty(value: unknown): boolean {
  return (
    value === null || value === undefined || (typeof value === 'string' && value.trim() === '')
  );
}

export function normalizeMemberAnswer(
  options: MemberQuestionOptionsV2,
  response: unknown
): MemberAnswerV2 {
  if (!Array.isArray(response)) return [];
  const visibleFields = getVisibleMemberFields(options);
  return response.filter(isRecord).map((row) => {
    const normalized: MemberAnswerRowV2 = {};
    for (const field of visibleFields) {
      const value = row[field.id];
      if (field.type === 'boolean') {
        if (typeof value === 'boolean') normalized[field.id] = value;
      } else if (typeof value === 'string') {
        normalized[field.id] = value.trim();
      }
    }
    return normalized;
  });
}

export function memberTypeMatchesOccupation(memberType: MemberType, occupation: unknown): boolean {
  return memberType === 'student' ? occupation === 'student' : occupation === 'teacher';
}

export function memberRowFromProfile(
  options: MemberQuestionOptionsV2,
  user: Record<string, unknown>
): MemberAnswerRowV2 {
  const source: Record<string, unknown> = {
    name: user.name,
    // A guest's username is only a placeholder, not a staff ID.
    identifier: user.guestEvent ? '' : user.username,
    email: user.email,
    phone: user.phone,
    college: user.department,
    department: user.dept,
    year: user.year,
    country: user.country
  };
  return Object.fromEntries(
    getVisibleMemberFields(options).flatMap((field) => {
      const value = source[field.id];
      return typeof value === 'string' && value ? [[field.id, value]] : [];
    })
  );
}

export function memberStructureFingerprint(options: MemberQuestionOptionsV2): string {
  return JSON.stringify({
    memberType: options.memberType,
    isControlCount: options.isControlCount,
    minCount: options.minCount,
    maxCount: options.maxCount,
    fields: options.fields.map((field) => ({
      id: field.id,
      type: field.type,
      required: field.required,
      enabled: isMemberFieldVisible(field),
      builtIn: field.builtIn,
      choiceIds: field.choices?.map((choice) => choice.id) ?? []
    }))
  });
}

export type ActivityPreset = 'scheduled-session' | 'staff-plan';

export type ActivityFieldType = 'text' | 'longText' | 'date' | 'time' | 'select' | 'boolean';

export interface ActivityFieldChoice {
  id: string;
  label?: string;
}

export interface ActivityFieldDefinition {
  id: string;
  type: ActivityFieldType;
  label?: string;
  required: boolean;
  enabled: boolean;
  builtIn: boolean;
  choices?: ActivityFieldChoice[];
}

export interface ActivityDateLimits {
  minDate?: string;
  maxDate?: string;
}

export interface ActivityQuestionOptionsV2 extends ActivityDateLimits {
  schemaVersion: 2;
  preset: ActivityPreset;
  showRowNumber: boolean;
  rowNumberLabel?: string;
  isControlCount: boolean;
  minCount: number;
  maxCount: number;
  fields: ActivityFieldDefinition[];
}

export type ActivityAnswerRowV2 = Record<string, string | boolean>;
export type ActivityAnswerV2 = ActivityAnswerRowV2[];

export interface ActivityValidationError {
  code: string;
  message: string;
  fieldId?: string;
  rowIndex?: number;
}

export interface ActivityValidationResult {
  valid: boolean;
  error?: ActivityValidationError;
}

const activityBuiltIn = (
  id: string,
  type: ActivityFieldType,
  required: boolean,
  choices?: ActivityFieldChoice[]
): ActivityFieldDefinition => ({
  id,
  type,
  required,
  enabled: true,
  builtIn: true,
  ...(choices ? { choices: structuredClone(choices) } : {})
});

export function createActivityPreset(preset: ActivityPreset): ActivityQuestionOptionsV2 {
  const fields =
    preset === 'scheduled-session'
      ? [
          activityBuiltIn('date', 'date', true),
          activityBuiltIn('startTime', 'time', true),
          activityBuiltIn('endTime', 'time', true),
          activityBuiltIn('topic', 'text', true),
          activityBuiltIn('form', 'select', true, [{ id: 'physical' }, { id: 'online' }]),
          activityBuiltIn('location', 'text', true),
          activityBuiltIn('note', 'longText', false)
        ]
      : [
          activityBuiltIn('date', 'date', true),
          activityBuiltIn('method', 'longText', true),
          activityBuiltIn('content', 'longText', true),
          activityBuiltIn('speaker', 'longText', false),
          activityBuiltIn('note', 'longText', false)
        ];

  return {
    schemaVersion: 2,
    preset,
    showRowNumber: preset === 'staff-plan',
    isControlCount: false,
    minCount: 0,
    maxCount: 0,
    fields
  };
}

const activityFieldTypes: ActivityFieldType[] = [
  'text',
  'longText',
  'date',
  'time',
  'select',
  'boolean'
];

function isActivityFieldDefinition(value: unknown): value is ActivityFieldDefinition {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    activityFieldTypes.includes(value.type as ActivityFieldType) &&
    typeof value.required === 'boolean' &&
    typeof value.enabled === 'boolean' &&
    typeof value.builtIn === 'boolean' &&
    (value.label === undefined || typeof value.label === 'string') &&
    (value.choices === undefined ||
      (Array.isArray(value.choices) &&
        value.choices.every(
          (choice) =>
            isRecord(choice) &&
            typeof choice.id === 'string' &&
            (choice.label === undefined || typeof choice.label === 'string')
        )))
  );
}

export function isActivityOptionsV2(value: unknown): value is ActivityQuestionOptionsV2 {
  if (!isRecord(value) || value.schemaVersion !== 2) return false;
  if (value.preset !== 'scheduled-session' && value.preset !== 'staff-plan') return false;
  return (
    typeof value.showRowNumber === 'boolean' &&
    (value.rowNumberLabel === undefined || typeof value.rowNumberLabel === 'string') &&
    typeof value.isControlCount === 'boolean' &&
    typeof value.minCount === 'number' &&
    typeof value.maxCount === 'number' &&
    Array.isArray(value.fields) &&
    value.fields.every(isActivityFieldDefinition)
  );
}

const activityDefaultLabels: Record<string, { en: string; zh: string }> = {
  rowNumber: { en: 'Session', zh: '場次' },
  date: { en: 'Date', zh: '日期' },
  startTime: { en: 'Start time', zh: '開始時間' },
  endTime: { en: 'End time', zh: '結束時間' },
  topic: { en: 'Topic', zh: '主題' },
  form: { en: 'Format', zh: '形式' },
  location: { en: 'Location', zh: '地點' },
  method: { en: 'Implementation method', zh: '實施方式' },
  content: { en: 'Content', zh: '內容' },
  speaker: { en: 'Invited speaker', zh: '邀請講者' },
  note: { en: 'Notes', zh: '備註' }
};

const activityDefaultChoiceLabels: Record<string, { en: string; zh: string }> = {
  physical: { en: 'Physical', zh: '實體' },
  online: { en: 'Online', zh: '線上' }
};

export function getActivityFieldLabel(
  field: ActivityFieldDefinition,
  locale: FormLocale = 'en'
): string {
  if (field.label?.trim()) return field.label.trim();
  const label = activityDefaultLabels[field.id];
  if (!label) return humanize(field.id);
  return locale === 'en' ? label.en : label.zh;
}

export function getActivityRowNumberLabel(
  options: ActivityQuestionOptionsV2,
  locale: FormLocale = 'en'
): string {
  if (options.rowNumberLabel?.trim()) return options.rowNumberLabel.trim();
  return locale === 'en' ? activityDefaultLabels.rowNumber.en : activityDefaultLabels.rowNumber.zh;
}

export function getActivityChoiceLabel(
  field: ActivityFieldDefinition,
  value: unknown,
  locale: FormLocale = 'en'
): string {
  if (typeof value !== 'string') return '';
  const choice = field.choices?.find((item) => item.id === value);
  if (choice?.label?.trim()) return choice.label.trim();
  const label = activityDefaultChoiceLabels[value];
  if (!label) return value;
  return locale === 'en' ? label.en : label.zh;
}

export function getActivityDisplayValue(
  field: ActivityFieldDefinition,
  value: unknown,
  locale: FormLocale = 'en'
): string {
  if (field.type === 'boolean') {
    if (value === true) return locale === 'en' ? 'Yes' : '是';
    if (value === false) return locale === 'en' ? 'No' : '否';
    return '';
  }
  if (field.type === 'select') return getActivityChoiceLabel(field, value, locale);
  return value === null || value === undefined ? '' : String(value);
}

function hasDefaultActivityChoiceLabel(choiceId: string): boolean {
  return Object.hasOwn(activityDefaultChoiceLabels, choiceId);
}

export function validateActivitySchema(options: ActivityQuestionOptionsV2): string | null {
  const enabledFields = options.fields.filter((field) => field.enabled);
  if (enabledFields.length === 0) return 'Enable at least one activity column.';
  if (
    options.isControlCount &&
    (!Number.isInteger(options.minCount) ||
      !Number.isInteger(options.maxCount) ||
      options.minCount < 0 ||
      options.maxCount < options.minCount)
  ) {
    return 'Activity count must use non-negative whole numbers with maximum at least minimum.';
  }

  const fieldIds = new Set<string>();
  for (const field of options.fields) {
    if (!field.id || fieldIds.has(field.id)) return 'Activity column IDs must be unique.';
    if (field.id === '__sequence')
      return 'Activity column IDs cannot use the reserved session key.';
    fieldIds.add(field.id);
    if (!field.builtIn && !field.label?.trim()) return 'Custom activity columns need a label.';
    if (field.type === 'select') {
      if (!field.choices?.length) return 'Dropdown activity columns need at least one choice.';
      const choiceIds = new Set<string>();
      for (const choice of field.choices) {
        if (
          !choice.id ||
          choiceIds.has(choice.id) ||
          (!choice.label?.trim() && !hasDefaultActivityChoiceLabel(choice.id))
        ) {
          return 'Dropdown choices need unique IDs and non-empty labels.';
        }
        choiceIds.add(choice.id);
      }
    }
  }
  return validateActivityDateLimits(options);
}

function isValidIsoDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

export function getActivityDateLimits(options: unknown): ActivityDateLimits {
  if (!isRecord(options)) return {};
  return {
    minDate:
      typeof options.minDate === 'string' && isValidIsoDate(options.minDate)
        ? options.minDate
        : undefined,
    maxDate:
      typeof options.maxDate === 'string' && isValidIsoDate(options.maxDate)
        ? options.maxDate
        : undefined
  };
}

export function validateActivityDateLimits(options: unknown): string | null {
  if (!isRecord(options)) return null;
  if (
    [options.minDate, options.maxDate].some(
      (date) => date != null && date !== '' && (typeof date !== 'string' || !isValidIsoDate(date))
    )
  ) {
    return 'Enter valid activity dates.';
  }
  const { minDate, maxDate } = getActivityDateLimits(options);
  if (minDate && maxDate && minDate > maxDate) {
    return 'The earliest activity date must be on or before the latest activity date.';
  }
  return null;
}

const activityTimeRegex = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

function activityInvalid(
  code: string,
  message: string,
  detail: Pick<ActivityValidationError, 'fieldId' | 'rowIndex'> = {}
): ActivityValidationResult {
  return { valid: false, error: { code, message, ...detail } };
}

export function validateActivityDate(
  date: unknown,
  { minDate, maxDate }: ActivityDateLimits,
  locale: FormLocale = 'en'
): ActivityValidationResult {
  const text = (en: string, zh: string) => (locale === 'en' ? en : zh);
  if (typeof date !== 'string' || !isValidIsoDate(date)) {
    return activityInvalid('invalid_date', text('Please enter a valid date', '請輸入有效的日期'));
  }
  if (minDate && date < minDate) {
    return activityInvalid(
      'date_before_minimum',
      text(`Activity date must be on or after ${minDate}`, `活動日期須為 ${minDate} 當日或之後`)
    );
  }
  if (maxDate && date > maxDate) {
    return activityInvalid(
      'date_after_maximum',
      text(`Activity date must be on or before ${maxDate}`, `活動日期須為 ${maxDate} 當日或之前`)
    );
  }
  return { valid: true };
}

export function validateActivityAnswer(
  options: ActivityQuestionOptionsV2,
  response: unknown,
  questionRequired: boolean,
  locale: FormLocale = 'en'
): ActivityValidationResult {
  const text = (en: string, zh: string) => (locale === 'en' ? en : zh);
  if (response == null) {
    return questionRequired || (options.isControlCount && options.minCount > 0)
      ? activityInvalid('required', text('Please add at least one activity', '請至少新增一項活動'))
      : { valid: true };
  }
  if (!Array.isArray(response)) {
    return activityInvalid(
      'invalid_type',
      text('This response has an invalid format', '此回答的格式無效')
    );
  }
  if (questionRequired && response.length === 0) {
    return activityInvalid(
      'required',
      text('Please add at least one activity', '請至少新增一項活動')
    );
  }
  if (
    options.isControlCount &&
    (response.length < options.minCount || response.length > options.maxCount)
  ) {
    return activityInvalid(
      'count_range',
      text(
        `Please provide between ${options.minCount} and ${options.maxCount} activities`,
        `請填寫 ${options.minCount} 至 ${options.maxCount} 項活動`
      )
    );
  }

  const enabledFields = options.fields.filter((field) => field.enabled);
  const dateLimits = getActivityDateLimits(options);
  for (let rowIndex = 0; rowIndex < response.length; rowIndex += 1) {
    const row = response[rowIndex];
    if (!isRecord(row)) {
      return activityInvalid(
        'invalid_type',
        text('This response has an invalid format', '此回答的格式無效'),
        { rowIndex }
      );
    }
    for (const field of enabledFields) {
      const value = row[field.id];
      if (field.required && isEmpty(value)) {
        const label = getActivityFieldLabel(field, locale);
        return activityInvalid(
          'field_required',
          text(`${label} is required`, `請填寫「${label}」`),
          {
            fieldId: field.id,
            rowIndex
          }
        );
      }
      if (isEmpty(value)) continue;
      if (field.type === 'boolean' && typeof value !== 'boolean') {
        return activityInvalid('invalid_boolean', text('Please select Yes or No', '請選擇是或否'), {
          fieldId: field.id,
          rowIndex
        });
      }
      if (field.type !== 'boolean' && typeof value !== 'string') {
        return activityInvalid(
          'invalid_type',
          text('This field has an invalid format', '此欄位的格式無效'),
          {
            fieldId: field.id,
            rowIndex
          }
        );
      }
      if (field.type === 'date') {
        const date = validateActivityDate(value, dateLimits, locale);
        if (date.error) {
          return activityInvalid(date.error.code, date.error.message, {
            fieldId: field.id,
            rowIndex
          });
        }
      }
      if (field.type === 'time' && typeof value === 'string' && !activityTimeRegex.test(value)) {
        return activityInvalid(
          'invalid_time',
          text('Please enter a valid time', '請輸入有效的時間'),
          {
            fieldId: field.id,
            rowIndex
          }
        );
      }
      if (
        field.type === 'select' &&
        typeof value === 'string' &&
        !field.choices?.some((choice) => choice.id === value)
      ) {
        return activityInvalid(
          'invalid_choice',
          text('Please select a valid option', '請選擇有效的選項'),
          {
            fieldId: field.id,
            rowIndex
          }
        );
      }
    }

    if (options.preset === 'scheduled-session') {
      const start = row.startTime;
      const end = row.endTime;
      const startEnabled = enabledFields.some((field) => field.id === 'startTime');
      const endEnabled = enabledFields.some((field) => field.id === 'endTime');
      if (
        startEnabled &&
        endEnabled &&
        typeof start === 'string' &&
        typeof end === 'string' &&
        activityTimeRegex.test(start) &&
        activityTimeRegex.test(end) &&
        start >= end
      ) {
        return activityInvalid(
          'invalid_time_range',
          text('End time must be after start time', '結束時間必須晚於開始時間'),
          {
            fieldId: 'endTime',
            rowIndex
          }
        );
      }
    }
  }

  return { valid: true };
}

export function normalizeActivityAnswer(
  options: ActivityQuestionOptionsV2,
  response: unknown
): ActivityAnswerV2 {
  if (!Array.isArray(response)) return [];
  const enabledFields = options.fields.filter((field) => field.enabled);
  return response.filter(isRecord).map((row) => {
    const normalized: ActivityAnswerRowV2 = {};
    for (const field of enabledFields) {
      const value = row[field.id];
      if (field.type === 'boolean') {
        if (typeof value === 'boolean') normalized[field.id] = value;
      } else if (typeof value === 'string') {
        normalized[field.id] = value.trim();
      }
    }
    return normalized;
  });
}

export function activityStructureFingerprint(options: ActivityQuestionOptionsV2): string {
  return JSON.stringify({
    preset: options.preset,
    showRowNumber: options.showRowNumber,
    isControlCount: options.isControlCount,
    minCount: options.minCount,
    maxCount: options.maxCount,
    fields: options.fields.map((field) => ({
      id: field.id,
      type: field.type,
      required: field.required,
      enabled: field.enabled,
      builtIn: field.builtIn,
      choiceIds: field.choices?.map((choice) => choice.id) ?? []
    }))
  });
}
