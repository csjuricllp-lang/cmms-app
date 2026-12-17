import {
  IsString,
  IsNotEmpty,
  IsUrl,
  IsBoolean,
  IsOptional,
  Matches,
} from 'class-validator';

export class ConfigureSsoDto {
  @IsString()
  @IsNotEmpty()
  provider: string;

  @IsBoolean()
  isEnabled: boolean;

  @IsString()
  @IsNotEmpty()
  @IsUrl()
  entryPoint: string;

  @IsString()
  @IsNotEmpty()
  @IsUrl()
  issuer: string;

  @IsString()
  @IsNotEmpty()
  @Matches(/-----BEGIN CERTIFICATE-----/, {
    message: 'Must be a valid x509 certificate string',
  })
  cert: string;

  @IsOptional()
  attributeMapping?: any;
}
