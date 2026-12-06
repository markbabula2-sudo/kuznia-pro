import 'dotenv/config'
import { ValidationPipe } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { NestExpressApplication } from '@nestjs/platform-express'
import cookieParser from 'cookie-parser'
import helmet from 'helmet'
import { AppModule } from './app.module'

async function bootstrap() {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET має бути заданий і містити мінімум 32 символи')
  }
  const app = await NestFactory.create<NestExpressApplication>(AppModule)
  app.enableShutdownHooks()
  app.set('trust proxy', 1)
  app.setGlobalPrefix('api')
  app.use(helmet())
  app.use(cookieParser())
  app.enableCors({ origin: (process.env.CLIENT_URL || '').split(',').filter(Boolean), credentials: true })
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }))
  await app.listen(process.env.PORT || 3000)
}

bootstrap()
