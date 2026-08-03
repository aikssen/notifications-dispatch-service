import { isIP } from 'node:net';

export interface WebhookTargetValidatorPort {
  validate(url: string): string;
}

export interface WebhookTargetValidatorOptions {
  allowedHosts?: string[];
  allowUnsafeTargets?: boolean;
}

export class WebhookTargetValidator implements WebhookTargetValidatorPort {
  private readonly allowedHosts: Set<string>;
  private readonly allowUnsafeTargets: boolean;

  constructor(options: WebhookTargetValidatorOptions = {}) {
    this.allowedHosts = new Set(
      (options.allowedHosts ?? []).map(host => host.trim().toLowerCase())
    );
    this.allowUnsafeTargets = options.allowUnsafeTargets ?? false;
  }

  validate(rawUrl: string): string {
    let target: URL;

    try {
      target = new URL(rawUrl);
    } catch {
      throw new Error('Webhook URL is invalid');
    }

    if (target.username || target.password) {
      throw new Error('Webhook URL must not contain credentials');
    }

    if (this.allowUnsafeTargets) {
      return target.toString();
    }

    if (target.protocol !== 'https:') {
      throw new Error('Webhook URL must use HTTPS');
    }

    const hostname = target.hostname.replace(/^\[|\]$/g, '').toLowerCase();

    if (isIP(hostname) || hostname === 'localhost' || hostname.endsWith('.localhost')) {
      throw new Error('Webhook host must be a DNS hostname');
    }

    if (this.allowedHosts.size === 0) {
      throw new Error('Webhook host allowlist is required');
    }

    if (!this.allowedHosts.has(hostname)) {
      throw new Error('Webhook host is not allowed');
    }

    return target.toString();
  }
}
