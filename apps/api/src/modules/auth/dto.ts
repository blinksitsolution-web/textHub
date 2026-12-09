import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

function emptyToUndefined(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed.length ? trimmed : undefined;
}

function lowerEmail(value: unknown): unknown {
  return typeof value === 'string' ? value.trim().toLowerCase() : value;
}

const passwordRules = {
  message: 'Password must include an uppercase letter, a lowercase letter, and a number',
};

export class RegisterDto {
  @ApiProperty({ enum: ['direct', 'reseller'] })
  @IsIn(['direct', 'reseller'])
  accountType!: 'direct' | 'reseller';

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  organisationName!: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  fullName!: string;

  @ApiProperty()
  @Transform(({ value }) => lowerEmail(value))
  @IsEmail()
  email!: string;

  @ApiProperty()
  @IsString()
  @MinLength(10)
  @MaxLength(128)
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/, passwordRules)
  password!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => emptyToUndefined(value))
  @IsString()
  @MaxLength(20)
  phone?: string;
}

export class LoginDto {
  @ApiProperty()
  @Transform(({ value }) => lowerEmail(value))
  @IsEmail()
  email!: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(12)
  totp?: string;

  @ApiProperty({ enum: ['platform', 'customer', 'reseller'] })
  @IsIn(['platform', 'customer', 'reseller'])
  portal!: 'platform' | 'customer' | 'reseller';
}

export class RefreshDto {
  @ApiProperty()
  @IsString()
  @MinLength(20)
  refreshToken!: string;
}

export class LogoutDto {
  @ApiProperty()
  @IsString()
  @MinLength(20)
  refreshToken!: string;
}
