import { Module } from '@nestjs/common';
import { SMS_PROVIDERS, type SmsProvider } from './sms-provider.interface';

@Module({
  providers: [
    {
      provide: SMS_PROVIDERS,
      useValue: [] as SmsProvider[],
    },
  ],
  exports: [SMS_PROVIDERS],
})
export class ProvidersModule {}
