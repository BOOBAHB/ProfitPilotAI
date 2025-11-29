interface CacheEntry<T> {
  data: T;
  timestamp: number;
  ttl: number;
}

interface CacheResponse<T> {
  data: T;
  isStale: boolean;
  lastUpdatedAt: number;
  rateLimited?: boolean;
}

interface TokenBucket {
  tokens: number;
  lastRefill: number;
  maxTokens: number;
  refillRate: number;
}

interface BackoffState {
  isRateLimited: boolean;
  nextRetryAt: number;
  attemptCount: number;
}

class MetaApiCache {
  private cache = new Map<string, CacheEntry<any>>();
  private buckets = new Map<string, TokenBucket>();
  private pendingRequests = new Map<string, Promise<any>>();
  private backoffState: BackoffState = {
    isRateLimited: false,
    nextRetryAt: 0,
    attemptCount: 0,
  };

  private readonly BUCKET_CONFIG = {
    accountInfo: { maxTokens: 2, refillRate: 0.3 },
    positions: { maxTokens: 2, refillRate: 0.3 },
    prices: { maxTokens: 3, refillRate: 0.5 },
    candles: { maxTokens: 2, refillRate: 0.2 },
    trades: { maxTokens: 3, refillRate: 0.5 },
  };

  private readonly TTL_CONFIG = {
    accountInfo: 60000,    // 60s - account info changes slowly
    positions: 45000,      // 45s - positions need reasonably fresh data
    prices: 30000,         // 30s - prices via WebSocket
    candles: 300000,       // 5 minutes - candles are historical
    riskAnalysis: 120000,  // 2 minutes
    dailyLoss: 120000,     // 2 minutes
  };

  private readonly STALE_TTL = 1800000; // 30 minutes - keep stale data longer

  private getOrCreateBucket(resourceType: string): TokenBucket {
    if (!this.buckets.has(resourceType)) {
      const config = this.BUCKET_CONFIG[resourceType as keyof typeof this.BUCKET_CONFIG] || { maxTokens: 2, refillRate: 0.3 };
      this.buckets.set(resourceType, {
        tokens: config.maxTokens,
        lastRefill: Date.now(),
        maxTokens: config.maxTokens,
        refillRate: config.refillRate,
      });
    }
    return this.buckets.get(resourceType)!;
  }

  private refillBucket(bucket: TokenBucket): void {
    const now = Date.now();
    const elapsed = (now - bucket.lastRefill) / 1000;
    bucket.tokens = Math.min(bucket.maxTokens, bucket.tokens + elapsed * bucket.refillRate);
    bucket.lastRefill = now;
  }

  private async acquireToken(resourceType: string): Promise<boolean> {
    const bucket = this.getOrCreateBucket(resourceType);
    this.refillBucket(bucket);

    if (bucket.tokens >= 1) {
      bucket.tokens -= 1;
      return true;
    }

    const waitTime = (1 - bucket.tokens) / bucket.refillRate * 1000;
    if (waitTime < 3000) {
      await new Promise(resolve => setTimeout(resolve, waitTime));
      this.refillBucket(bucket);
      if (bucket.tokens >= 1) {
        bucket.tokens -= 1;
        return true;
      }
    }

    return false;
  }

  private isRateLimitError(error: any): boolean {
    const msg = error?.message || '';
    return msg.includes('cpu credits') || msg.includes('rateLimiting') || msg.includes('quota');
  }

  private handleRateLimitError(): void {
    this.backoffState.isRateLimited = true;
    this.backoffState.attemptCount++;
    const backoffMs = Math.min(60000 * Math.pow(2, this.backoffState.attemptCount - 1), 300000);
    this.backoffState.nextRetryAt = Date.now() + backoffMs;
    console.log(`[Cache] Rate limited. Backing off for ${backoffMs / 1000}s (attempt ${this.backoffState.attemptCount})`);
  }

  private shouldSkipFetch(): boolean {
    if (!this.backoffState.isRateLimited) return false;
    if (Date.now() >= this.backoffState.nextRetryAt) {
      console.log('[Cache] Backoff period ended, allowing retry');
      return false;
    }
    return true;
  }

  private resetBackoff(): void {
    if (this.backoffState.isRateLimited) {
      console.log('[Cache] Rate limit recovered, resetting backoff');
      this.backoffState.isRateLimited = false;
      this.backoffState.attemptCount = 0;
      this.backoffState.nextRetryAt = 0;
    }
  }

  getCached<T>(key: string): T | null {
    const entry = this.cache.get(key);
    if (!entry) return null;
    
    if (Date.now() - entry.timestamp > entry.ttl) {
      return null;
    }
    
    return entry.data;
  }

  getStaleData<T>(key: string): { data: T; timestamp: number } | null {
    const entry = this.cache.get(key);
    if (!entry) return null;
    
    if (Date.now() - entry.timestamp > this.STALE_TTL) {
      return null;
    }
    
    return { data: entry.data, timestamp: entry.timestamp };
  }

  setCache<T>(key: string, data: T, ttlType: keyof typeof this.TTL_CONFIG): void {
    const ttl = this.TTL_CONFIG[ttlType];
    this.cache.set(key, {
      data,
      timestamp: Date.now(),
      ttl,
    });
  }

  async fetchWithCacheResponse<T>(
    cacheKey: string,
    resourceType: keyof typeof this.BUCKET_CONFIG,
    ttlType: keyof typeof this.TTL_CONFIG,
    fetcher: () => Promise<T>
  ): Promise<CacheResponse<T>> {
    const cached = this.getCached<T>(cacheKey);
    if (cached !== null) {
      const entry = this.cache.get(cacheKey)!;
      return {
        data: cached,
        isStale: false,
        lastUpdatedAt: entry.timestamp,
      };
    }

    if (this.shouldSkipFetch()) {
      const staleData = this.getStaleData<T>(cacheKey);
      if (staleData) {
        return {
          data: staleData.data,
          isStale: true,
          lastUpdatedAt: staleData.timestamp,
          rateLimited: true,
        };
      }
      throw new Error('Rate limited and no cached data available');
    }

    if (this.pendingRequests.has(cacheKey)) {
      const data = await this.pendingRequests.get(cacheKey)!;
      const entry = this.cache.get(cacheKey);
      return {
        data,
        isStale: false,
        lastUpdatedAt: entry?.timestamp || Date.now(),
      };
    }

    const tokenAcquired = await this.acquireToken(resourceType);
    if (!tokenAcquired) {
      const staleData = this.getStaleData<T>(cacheKey);
      if (staleData) {
        console.log(`[Cache] Local rate limit, returning stale data for ${cacheKey}`);
        return {
          data: staleData.data,
          isStale: true,
          lastUpdatedAt: staleData.timestamp,
        };
      }
      throw new Error('Rate limited and no cached data available');
    }

    const fetchPromise = fetcher()
      .then(data => {
        this.setCache(cacheKey, data, ttlType);
        this.pendingRequests.delete(cacheKey);
        this.resetBackoff();
        return data;
      })
      .catch(err => {
        this.pendingRequests.delete(cacheKey);
        
        if (this.isRateLimitError(err)) {
          this.handleRateLimitError();
          const staleData = this.getStaleData<T>(cacheKey);
          if (staleData) {
            console.log(`[Cache] MetaAPI rate limited, returning stale data for ${cacheKey}`);
            return staleData.data;
          }
        }
        
        const staleData = this.getStaleData<T>(cacheKey);
        if (staleData) {
          console.log(`[Cache] Fetch failed, returning stale data for ${cacheKey}`);
          return staleData.data;
        }
        throw err;
      });

    this.pendingRequests.set(cacheKey, fetchPromise);
    
    try {
      const data = await fetchPromise;
      const entry = this.cache.get(cacheKey);
      const isStale = !entry || (Date.now() - entry.timestamp > entry.ttl);
      return {
        data,
        isStale,
        lastUpdatedAt: entry?.timestamp || Date.now(),
        rateLimited: this.backoffState.isRateLimited,
      };
    } catch (err) {
      throw err;
    }
  }

  async fetchWithCache<T>(
    cacheKey: string,
    resourceType: keyof typeof this.BUCKET_CONFIG,
    ttlType: keyof typeof this.TTL_CONFIG,
    fetcher: () => Promise<T>
  ): Promise<T> {
    const response = await this.fetchWithCacheResponse(cacheKey, resourceType, ttlType, fetcher);
    return response.data;
  }

  isCurrentlyRateLimited(): boolean {
    return this.backoffState.isRateLimited;
  }

  getBackoffInfo(): { rateLimited: boolean; retryInMs: number } {
    return {
      rateLimited: this.backoffState.isRateLimited,
      retryInMs: Math.max(0, this.backoffState.nextRetryAt - Date.now()),
    };
  }

  getCacheStats(): { entries: number; buckets: Record<string, number>; rateLimited: boolean } {
    const bucketStats: Record<string, number> = {};
    this.buckets.forEach((bucket, key) => {
      this.refillBucket(bucket);
      bucketStats[key] = bucket.tokens;
    });
    return {
      entries: this.cache.size,
      buckets: bucketStats,
      rateLimited: this.backoffState.isRateLimited,
    };
  }

  clearExpired(): void {
    const now = Date.now();
    const keys = Array.from(this.cache.keys());
    for (const key of keys) {
      const entry = this.cache.get(key);
      if (entry && now - entry.timestamp > this.STALE_TTL) {
        this.cache.delete(key);
      }
    }
  }

  clearCache(): void {
    this.cache.clear();
    this.pendingRequests.clear();
  }
}

export const metaApiCache = new MetaApiCache();

setInterval(() => {
  metaApiCache.clearExpired();
}, 60000);
