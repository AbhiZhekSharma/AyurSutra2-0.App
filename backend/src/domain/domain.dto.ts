import { PanchakarmaPhase } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayUnique, IsArray, IsEnum, IsIn, IsInt, IsObject, IsOptional, IsString, IsTimeZone, Length, Matches, Max, MaxLength, Min, ValidateNested,
} from 'class-validator';
import { uuidPattern } from '../request.dto';

function trimText({ value }: { value: unknown }) {
  return typeof value === 'string' ? value.trim() : value;
}

function normalizePatientPhone(input: { value: unknown }) {
  const value = trimText(input);
  return typeof value === 'string' && /^\+[\d ().-]+$/.test(value)
    ? value.replace(/[ ().-]/g, '')
    : value;
}

class DisplayNameDto {
  @Transform(trimText)
  @IsString()
  @Length(1, 100)
  displayName!: string;
}

export class PatientProfileDto extends DisplayNameDto {
  @IsTimeZone()
  timeZone!: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  dateOfBirth!: string;

  @IsOptional()
  @Transform(normalizePatientPhone)
  @Matches(/^\+[1-9]\d{6,14}$/)
  phone?: string | null;
}

export class PatientLanguageDto {
  @IsIn(['en', 'hi'])
  language!: 'en' | 'hi';
}

class EmergencyContactDto {
  @Transform(trimText)
  @IsString()
  @Length(1, 80)
  name!: string;

  @Transform(normalizePatientPhone)
  @Matches(/^\+[1-9]\d{6,14}$/)
  phone!: string;
}

export class EmergencyContactsDto {
  @IsArray()
  @ArrayMaxSize(3)
  @ArrayUnique((contact: EmergencyContactDto) => contact?.phone)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => EmergencyContactDto)
  contacts!: EmergencyContactDto[];
}

export class DoctorProfileDto extends DisplayNameDto {
  @IsOptional()
  @Transform(trimText)
  @IsString()
  @MaxLength(120)
  credentialReference?: string | null;

  @IsArray()
  @ArrayMaxSize(12)
  @ArrayUnique()
  @IsString({ each: true })
  @Length(1, 80, { each: true })
  specializations!: string[];

  @IsArray()
  @ArrayMaxSize(12)
  @ArrayUnique()
  @Matches(/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/, { each: true })
  @MaxLength(35, { each: true })
  languages!: string[];

  @IsOptional()
  @Transform(trimText)
  @IsString()
  @MaxLength(1500)
  bio?: string | null;

  @IsInt()
  @Min(15)
  @Max(240)
  consultationMinutes!: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1_000_000_000)
  consultationFeeMinor?: number | null;

  @IsOptional()
  @Matches(/^[A-Z]{3}$/)
  consultationFeeCurrency?: string | null;
}

export class CatalogNameDto {
  @Transform(trimText)
  @IsString()
  @Length(1, 100)
  name!: string;
}

export class ClinicDto extends CatalogNameDto {
  @IsTimeZone()
  timeZone!: string;
}

export class TherapyTypeDto extends CatalogNameDto {
  @IsEnum(PanchakarmaPhase)
  phase!: PanchakarmaPhase;

  @IsInt()
  @Min(1)
  @Max(720)
  durationMinutes!: number;
}

export class ClinicAffiliationDto {
  @IsOptional()
  @Matches(uuidPattern)
  clinicId?: string | null;
}
