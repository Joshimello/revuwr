export enum Collections {
  Answers = 'answers',
  Applications = 'applications',

  Colleges = 'colleges',
  Events = 'events',
  Files = 'files',
  Notifications = 'notifications',
  Questions = 'questions',

  Reviews = 'reviews',
  Users = 'users'
}

// Alias types for improved usability
export type IsoDateString = string;
export type IsoAutoDateString = string;
export type RecordIdString = string;
export type FileNameString = string;
export type HTMLString = string;

type ExpandType<T> = unknown extends T
  ? T extends unknown
    ? { expand?: unknown }
    : { expand: T }
  : { expand: T };

// System fields
export type BaseSystemFields<T = unknown> = {
  id: RecordIdString;
  collectionId: string;
  collectionName: Collections;
} & ExpandType<T>;

export type AuthSystemFields<T = unknown> = {
  email: string;
  emailVisibility: boolean;
  username: string;
  verified: boolean;
} & BaseSystemFields<T>;

// Record types for each collection

export type AnswersRecord<Tresponse = unknown> = {
  application?: RecordIdString;
  comment?: string;
  created: IsoAutoDateString;
  id: string;
  question?: RecordIdString;
  response?: null | Tresponse;
  status?: string;
  updated: IsoAutoDateString;
  valid?: boolean;
};

export type ApplicationsRecord = {
  adminColor?: string;
  adminNote?: string;
  comment?: string;
  created: IsoAutoDateString;
  event?: RecordIdString;
  id: string;
  responder?: RecordIdString;
  response?: RecordIdString[];
  serial?: number;
  status?: string;
  submissionTime?: IsoDateString;
  updated: IsoAutoDateString;
};

export type CollegesRecord = {
  en?: string;
  id: string;
  zh?: string;
};

export enum EventsStatusOptions {
  'active' = 'active',
  'archived' = 'archived'
}

export enum EventsTargetAudienceOptions {
  'all' = 'all',
  'students' = 'students',
  'teachers' = 'teachers'
}

export enum EventsBeforeStartDateOptions {
  'disallow' = 'disallow',
  'allow' = 'allow'
}

export enum EventsAfterStartDateOptions {
  'disallow' = 'disallow',
  'allow' = 'allow'
}
export type EventsRecord<Tterms = unknown> = {
  afterStartDate?: EventsAfterStartDateOptions;
  approvedCount?: number;
  beforeStartDate?: EventsBeforeStartDateOptions;
  canWithdraw?: boolean;
  created: IsoAutoDateString;
  description?: string;
  endDate?: IsoDateString;
  id: string;
  image?: FileNameString;
  moreInfo?: string;
  name?: string;
  questions?: RecordIdString[];
  reprQuestion?: RecordIdString;
  responseLimit?: number;
  responsePrefix?: string;
  startDate?: IsoDateString;
  status?: EventsStatusOptions;
  targetAudience?: EventsTargetAudienceOptions;
  terms?: null | Tterms;
  updated: IsoAutoDateString;
};

export type FilesRecord = {
  created: IsoAutoDateString;
  file?: FileNameString[];
  id: string;
  updated: IsoAutoDateString;
  user?: RecordIdString;
};

export type NotificationsRecord = {
  application?: RecordIdString;
  created: IsoAutoDateString;
  id: string;
  link?: string;
  message?: string;
  target?: RecordIdString;
  updated: IsoAutoDateString;
};

export type QuestionsRecord<Tconditionanswer = unknown, Toptions = unknown> = {
  conditional?: boolean;
  conditionanswer?: null | Tconditionanswer;
  conditionquestion?: RecordIdString[];
  count?: number;
  created: IsoAutoDateString;
  description?: HTMLString;
  id: string;
  options?: null | Toptions;
  page?: number;
  required?: boolean;
  title?: HTMLString;
  type?: string;
  updated: IsoAutoDateString;
};

export type ReviewsRecord<Treview = unknown> = {
  accessToken?: string;
  applications?: RecordIdString[];
  created: IsoAutoDateString;
  endDate?: IsoDateString;
  id: string;
  questions?: RecordIdString[];
  review?: null | Treview;
  reviewerEmail?: string;
  shareResponder?: boolean;
  status?: string;
  updated: IsoAutoDateString;
};

export enum UsersOccupationOptions {
  'student' = 'student',
  'teacher' = 'teacher'
}

export enum UsersLanguageOptions {
  'en' = 'en',
  'zh' = 'zh'
}
export type UsersRecord = {
  applications?: RecordIdString[];
  avatar?: FileNameString;
  birthday?: IsoDateString;
  country?: string;
  created: IsoAutoDateString;
  department?: string;
  dept?: string;
  disableNotify?: boolean;
  email?: string;
  emailVisibility?: boolean;
  id: string;
  init?: boolean;
  language?: UsersLanguageOptions;
  name?: string;
  nameEn?: string;
  occupation?: UsersOccupationOptions;
  verifiedAffiliation?: 'student' | 'teacher' | null;
  phone?: string;
  updated: IsoAutoDateString;
  username: string;
  verified?: boolean;
  year?: string;
};

// View types used by the Admin and Platform UI
export type AnswersResponse<Tresponse = unknown, Texpand = unknown> = Required<
  AnswersRecord<Tresponse>
> &
  BaseSystemFields<Texpand>;
export type ApplicationsResponse<Texpand = unknown> = Required<ApplicationsRecord> &
  BaseSystemFields<Texpand>;
export type CollegesResponse<Texpand = unknown> = Required<CollegesRecord> &
  BaseSystemFields<Texpand>;
export type EventsResponse<Tterms = unknown, Texpand = unknown> = Required<EventsRecord<Tterms>> &
  BaseSystemFields<Texpand>;
export type FilesResponse<Texpand = unknown> = Required<FilesRecord> & BaseSystemFields<Texpand>;
export type NotificationsResponse<Texpand = unknown> = Required<NotificationsRecord> &
  BaseSystemFields<Texpand>;
export type QuestionsResponse<
  Tconditionanswer = unknown,
  Toptions = unknown,
  Texpand = unknown
> = Required<QuestionsRecord<Tconditionanswer, Toptions>> & BaseSystemFields<Texpand>;
export type ReviewsResponse<Treview = unknown, Texpand = unknown> = Required<
  ReviewsRecord<Treview>
> &
  BaseSystemFields<Texpand>;
export type UsersResponse<Texpand = unknown> = Required<UsersRecord> & AuthSystemFields<Texpand>;
