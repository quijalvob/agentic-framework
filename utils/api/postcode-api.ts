import type { APIRequestContext, APIResponse } from '@playwright/test';
import type { PostcodeLookupQuery } from './types';

/** GET /postcode-lookup (used by registration and the checkout billing step). */
export class PostcodeApi {
  constructor(private readonly request: APIRequestContext) {}

  /** Returns the raw response for any status (200 or 422). */
  lookup(query: PostcodeLookupQuery): Promise<APIResponse> {
    return this.request.get('/postcode-lookup', { params: { ...query } });
  }
}
