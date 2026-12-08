import { Controller, Get, NotFoundException } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { formatPesewas, Permissions } from '@texthub/shared';
import type { AuthContext } from '../../common/auth-context';
import { CurrentAuth } from '../../common/current-auth.decorator';
import { RequirePermissions } from '../../common/require-permissions.decorator';
import { PrismaService } from '../../prisma/prisma.service';

@ApiTags('wallet')
@ApiBearerAuth()
@ApiSecurity('tenant')
@Controller('wallet')
export class WalletController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @RequirePermissions(Permissions.WalletRead)
  @ApiOperation({ summary: 'Current organisation wallet. Ledger posting starts in phase 2.' })
  async current(@CurrentAuth() auth: AuthContext) {
    const wallet = await this.prisma.wallet.findUnique({ where: { tenantId: auth.tenant.id } });
    if (!wallet) throw new NotFoundException('Wallet not found.');
    return {
      id: wallet.id,
      tenantId: wallet.tenantId,
      currency: wallet.currency,
      status: wallet.status,
      availablePesewas: wallet.availableBalancePesewas.toString(),
      reservedPesewas: wallet.reservedBalancePesewas.toString(),
      availableFormatted: formatPesewas(wallet.availableBalancePesewas, wallet.currency),
      reservedFormatted: formatPesewas(wallet.reservedBalancePesewas, wallet.currency),
      ledgerNote:
        'These figures are cached opening balances. The ledger is the financial record and will post entries in phase 2. Nothing has been charged.',
    };
  }
}
