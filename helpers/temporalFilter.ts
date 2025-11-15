/**
 * Temporal Filter Utility
 * 
 * This module provides utilities to prevent future information leakage (lookahead bias)
 * in backtesting and time-series analysis systems.
 * 
 * The core issue: During backtesting, systems must only access information that would
 * have been available at the simulated point in time. Accessing future information
 * invalidates the backtest results.
 */

export interface TimestampedData {
  publishTime?: string | Date | null;
  publishedAt?: string | Date | null;
  createdAt?: string | Date | null;
  timestamp?: string | Date | null;
  date?: string | Date | null;
}

export interface TemporalFilterOptions {
  /**
   * The current simulation date/time. Only information published before or at this time
   * should be accessible.
   */
  currentDate: Date | string;
  
  /**
   * Optional: Add a buffer time (in milliseconds) to account for information propagation delays.
   * For example, news published at 9:00 AM might not be accessible until 9:05 AM.
   * Default: 0 (no buffer)
   */
  propagationDelayMs?: number;
  
  /**
   * Optional: Fields to check for timestamps (in order of priority)
   * Default: ['publishTime', 'publishedAt', 'createdAt', 'timestamp', 'date']
   */
  timestampFields?: string[];
  
  /**
   * Optional: Whether to exclude items with missing timestamps
   * Default: true (safer for backtesting)
   */
  excludeMissingTimestamps?: boolean;
  
  /**
   * Optional: Enable strict mode which throws errors on invalid dates
   * Default: false
   */
  strictMode?: boolean;
}

/**
 * Extracts a timestamp from an object by checking multiple possible fields
 */
export function extractTimestamp(
  item: TimestampedData,
  timestampFields: string[] = ['publishTime', 'publishedAt', 'createdAt', 'timestamp', 'date']
): Date | null {
  for (const field of timestampFields) {
    const value = (item as any)[field];
    if (value) {
      try {
        const date = new Date(value);
        if (!isNaN(date.getTime())) {
          return date;
        }
      } catch (e) {
        // Continue to next field
      }
    }
  }
  return null;
}

/**
 * Filters an array of timestamped data to only include items published before or at the current date
 * 
 * @param data - Array of items with timestamp information
 * @param options - Filtering options
 * @returns Filtered array containing only items from the past (relative to currentDate)
 */
export function filterByTemporalValidity<T extends TimestampedData>(
  data: T[],
  options: TemporalFilterOptions
): T[] {
  const {
    currentDate,
    propagationDelayMs = 0,
    timestampFields = ['publishTime', 'publishedAt', 'createdAt', 'timestamp', 'date'],
    excludeMissingTimestamps = true,
    strictMode = false
  } = options;

  const currentDateTime = new Date(currentDate);
  
  if (isNaN(currentDateTime.getTime())) {
    const error = new Error(`Invalid currentDate provided: ${currentDate}`);
    if (strictMode) throw error;
    console.error(error.message);
    return [];
  }

  // Adjust for propagation delay
  const effectiveCurrentTime = new Date(currentDateTime.getTime() - propagationDelayMs);

  return data.filter(item => {
    const itemTimestamp = extractTimestamp(item, timestampFields);

    // Handle missing timestamps
    if (!itemTimestamp) {
      if (excludeMissingTimestamps) {
        if (strictMode) {
          console.warn('Item excluded due to missing timestamp:', item);
        }
        return false;
      }
      // If we're not excluding missing timestamps, include the item (risky!)
      return true;
    }

    // Check if the item is from the past (or present)
    const isFromPast = itemTimestamp <= effectiveCurrentTime;
    
    if (!isFromPast && strictMode) {
      console.warn(
        `Future information detected and filtered: Item timestamp ${itemTimestamp.toISOString()} ` +
        `is after current simulation time ${effectiveCurrentTime.toISOString()}`
      );
    }

    return isFromPast;
  });
}

/**
 * Validates that a search result or API response doesn't contain future information
 * 
 * @param data - Data to validate
 * @param currentDate - Current simulation date
 * @returns Object with validation results
 */
export function validateTemporalIntegrity<T extends TimestampedData>(
  data: T[],
  currentDate: Date | string
): {
  isValid: boolean;
  totalItems: number;
  validItems: number;
  futureItems: number;
  missingTimestamps: number;
  futureItemDetails: Array<{ item: T; timestamp: Date; daysInFuture: number }>;
} {
  const currentDateTime = new Date(currentDate);
  const results = {
    isValid: true,
    totalItems: data.length,
    validItems: 0,
    futureItems: 0,
    missingTimestamps: 0,
    futureItemDetails: [] as Array<{ item: T; timestamp: Date; daysInFuture: number }>
  };

  for (const item of data) {
    const timestamp = extractTimestamp(item);
    
    if (!timestamp) {
      results.missingTimestamps++;
      continue;
    }

    if (timestamp <= currentDateTime) {
      results.validItems++;
    } else {
      results.futureItems++;
      results.isValid = false;
      const daysInFuture = (timestamp.getTime() - currentDateTime.getTime()) / (1000 * 60 * 60 * 24);
      results.futureItemDetails.push({
        item,
        timestamp,
        daysInFuture: Math.round(daysInFuture * 100) / 100
      });
    }
  }

  return results;
}

/**
 * Creates a temporal filter function bound to a specific current date
 * Useful for creating a consistent filter across multiple operations
 */
export function createTemporalFilter(options: TemporalFilterOptions) {
  return <T extends TimestampedData>(data: T[]): T[] => {
    return filterByTemporalValidity(data, options);
  };
}

/**
 * Middleware-style function that wraps an information retrieval function
 * to automatically filter out future information
 */
export function withTemporalFiltering<TInput, TOutput extends TimestampedData>(
  retrievalFn: (input: TInput) => Promise<TOutput[]>,
  getCurrentDate: () => Date | string,
  filterOptions?: Omit<TemporalFilterOptions, 'currentDate'>
) {
  return async (input: TInput): Promise<TOutput[]> => {
    const rawData = await retrievalFn(input);
    const currentDate = getCurrentDate();
    
    return filterByTemporalValidity(rawData, {
      currentDate,
      ...filterOptions
    });
  };
}
