import { Transform } from 'class-transformer';
import { Equals, IsBoolean, IsIn, IsISO8601, IsOptional, IsString, IsTimeZone, Length, Matches, MaxLength } from 'class-validator';

export const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const manageableStatuses = ['CONFIRMED', 'CANCELLED', 'COMPLETED', 'REJECTED'] as const;

export class EmailDto {
  @Matches(emailPattern)
  @MaxLength(254)
  email!: string;
}

export class CredentialsDto extends EmailDto {
  @IsString()
  @Length(12, 128)
  password!: string;
}

export class RoleSignInDto extends CredentialsDto {
  @IsOptional()
  @IsIn(['PATIENT', 'DOCTOR', 'ADMIN'])
  expectedRole?: 'PATIENT' | 'DOCTOR' | 'ADMIN';
}

export class PatientRegistrationDto extends CredentialsDto {
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @Length(1, 100)
  displayName!: string;

  @Equals(true)
  privacyAcknowledged!: true;

  @IsOptional()
  @IsTimeZone()
  timeZone?: string;

  @IsOptional()
  @IsIn(['en', 'hi'])
  uiLanguage?: 'en' | 'hi';
}

export class IssueInvitationDto extends EmailDto {
  @IsIn(['DOCTOR', 'ADMIN'])
  role!: 'DOCTOR' | 'ADMIN';

  @IsOptional()
  @IsBoolean()
  sendEmail?: boolean;
}

export class LinkTokenDto {
  @Matches(/^[a-f0-9]{64}$/)
  token!: string;
}

export class VerificationCodeDto {
  @Matches(/^\d{8}$/)
  code!: string;
}

export class PasswordLinkDto extends LinkTokenDto {
  @IsString()
  @Length(12, 128)
  password!: string;
}

export class AcceptInvitationDto extends PasswordLinkDto {
  @IsOptional()
  @IsIn(['DOCTOR', 'ADMIN'])
  expectedRole?: 'DOCTOR' | 'ADMIN';
}

export class TimeIntervalDto {
  @IsISO8601({ strict: true, strictSeparator: true })
  @Matches(/Z$/)
  startsAt!: string;

  @IsISO8601({ strict: true, strictSeparator: true })
  @Matches(/Z$/)
  endsAt!: string;
}

export class BookingDto extends TimeIntervalDto {
  @Matches(uuidPattern)
  doctorId!: string;
}

export class AppointmentStatusDto {
  @IsIn(manageableStatuses)
  status!: (typeof manageableStatuses)[number];

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class AvailabilityDto extends TimeIntervalDto {
  @IsOptional()
  @IsTimeZone()
  timeZone?: string;

  @IsOptional()
  @Matches(uuidPattern)
  roomId?: string | null;

  @IsOptional()
  @Matches(uuidPattern)
  resourceId?: string | null;
}

export class SlotQueryDto {
  @IsOptional()
  @IsISO8601({ strict: true, strictSeparator: true })
  @Matches(/Z$/)
  from?: string;

  @IsOptional()
  @IsISO8601({ strict: true, strictSeparator: true })
  @Matches(/Z$/)
  until?: string;

  @IsOptional()
  @Matches(uuidPattern)
  appointmentId?: string;
}
