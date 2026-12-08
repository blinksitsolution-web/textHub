import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC = 'texthub:public';
export const Public = () => SetMetadata(IS_PUBLIC, true);
