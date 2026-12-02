import { Global, Module } from '@nestjs/common';
import { AppConfig } from '../config/app-config.js';
import { MAIL_TRANSPORT } from './mail.types.js';
import { MailService } from './mail.service.js';
import { createSmtpTransport } from './smtp.transport.js';

@Global()
@Module({
  providers: [
    {
      provide: MAIL_TRANSPORT,
      inject: [AppConfig],
      useFactory: (config: AppConfig) =>
        createSmtpTransport({
          MAIL_HOST: config.get('MAIL_HOST'),
          MAIL_PORT: config.get('MAIL_PORT'),
          MAIL_USERNAME: config.get('MAIL_USERNAME'),
          MAIL_PASSWORD: config.get('MAIL_PASSWORD'),
        }),
    },
    MailService,
  ],
  exports: [MailService],
})
export class MailModule {}
