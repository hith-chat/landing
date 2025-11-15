# Architecture Diagram: Temporal Filtering System

## System Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│                         BACKTESTING SYSTEM                          │
│                     (GitHub Issue #76 Fix)                          │
└─────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────┐
│                          TRADING AGENT                              │
│                                                                     │
│  Current Simulation Date: 2025-10-06                               │
│  ┌──────────────────────────────────────────────────────────┐     │
│  │  Decision Making Process                                  │     │
│  │  1. Analyze market conditions                            │     │
│  │  2. Retrieve information ──────────────────┐             │     │
│  │  3. Make trading decision                  │             │     │
│  └────────────────────────────────────────────┼─────────────┘     │
└─────────────────────────────────────────────────┼───────────────────┘
                                                  │
                                                  ▼
┌─────────────────────────────────────────────────────────────────────┐
│                    GET_INFORMATION TOOL (FIXED)                     │
│                                                                     │
│  Input:                                                             │
│  ┌────────────────────────────────────────────────────────┐       │
│  │ query: "AMD stock news"                                │       │
│  │ currentDate: "2025-10-06"  ◄── CRITICAL PARAMETER      │       │
│  │ strictMode: true                                       │       │
│  └────────────────────────────────────────────────────────┘       │
│                           │                                         │
│                           ▼                                         │
│  ┌────────────────────────────────────────────────────────┐       │
│  │ Step 1: Fetch from Search API (Jina, Google, etc.)    │       │
│  └────────────────────────────────────────────────────────┘       │
│                           │                                         │
│                           ▼                                         │
│  ┌────────────────────────────────────────────────────────┐       │
│  │ Raw Results (May contain future information!)          │       │
│  │                                                         │       │
│  │ 1. Article from 2025-10-05 ✅                          │       │
│  │ 2. Article from 2025-10-10 ❌ (FUTURE!)                │       │
│  │ 3. Article from 2025-10-06 ✅                          │       │
│  │ 4. Article with no date ⚠️                             │       │
│  └────────────────────────────────────────────────────────┘       │
│                           │                                         │
│                           ▼                                         │
│  ┌────────────────────────────────────────────────────────┐       │
│  │ Step 2: Validate Temporal Integrity                    │       │
│  │ (validateTemporalIntegrity)                            │       │
│  │                                                         │       │
│  │ ⚠️  WARNING: Found 1 future item!                      │       │
│  │    - "AMD Surged 24%" from 2025-10-10                 │       │
│  │    - 4.0 days in the future                           │       │
│  └────────────────────────────────────────────────────────┘       │
│                           │                                         │
│                           ▼                                         │
│  ┌────────────────────────────────────────────────────────┐       │
│  │ Step 3: Apply Temporal Filter                          │       │
│  │ (filterByTemporalValidity)                             │       │
│  │                                                         │       │
│  │ Filter Criteria:                                       │       │
│  │ • publishTime <= currentDate (2025-10-06)             │       │
│  │ • excludeMissingTimestamps: true                      │       │
│  │ • strictMode: true                                    │       │
│  └────────────────────────────────────────────────────────┘       │
│                           │                                         │
│                           ▼                                         │
│  ┌────────────────────────────────────────────────────────┐       │
│  │ Filtered Results (Safe for backtesting)                │       │
│  │                                                         │       │
│  │ 1. Article from 2025-10-05 ✅                          │       │
│  │ 2. Article from 2025-10-06 ✅                          │       │
│  │                                                         │       │
│  │ Removed:                                               │       │
│  │ • Article from 2025-10-10 (future) ❌                  │       │
│  │ • Article with no date (missing) ⚠️                    │       │
│  └────────────────────────────────────────────────────────┘       │
│                           │                                         │
│                           ▼                                         │
│  Output:                                                            │
│  ┌────────────────────────────────────────────────────────┐       │
│  │ results: [2 articles from the past]                    │       │
│  │ metadata: {                                            │       │
│  │   totalResultsBeforeFiltering: 4                      │       │
│  │   totalResultsAfterFiltering: 2                       │       │
│  │   futureItemsFiltered: 1                              │       │
│  │   temporalIntegrityValid: false                       │       │
│  │ }                                                      │       │
│  └────────────────────────────────────────────────────────┘       │
└─────────────────────────────────────────────────────────────────────┘
                                                  │
                                                  ▼
┌─────────────────────────────────────────────────────────────────────┐
│                          TRADING AGENT                              │
│                                                                     │
│  ✅ Receives only information from the past                        │
│  ✅ Makes decision based on realistic information                  │
│  ✅ No lookahead bias                                              │
│  ✅ Valid backtest results                                         │
└─────────────────────────────────────────────────────────────────────┘
```

## Component Breakdown

### 1. temporalFilter.ts

```
┌──────────────────────────────────────────────────────────┐
│              TEMPORAL FILTER MODULE                      │
├──────────────────────────────────────────────────────────┤
│                                                          │
│  extractTimestamp(item)                                  │
│  ├─ Checks: publishTime, publishedAt, createdAt, etc.   │
│  └─ Returns: Date | null                                │
│                                                          │
│  filterByTemporalValidity(data, options)                 │
│  ├─ Input: Array of items + currentDate                 │
│  ├─ Process: Filter items by timestamp                  │
│  └─ Output: Filtered array (past items only)            │
│                                                          │
│  validateTemporalIntegrity(data, currentDate)            │
│  ├─ Input: Array of items + currentDate                 │
│  ├─ Process: Analyze temporal violations                │
│  └─ Output: Validation report with details              │
│                                                          │
│  createTemporalFilter(options)                           │
│  ├─ Input: Filter options                               │
│  └─ Output: Reusable filter function                    │
│                                                          │
│  withTemporalFiltering(fn, getCurrentDate)               │
│  ├─ Input: Async function + date provider               │
│  └─ Output: Wrapped function with auto-filtering        │
│                                                          │
└──────────────────────────────────────────────────────────┘
```

### 2. getInformation.ts

```
┌──────────────────────────────────────────────────────────┐
│           INFORMATION RETRIEVAL MODULE                   │
├──────────────────────────────────────────────────────────┤
│                                                          │
│  getInformation(params)                                  │
│  ├─ Fetch raw results from search API                   │
│  ├─ Validate temporal integrity                         │
│  ├─ Apply temporal filtering                            │
│  └─ Return filtered results + metadata                  │
│                                                          │
│  getInformationFromJina(params)                          │
│  ├─ Jina-specific API integration                       │
│  ├─ Transform results to standard format                │
│  ├─ Apply temporal filtering                            │
│  └─ Return filtered results + metadata                  │
│                                                          │
│  getInformationWithDateRange(params)                     │
│  ├─ Use API-level date filtering (preferred)            │
│  ├─ Build query with date constraints                   │
│  ├─ Apply additional temporal filtering (safety)        │
│  └─ Return filtered results + metadata                  │
│                                                          │
└──────────────────────────────────────────────────────────┘
```

## Data Flow

### Before Fix (Issue #76)

```
Search API → Raw Results → Agent
                ↓
         [Contains future info]
                ↓
         Invalid decisions
                ↓
         Lookahead bias ❌
```

### After Fix

```
Search API → Raw Results → Temporal Filter → Filtered Results → Agent
                              ↓                    ↓
                    [Detects future info]   [Only past info]
                              ↓                    ↓
                    [Logs warning]          Valid decisions
                              ↓                    ↓
                    [Removes future]        No lookahead bias ✅
```

## Filtering Logic

```
For each item in search results:
  │
  ├─ Extract timestamp
  │  ├─ Check publishTime
  │  ├─ Check publishedAt
  │  ├─ Check createdAt
  │  ├─ Check timestamp
  │  └─ Check date
  │
  ├─ If no timestamp found:
  │  └─ Exclude (if excludeMissingTimestamps: true)
  │
  ├─ If timestamp > currentDate:
  │  ├─ Log warning (if strictMode: true)
  │  └─ Exclude (future information)
  │
  └─ If timestamp <= currentDate:
     └─ Include (valid past information) ✅
```

## Integration Pattern

```
┌─────────────────────────────────────────────────────────┐
│                   YOUR APPLICATION                      │
│                                                         │
│  Backtesting Loop:                                      │
│  ┌────────────────────────────────────────────┐        │
│  │ for each tradingDay in backtestPeriod:     │        │
│  │                                             │        │
│  │   // Pass current simulation date          │        │
│  │   info = getInformation({                  │        │
│  │     query: "stock news",                   │        │
│  │     currentDate: tradingDay  ◄─────────────┼────────┤
│  │   })                                        │        │
│  │                                             │        │
│  │   // Only past information available       │        │
│  │   decision = makeDecision(info)            │        │
│  │   executeDecision(decision)                │        │
│  │                                             │        │
│  └────────────────────────────────────────────┘        │
│                                                         │
└─────────────────────────────────────────────────────────┘
```

## Validation Flow

```
┌─────────────────────────────────────────────────────────┐
│              TEMPORAL INTEGRITY VALIDATION              │
└─────────────────────────────────────────────────────────┘

Input: Search Results + Current Date
  │
  ▼
┌─────────────────────────────────────────────────────────┐
│ Analyze each item:                                      │
│                                                         │
│ Item 1: 2025-10-05 ──► Before current ──► ✅ Valid     │
│ Item 2: 2025-10-10 ──► After current  ──► ❌ Future    │
│ Item 3: 2025-10-06 ──► Same as current ─► ✅ Valid     │
│ Item 4: No date    ──► Missing        ──► ⚠️  Warning  │
└─────────────────────────────────────────────────────────┘
  │
  ▼
┌─────────────────────────────────────────────────────────┐
│ Generate Report:                                        │
│                                                         │
│ • Total items: 4                                        │
│ • Valid items: 2                                        │
│ • Future items: 1                                       │
│ • Missing timestamps: 1                                 │
│ • Temporal integrity: VIOLATED                          │
│                                                         │
│ Future item details:                                    │
│ • "AMD Surged 24%" from 2025-10-10                     │
│ • 4.0 days in the future                               │
└─────────────────────────────────────────────────────────┘
  │
  ▼
┌─────────────────────────────────────────────────────────┐
│ Actions:                                                │
│                                                         │
│ • Log warnings (if strictMode)                          │
│ • Return validation report                              │
│ • Provide filtering recommendations                     │
└─────────────────────────────────────────────────────────┘
```

## Error Prevention

```
┌─────────────────────────────────────────────────────────┐
│              MULTI-LAYER PROTECTION                     │
└─────────────────────────────────────────────────────────┘

Layer 1: API-Level Filtering (Preferred)
  ├─ Use search API's date range parameters
  └─ Prevents future data from being fetched

Layer 2: Application-Level Filtering (Required)
  ├─ Filter results by publish timestamp
  └─ Ensures no future information passes through

Layer 3: Validation & Logging (Monitoring)
  ├─ Validate temporal integrity
  ├─ Log warnings for violations
  └─ Track filtering statistics

Layer 4: Strict Mode (Development)
  ├─ Detailed logging of all filtering
  ├─ Warnings for edge cases
  └─ Helps identify data quality issues
```

## Summary

This architecture ensures:
- ✅ **No future information** reaches the trading agent
- ✅ **Automatic filtering** at multiple layers
- ✅ **Validation & logging** for monitoring
- ✅ **Flexible integration** with any search API
- ✅ **Comprehensive testing** and verification

**Result:** Valid backtesting with no lookahead bias! 🎯
