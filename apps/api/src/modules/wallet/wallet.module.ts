import { Module } from '@nestjs/common';

/** Wallet routes live on PlatformController so the ledger responses stay in one place. */
@Module({})
export class WalletModule {}
