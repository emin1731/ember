import 'reflect-metadata';
import { createApp } from './app.factory.js';
import { AppConfig } from './config/app-config.js';

const app = await createApp();
app.enableShutdownHooks();
await app.listen(app.get(AppConfig).get('PORT'), '0.0.0.0');
