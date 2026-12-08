import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

export class ListTenantsQuery {
  @ApiPropertyOptional({ enum: ['pending', 'active', 'suspended', 'rejected'] })
  @IsOptional()
  @IsIn(['pending', 'active', 'suspended', 'rejected'])
  status?: 'pending' | 'active' | 'suspended' | 'rejected';

  @ApiPropertyOptional({ enum: ['platform', 'direct', 'reseller', 'child'] })
  @IsOptional()
  @IsIn(['platform', 'direct', 'reseller', 'child'])
  type?: 'platform' | 'direct' | 'reseller' | 'child';

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  take?: number;
}

export class SuspendTenantDto {
  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason!: string;
}
