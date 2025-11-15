/**
 * Information Retrieval Tool with Temporal Filtering
 * 
 * This module demonstrates how to implement a `get_information` tool that prevents
 * future information leakage during backtesting.
 * 
 * CRITICAL FIX for GitHub Issue #76:
 * The original implementation allowed retrieval of news/information from future dates,
 * causing lookahead bias in backtesting. This implementation ensures strict temporal
 * filtering.
 */

import { filterByTemporalValidity, validateTemporalIntegrity, type TemporalFilterOptions } from './temporalFilter';

export interface SearchResult {
  url: string;
  title: string;
  description: string;
  publishTime?: string;
  publishedAt?: string;
  content?: string;
  source?: string;
}

export interface GetInformationParams {
  query: string;
  currentDate: Date | string;
  maxResults?: number;
  enableTemporalValidation?: boolean;
  strictMode?: boolean;
}

export interface GetInformationResult {
  results: SearchResult[];
  metadata: {
    query: string;
    currentDate: string;
    totalResultsBeforeFiltering: number;
    totalResultsAfterFiltering: number;
    futureItemsFiltered: number;
    temporalIntegrityValid: boolean;
  };
}

/**
 * Simulates a search API call (e.g., Jina, Google, etc.)
 * In production, this would call an actual search API
 */
async function fetchSearchResults(query: string, maxResults: number = 10): Promise<SearchResult[]> {
  // This is a mock implementation
  // In production, replace with actual API calls to Jina, Google, etc.
  
  // Example: Using Jina Reader API
  // const response = await fetch(`https://s.jina.ai/${encodeURIComponent(query)}`);
  // const data = await response.json();
  // return data.results;
  
  console.log(`[Mock] Fetching search results for: "${query}"`);
  return [];
}

/**
 * Main function to retrieve information with temporal filtering
 * 
 * FIXES ISSUE #76: Prevents future information leakage by:
 * 1. Accepting a currentDate parameter (the simulation date during backtesting)
 * 2. Filtering all results to only include information published before currentDate
 * 3. Validating temporal integrity and logging warnings for future items
 * 4. Providing metadata about filtering operations
 * 
 * @param params - Search parameters including query and current simulation date
 * @returns Filtered search results with metadata
 */
export async function getInformation(params: GetInformationParams): Promise<GetInformationResult> {
  const {
    query,
    currentDate,
    maxResults = 10,
    enableTemporalValidation = true,
    strictMode = true
  } = params;

  // Step 1: Fetch raw search results from the search API
  console.log(`[getInformation] Fetching information for query: "${query}"`);
  console.log(`[getInformation] Current simulation date: ${new Date(currentDate).toISOString()}`);
  
  const rawResults = await fetchSearchResults(query, maxResults);
  
  // Step 2: Validate temporal integrity (check for future information leakage)
  if (enableTemporalValidation) {
    const validation = validateTemporalIntegrity(rawResults, currentDate);
    
    if (!validation.isValid) {
      console.warn(
        `[TEMPORAL INTEGRITY VIOLATION] Found ${validation.futureItems} items from the future!`
      );
      console.warn(`Current simulation date: ${new Date(currentDate).toISOString()}`);
      
      validation.futureItemDetails.forEach(({ item, timestamp, daysInFuture }) => {
        console.warn(
          `  - Future item detected: "${item.title}" ` +
          `published on ${timestamp.toISOString()} ` +
          `(${daysInFuture} days in the future)`
        );
      });
      
      if (strictMode) {
        console.warn('[STRICT MODE] Future items will be filtered out');
      }
    } else {
      console.log('[getInformation] Temporal integrity validated: All items are from the past');
    }
  }

  // Step 3: Filter results to only include information from the past
  const filteredResults = filterByTemporalValidity(rawResults, {
    currentDate,
    excludeMissingTimestamps: true,
    strictMode,
    timestampFields: ['publishTime', 'publishedAt', 'createdAt', 'date', 'timestamp']
  });

  // Step 4: Return results with metadata
  return {
    results: filteredResults,
    metadata: {
      query,
      currentDate: new Date(currentDate).toISOString(),
      totalResultsBeforeFiltering: rawResults.length,
      totalResultsAfterFiltering: filteredResults.length,
      futureItemsFiltered: rawResults.length - filteredResults.length,
      temporalIntegrityValid: rawResults.length === filteredResults.length
    }
  };
}

/**
 * Example: Integration with Jina Reader API
 * 
 * This shows how to integrate with a real search API while maintaining temporal filtering
 */
export async function getInformationFromJina(params: GetInformationParams): Promise<GetInformationResult> {
  const { query, currentDate, maxResults = 10, strictMode = true } = params;

  try {
    // Jina Reader API call
    const jinaUrl = `https://s.jina.ai/${encodeURIComponent(query)}`;
    const response = await fetch(jinaUrl, {
      headers: {
        'Accept': 'application/json',
        'X-Return-Format': 'json'
      }
    });

    if (!response.ok) {
      throw new Error(`Jina API error: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();
    
    // Transform Jina results to our SearchResult format
    const rawResults: SearchResult[] = (data.data || []).map((item: any) => ({
      url: item.url || '',
      title: item.title || '',
      description: item.description || item.content?.substring(0, 200) || '',
      publishTime: item.publishedTime || item.publishTime || item.date,
      content: item.content || '',
      source: 'jina'
    }));

    // Apply temporal filtering
    const validation = validateTemporalIntegrity(rawResults, currentDate);
    
    if (!validation.isValid) {
      console.error(
        `[CRITICAL] Future information leakage detected in Jina results!`
      );
      validation.futureItemDetails.forEach(({ item, timestamp, daysInFuture }) => {
        console.error(
          `  ❌ FUTURE LEAK: "${item.title}" from ${timestamp.toISOString()} ` +
          `(${daysInFuture} days after simulation date ${new Date(currentDate).toISOString()})`
        );
      });
    }

    const filteredResults = filterByTemporalValidity(rawResults, {
      currentDate,
      excludeMissingTimestamps: true,
      strictMode,
      timestampFields: ['publishTime', 'publishedAt', 'date', 'timestamp']
    });

    return {
      results: filteredResults.slice(0, maxResults),
      metadata: {
        query,
        currentDate: new Date(currentDate).toISOString(),
        totalResultsBeforeFiltering: rawResults.length,
        totalResultsAfterFiltering: filteredResults.length,
        futureItemsFiltered: validation.futureItems,
        temporalIntegrityValid: validation.isValid
      }
    };
  } catch (error) {
    console.error('[getInformationFromJina] Error:', error);
    throw error;
  }
}

/**
 * Example: Integration with custom search API with date range parameters
 * 
 * Some search APIs support date range filtering. This is the PREFERRED approach
 * as it prevents future information from being retrieved in the first place.
 */
export async function getInformationWithDateRange(params: GetInformationParams): Promise<GetInformationResult> {
  const { query, currentDate, maxResults = 10 } = params;
  
  const currentDateTime = new Date(currentDate);
  
  // Build search query with date constraints
  // Many search APIs support date range parameters
  const searchParams = new URLSearchParams({
    q: query,
    // Limit results to before the current simulation date
    date_to: currentDateTime.toISOString(),
    // Optionally set a start date (e.g., 1 year before)
    date_from: new Date(currentDateTime.getTime() - 365 * 24 * 60 * 60 * 1000).toISOString(),
    max_results: maxResults.toString()
  });

  console.log(`[getInformation] Search with date range: up to ${currentDateTime.toISOString()}`);
  
  // Example API call with date filtering
  // const response = await fetch(`https://api.example.com/search?${searchParams}`);
  // const data = await response.json();
  
  // Even with API-level date filtering, we should still validate
  const rawResults: SearchResult[] = []; // Replace with actual API results
  
  const filteredResults = filterByTemporalValidity(rawResults, {
    currentDate,
    excludeMissingTimestamps: true,
    strictMode: true
  });

  return {
    results: filteredResults,
    metadata: {
      query,
      currentDate: currentDateTime.toISOString(),
      totalResultsBeforeFiltering: rawResults.length,
      totalResultsAfterFiltering: filteredResults.length,
      futureItemsFiltered: rawResults.length - filteredResults.length,
      temporalIntegrityValid: rawResults.length === filteredResults.length
    }
  };
}
