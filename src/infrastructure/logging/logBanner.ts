export function logBanner(
  message: string,
  options?: {
    width?: number;
    char?: string;
  }
): string {
  const width = options?.width ?? 80;
  const char = options?.char ?? '=';

  const paddedMessage = ` ${message} `;
  const remaining = width - paddedMessage.length;

  if (remaining <= 0) {
    return paddedMessage;
  }

  const left = Math.floor(remaining / 2);
  const right = remaining - left;

  return (
    char.repeat(left) +
    paddedMessage +
    char.repeat(right)
  );
}