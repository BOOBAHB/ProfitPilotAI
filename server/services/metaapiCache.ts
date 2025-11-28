interface CacheEntry<T> {
  data: T;
  timestamp: number;
  ttl: number;
}

interface TokenBucket {
  tokens: number;
  lastRefill: number;
  maxTokens: number;
  refillRate: number;
}

class MetaApiCache {
  private cache = new Map<string, CacheEntry<any>>();
  private buckets = new Map<string, TokenBucket>();
  private pendingRequests = new Map<string, Promise<any>>();

  private readonly BUCKET_CONFIG = {
    accountInfo: { maxTokens: 2, refillRate: 0.5 },
    positions: { maxTokens: 2, refillRate: 0.5 },
    prices: { maxTokens: 3, refillRate: 1 },
    candles: { maxTokens: 2, refillRate: 0.3 },
    trades: { maxTokens: 3, refillRate: 1 },
  };

  private readonly TTL_CONFIG = {
    accountInfo: 3000,
    positions: 2000,
    prices: 1500,
    candles: 5000,
    riskAnalysis: 30000,
    dailyLoss: 5000,
  };

  private getOrCreateBucket(resourceType: string): TokenBucket {
    if (!this.buckets.has(resourceType)) {
      const config = this.BUCKET_CONFIG[resourceType as keyof typeof this.BUCKET_CONFIG] || { maxTokens: 2, refillRate: 0.5 };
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
    if (waitTime < 5000) {
      await new Promise(resolve => setTimeout(resolve, waitTime));
      this.refillBucket(bucket);
      if (bucket.tokens >= 1) {
        bucket.tokens -= 1;
        return true;
      }
    }

    return false;
  }

  getCached<T>(key: string): T | null {
    const entry = this.cache.get(key);
    if (!entry) return null;
    
    if (Date.now() - entry.timestamp > entry.ttl) {
      return null;
    }
    
    return entry.data;
  }

  setCache<T>(key: string, data: T, ttlType: keyof typeof this.TTL_CONFIG): void {
    const ttl = this.TTL_CONFIG[ttlType];
    this.cache.set(key, {
      data,
      timestamp: Date.now(),
      ttl,
    });
  }

  async fetchWithCache<T>(
    cacheKey: string,
    resourceType: keyof typeof this.BUCKET_CONFIG,
    ttlType: keyof typeof this.TTL_CONFIG,
    fetcher: () => Promise<T>
  ): Promise<T> {
    const cached = this.getCached<T>(cacheKey);
    if (cached !== null) {
      return cached;
    }

    if (this.pendingRequests.has(cacheKey)) {
      return this.pendingRequests.get(cacheKey)!;
    }

    const tokenAcquired = await this.acquireToken(resourceType);
    if (!tokenAcquired) {
      const staleEntry = this.cache.get(cacheKey);
      if (staleEntry) {
        console.log(`[Cache] Rate limited, returning stale data for ${cacheKey}`);
        return staleEntry.data;
      }
      throw new Error('Rate limited and no cached data available');
    }

    const fetchPromise = fetcher()
      .then(data => {
        this.setCache(cacheKey, data, ttlType);
        this.pendingRequests.delete(cacheKey);
        return data;
      })
      .catch(err => {
        this.pendingRequests.delete(cacheKey);
        const staleEntry = this.cache.get(cacheKey);
        if (staleEntry) {
          console.log(`[Cache] Fetch failed, returning stale data for ${cacheKey}`);
          return staleEntry.data;
        }
        throw err;
      });

    this.pendingRequests.set(cacheKey, fetchPromise);
    return fetchPromise;
  }

  getCacheStats(): { entries: number; buckets: Record<string, number> } {
    const bucketStats: Record<string, number> = {};
    this.buckets.forEach((bucket, key) => {
      this.refillBucket(bucket);
      bucketStats[key] = bucket.tokens;
    });
    return {
      entries: this.cache.size,
      buckets: bucketStats,
    };
  }

  clearExpired(): void {
    const now = Date.now();
    const keys = Array.from(this.cache.keys());
    for (const key of keys) {
      const entry = this.cache.get(key);
      if (entry && now - entry.timestamp > entry.ttl * 2) {
        this.cache.delete(key);
      }
    }
  }
}

export const metaApiCache = new MetaApiCache();

setInterval(() => {
  metaApiCache.clearExpired();
}, 60000);
