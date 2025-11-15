# Fix for GitHub Issue #76: Future Information Leakage (Lookahead Bias)

## Problem Summary

During backtesting, the trading agent was able to retrieve news articles published on **future dates** (dates later than the current trading day). This allowed the agent to make decisions based on information that would be impossible to possess in real-time, completely invalidating the backtest results.

### Example from the Issue

**Trading Date:** 2025-10-06  
**Future Article Retrieved:** Published on 2025-10-10 (4 days in the future)

```
URL: https://www.fool.com/investing/2025/10/10/amds-stock-surged-24-on-its-openai-partnership-and/
Title: AMD's Stock Surged 24% on Its OpenAI Partnership...
Publish Time: 2025-10-10T10:00:00.000Z
```

The agent used this future information to make a buy decision on AMD, which is a clear case of **lookahead bias**.

---

## Solution Overview

The fix implements **strict temporal filtering** to ensure that during backtesting, only information published **before or at** the current simulation date is accessible.

### Key Components

1. **`temporalFilter.ts`** - Core filtering utilities
2. **`getInformation.ts`** - Fixed implementation of the information retrieval tool
3. **`temporalFilter.test.ts`** - Test suite validating the fix

---

## Implementation Details

### 1. Temporal Filtering Utility (`helpers/temporalFilter.ts`)

This module provides the core filtering logic:

```typescript
import { filterByTemporalValidity } from './helpers/temporalFilter';

const results = filterByTemporalValidity(searchResults, {
  currentDate: '2025-10-06', // Current simulation date
  excludeMissingTimestamps: true,
  strictMode: true
});
```

**Key Features:**
- Filters data based on publish timestamps
- Supports multiple timestamp field names (`publishTime`, `publishedAt`, `createdAt`, etc.)
- Excludes items with missing timestamps (configurable)
- Validates temporal integrity and logs warnings for future items
- Supports propagation delay (time for information to become available)

### 2. Fixed `get_information` Tool (`helpers/getInformation.ts`)

The corrected implementation ensures:

```typescript
import { getInformation } from './helpers/getInformation';

const result = await getInformation({
  query: 'AMD OpenAI partnership October 2025',
  currentDate: '2025-10-06', // CRITICAL: Must pass current simulation date
  maxResults: 10,
  strictMode: true
});

// result.results will ONLY contain articles published before 2025-10-06
// result.metadata shows filtering statistics
```

**Critical Changes:**
1. **Requires `currentDate` parameter** - The simulation date during backtesting
2. **Filters all results** - Only returns information from the past
3. **Validates temporal integrity** - Logs warnings when future information is detected
4. **Provides metadata** - Shows how many items were filtered

### 3. Integration Examples

#### Example 1: Basic Usage

```typescript
// During backtesting, pass the current simulation date
const tradingDate = new Date('2025-10-06');

const info = await getInformation({
  query: 'AMD stock news',
  currentDate: tradingDate,
  strictMode: true
});

console.log(`Retrieved ${info.results.length} articles`);
console.log(`Filtered out ${info.metadata.futureItemsFiltered} future articles`);
```

#### Example 2: With Jina API

```typescript
import { getInformationFromJina } from './helpers/getInformation';

const result = await getInformationFromJina({
  query: 'AMD OpenAI partnership',
  currentDate: '2025-10-06',
  maxResults: 5
});

// All results are guaranteed to be from before 2025-10-06
```

#### Example 3: API-Level Date Filtering (Preferred)

```typescript
// Best practice: Use search API's date range parameters
const result = await getInformationWithDateRange({
  query: 'AMD stock',
  currentDate: '2025-10-06',
  maxResults: 10
});

// This prevents future information from being retrieved in the first place
```

---

## How to Apply This Fix

### For AI-Trader Project (or similar backtesting systems)

1. **Copy the utility files:**
   - `helpers/temporalFilter.ts`
   - `helpers/getInformation.ts`

2. **Update your `get_information` tool:**

```python
# Before (VULNERABLE):
def get_information(query: str) -> List[Dict]:
    results = search_api.search(query)
    return results  # ❌ May contain future information!

# After (FIXED):
def get_information(query: str, current_date: datetime) -> List[Dict]:
    results = search_api.search(query)
    
    # Filter to only include information from the past
    filtered_results = [
        r for r in results
        if parse_date(r.get('publishTime')) <= current_date
    ]
    
    # Log if future information was detected
    future_count = len(results) - len(filtered_results)
    if future_count > 0:
        logger.warning(f"Filtered {future_count} future articles for date {current_date}")
    
    return filtered_results
```

3. **Update tool calls to pass `current_date`:**

```python
# In your agent/backtesting loop:
for trading_day in backtest_dates:
    # Pass the current simulation date to the tool
    info = agent.get_information(
        query="AMD stock news",
        current_date=trading_day  # ✅ Critical parameter
    )
```

4. **Add validation logging:**

```python
from helpers.temporalFilter import validateTemporalIntegrity

# After retrieving information, validate it
validation = validateTemporalIntegrity(results, current_date)

if not validation['isValid']:
    logger.error(f"TEMPORAL INTEGRITY VIOLATION: {validation['futureItems']} future items detected!")
    for detail in validation['futureItemDetails']:
        logger.error(f"  - {detail['item']['title']} from {detail['timestamp']}")
```

---

## Testing the Fix

Run the test suite to verify the fix:

```bash
# If using Node.js/TypeScript
npx tsx helpers/temporalFilter.test.ts

# Or with a test runner
npm test helpers/temporalFilter.test.ts
```

### Key Test Cases

1. **Filters future information** - Articles from future dates are excluded
2. **Detects leakage** - Validation identifies future items
3. **Handles missing timestamps** - Items without dates are excluded (configurable)
4. **Respects propagation delay** - Accounts for information availability lag
5. **GitHub Issue #76 scenario** - Specifically tests the AMD article case

---

## Best Practices

### 1. Always Pass Current Date

```typescript
// ❌ WRONG - No date filtering
const info = await getInformation({ query: 'stock news' });

// ✅ CORRECT - With current simulation date
const info = await getInformation({
  query: 'stock news',
  currentDate: currentSimulationDate
});
```

### 2. Use API-Level Date Filtering When Possible

Many search APIs support date range parameters. Use them!

```typescript
// Preferred: Filter at API level
const searchParams = {
  q: query,
  date_to: currentDate.toISOString(),  // Only results before this date
  date_from: oneYearAgo.toISOString()
};
```

### 3. Enable Strict Mode in Production

```typescript
const info = await getInformation({
  query: 'news',
  currentDate: tradingDate,
  strictMode: true,  // Logs warnings for future items
  enableTemporalValidation: true
});
```

### 4. Monitor Temporal Integrity

```typescript
if (!result.metadata.temporalIntegrityValid) {
  console.error(`WARNING: ${result.metadata.futureItemsFiltered} future items filtered!`);
  // Consider alerting or stopping the backtest
}
```

### 5. Exclude Items with Missing Timestamps

```typescript
const filtered = filterByTemporalValidity(data, {
  currentDate: tradingDate,
  excludeMissingTimestamps: true  // Safer for backtesting
});
```

---

## Verification Checklist

Before deploying the fix, verify:

- [ ] All `get_information` calls pass `currentDate` parameter
- [ ] Temporal filtering is applied to all search results
- [ ] Validation logging is enabled to detect future leakage
- [ ] Test suite passes all temporal integrity tests
- [ ] Backtest results no longer show impossible foreknowledge
- [ ] Agent logs show filtered future items (if any were present)

---

## Impact

### Before Fix
- Agent could access future information during backtesting
- Backtest results were invalid due to lookahead bias
- Trading decisions based on impossible foreknowledge

### After Fix
- Strict temporal filtering prevents future information access
- Backtest results are valid and realistic
- Agent can only use information available at simulation time
- Validation logging alerts to any temporal integrity issues

---

## Additional Notes

### For Python Projects

The TypeScript implementation can be easily ported to Python:

```python
from datetime import datetime
from typing import List, Dict, Optional

def filter_by_temporal_validity(
    data: List[Dict],
    current_date: datetime,
    exclude_missing_timestamps: bool = True
) -> List[Dict]:
    """Filter data to only include items from the past"""
    filtered = []
    
    for item in data:
        # Extract timestamp from various possible fields
        timestamp = None
        for field in ['publishTime', 'publishedAt', 'createdAt', 'timestamp']:
            if field in item and item[field]:
                timestamp = parse_datetime(item[field])
                break
        
        # Handle missing timestamps
        if not timestamp:
            if not exclude_missing_timestamps:
                filtered.append(item)
            continue
        
        # Only include if from the past
        if timestamp <= current_date:
            filtered.append(item)
    
    return filtered
```

### Performance Considerations

- Filtering is O(n) where n is the number of search results
- Minimal performance impact (typically <1ms for 100 items)
- Consider caching filtered results if the same query is repeated

### Monitoring in Production

Add metrics to track:
- Number of future items filtered per query
- Percentage of queries with temporal violations
- Most common sources of future information leakage

---

## References

- **GitHub Issue:** #76 - [Bug] Future Information Leakage (Lookahead Bias) in `get_information` Tool During Backtesting
- **Related PR:** #73 - Improved verbose logging (which helped discover this issue)

---

## Questions?

If you have questions about implementing this fix, please:
1. Review the test suite in `temporalFilter.test.ts`
2. Check the example implementations in `getInformation.ts`
3. Open a GitHub issue with specific questions

**Remember:** Temporal integrity is critical for valid backtesting. Always filter information by date!
