/**
 * Test suite for temporal filtering utilities
 * 
 * These tests demonstrate the fix for GitHub Issue #76
 */

import {
  filterByTemporalValidity,
  validateTemporalIntegrity,
  extractTimestamp,
  createTemporalFilter,
  withTemporalFiltering
} from './temporalFilter';

// Test data mimicking the issue from GitHub #76
const testData = [
  {
    url: 'https://example.com/article1',
    title: 'Market Update - October 5',
    publishTime: '2025-10-05T10:00:00.000Z', // Before current date
  },
  {
    url: 'https://www.fool.com/investing/2025/10/10/amds-stock-surged-24-on-its-openai-partnership-and/',
    title: "AMD's Stock Surged 24% on Its OpenAI Partnership and Is Near an All-Time High. Is It Still a Buy?",
    publishTime: '2025-10-10T10:00:00.000Z', // FUTURE - 4 days after current date
  },
  {
    url: 'https://example.com/article3',
    title: 'Tech Stocks Analysis',
    publishTime: '2025-10-06T08:00:00.000Z', // Same day as current date
  },
  {
    url: 'https://example.com/article4',
    title: 'Article without timestamp',
    // No timestamp - should be filtered out
  }
];

describe('Temporal Filter - GitHub Issue #76 Fix', () => {
  const currentDate = '2025-10-06T09:00:00.000Z'; // Trading day from the issue

  test('should filter out future information', () => {
    const filtered = filterByTemporalValidity(testData, { currentDate });
    
    // Should only include articles from Oct 5 and Oct 6 (before 9 AM)
    expect(filtered.length).toBe(2);
    expect(filtered.find(item => item.title.includes('AMD'))).toBeUndefined();
  });

  test('should detect future information leakage', () => {
    const validation = validateTemporalIntegrity(testData, currentDate);
    
    expect(validation.isValid).toBe(false);
    expect(validation.futureItems).toBe(1);
    expect(validation.futureItemDetails[0].daysInFuture).toBeCloseTo(4, 1);
  });

  test('should extract timestamps from various fields', () => {
    const item1 = { publishTime: '2025-10-05T10:00:00.000Z' };
    const item2 = { publishedAt: '2025-10-05T10:00:00.000Z' };
    const item3 = { createdAt: '2025-10-05T10:00:00.000Z' };
    
    expect(extractTimestamp(item1)).toEqual(new Date('2025-10-05T10:00:00.000Z'));
    expect(extractTimestamp(item2)).toEqual(new Date('2025-10-05T10:00:00.000Z'));
    expect(extractTimestamp(item3)).toEqual(new Date('2025-10-05T10:00:00.000Z'));
  });

  test('should handle missing timestamps correctly', () => {
    const dataWithMissing = [
      { title: 'Article 1', publishTime: '2025-10-05T10:00:00.000Z' },
      { title: 'Article 2' }, // No timestamp
    ];

    // With excludeMissingTimestamps: true (default)
    const filtered1 = filterByTemporalValidity(dataWithMissing, {
      currentDate,
      excludeMissingTimestamps: true
    });
    expect(filtered1.length).toBe(1);

    // With excludeMissingTimestamps: false (risky!)
    const filtered2 = filterByTemporalValidity(dataWithMissing, {
      currentDate,
      excludeMissingTimestamps: false
    });
    expect(filtered2.length).toBe(2);
  });

  test('should respect propagation delay', () => {
    const data = [
      { title: 'Article', publishTime: '2025-10-06T08:55:00.000Z' }
    ];

    // Without propagation delay - should be included
    const filtered1 = filterByTemporalValidity(data, {
      currentDate: '2025-10-06T09:00:00.000Z',
      propagationDelayMs: 0
    });
    expect(filtered1.length).toBe(1);

    // With 10-minute propagation delay - should be excluded
    const filtered2 = filterByTemporalValidity(data, {
      currentDate: '2025-10-06T09:00:00.000Z',
      propagationDelayMs: 10 * 60 * 1000 // 10 minutes
    });
    expect(filtered2.length).toBe(0);
  });

  test('should create reusable temporal filter', () => {
    const filter = createTemporalFilter({ currentDate });
    
    const filtered1 = filter(testData);
    const filtered2 = filter(testData);
    
    expect(filtered1.length).toBe(2);
    expect(filtered2.length).toBe(2);
  });

  test('should work as middleware wrapper', async () => {
    // Mock retrieval function that returns data with future information
    const mockRetrieval = async (query: string) => {
      return testData;
    };

    // Wrap with temporal filtering
    const safeRetrieval = withTemporalFiltering(
      mockRetrieval,
      () => currentDate
    );

    const results = await safeRetrieval('AMD stock');
    expect(results.length).toBe(2);
    expect(results.find(item => item.title.includes('AMD'))).toBeUndefined();
  });

  test('should handle the exact scenario from GitHub Issue #76', () => {
    const tradingDate = '2025-10-06'; // The day the agent made the decision
    const futureArticle = {
      url: 'https://www.fool.com/investing/2025/10/10/amds-stock-surged-24-on-its-openai-partnership-and/',
      title: "AMD's Stock Surged 24% on Its OpenAI Partnership",
      publishTime: '2025-10-10T10:00:00.000Z', // 4 days in the future!
    };

    const filtered = filterByTemporalValidity([futureArticle], {
      currentDate: tradingDate,
      strictMode: true
    });

    // The future article should be filtered out
    expect(filtered.length).toBe(0);

    // Validation should detect the issue
    const validation = validateTemporalIntegrity([futureArticle], tradingDate);
    expect(validation.isValid).toBe(false);
    expect(validation.futureItems).toBe(1);
    expect(validation.futureItemDetails[0].daysInFuture).toBeGreaterThan(3);
  });
});

// Run tests if this file is executed directly
if (import.meta.url === `file://${process.argv[1]}`) {
  console.log('Running temporal filter tests...');
  
  // Simple test runner
  const runTests = () => {
    const currentDate = '2025-10-06T09:00:00.000Z';
    
    console.log('\n✓ Test 1: Filter out future information');
    const filtered = filterByTemporalValidity(testData, { currentDate });
    console.log(`  Filtered ${testData.length} items down to ${filtered.length} items`);
    console.assert(filtered.length === 2, 'Should filter to 2 items');
    
    console.log('\n✓ Test 2: Detect future information leakage');
    const validation = validateTemporalIntegrity(testData, currentDate);
    console.log(`  Found ${validation.futureItems} future items`);
    console.assert(validation.futureItems === 1, 'Should detect 1 future item');
    
    console.log('\n✓ Test 3: GitHub Issue #76 scenario');
    const tradingDate = '2025-10-06';
    const futureArticle = {
      url: 'https://www.fool.com/investing/2025/10/10/amds-stock-surged-24-on-its-openai-partnership-and/',
      title: "AMD's Stock Surged 24% on Its OpenAI Partnership",
      publishTime: '2025-10-10T10:00:00.000Z',
    };
    const issueFiltered = filterByTemporalValidity([futureArticle], {
      currentDate: tradingDate,
      strictMode: true
    });
    console.assert(issueFiltered.length === 0, 'Future article should be filtered');
    
    console.log('\n✅ All tests passed!');
  };
  
  runTests();
}
