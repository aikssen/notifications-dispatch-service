export interface WebhookResponse {
  statusCode: number;
  body: any;
}

// export interface WebhookError extends Error {
//   statusCode?: number;
//   responseBody?: any;
// }

export interface WebhookSenderPort {
  send(
    url: string,
    method: string,
    payload: any,
    headers: Record<string, string>
  ): Promise<WebhookResponse>;
}