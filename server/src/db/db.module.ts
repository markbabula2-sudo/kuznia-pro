import { Global, Module } from '@nestjs/common'
import { makePool } from './pool'

export const PG = 'PG_POOL'

@Global()
@Module({ providers: [{ provide: PG, useFactory: makePool }], exports: [PG] })
export class DbModule {}
