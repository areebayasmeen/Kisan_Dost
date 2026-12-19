import { ApiClientError } from './api';
import { getErrorCopy, type Copy } from './i18n';

export function errorCopy(error: unknown, current: Copy): string {
  const code = error instanceof ApiClientError ? error.code : undefined;
  return getErrorCopy(current, code);
}
