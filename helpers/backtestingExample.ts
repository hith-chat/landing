/**
 * Backtesting Example - Demonstrating the Fix for Issue #76
 * 
 * This file shows how to properly implement backtesting with temporal filtering
 * to prevent future information leakage.
 */

import { getInformation, type SearchResult } from './getInformation';
import { validateTemporalIntegrity } from './temporalFilter';

// Simulated trading agent
interface TradingAgent {
  portfolio: Record<string, number>;
  cash: number;
  currentDate: Date;
}

interface TradingDecision {
  action: 'buy' | 'sell' | 'hold';
  symbol: string;
  quantity: number;
  reason: string;
  informationUsed: SearchResult[];
}

/**
 * Example: Trading agent that makes decisions based on information retrieval
 * 
 * BEFORE FIX (Issue #76):
 * - Agent could retrieve future news
 * - Decisions based on impossible foreknowledge
 * - Backtest results were invalid
 * 
 * AFTER FIX:
 * - Agent only sees information from the past
 * - Realistic decision-making
 * - Valid backtest results
 */
class TradingAgentWithTemporalIntegrity {
  private portfolio: Record<string, number> = {};
  private cash: number = 100000;
  private currentDate: Date;
  private decisionLog: TradingDecision[] = [];

  constructor(startDate: Date, initialCash: number = 100000) {
    this.currentDate = startDate;
    this.cash = initialCash;
  }

  /**
   * Make a trading decision for a given symbol
   * 
   * CRITICAL: This method passes currentDate to getInformation to prevent
   * future information leakage
   */
  async makeDecision(symbol: string): Promise<TradingDecision> {
    console.log(`\n[${this.currentDate.toISOString().split('T')[0]}] Analyzing ${symbol}...`);

    // CRITICAL FIX: Pass currentDate to prevent future information leakage
    const informationResult = await getInformation({
      query: `${symbol} stock news analysis`,
      currentDate: this.currentDate,  // ✅ Current simulation date
      maxResults: 5,
      strictMode: true,
      enableTemporalValidation: true
    });

    // Log temporal integrity status
    if (!informationResult.metadata.temporalIntegrityValid) {
      console.warn(
        `⚠️  WARNING: Filtered ${informationResult.metadata.futureItemsFiltered} future articles!`
      );
      console.warn('   This would have caused lookahead bias in the backtest.');
    } else {
      console.log('✅ Temporal integrity validated: All information is from the past');
    }

    // Analyze the information (simplified)
    const decision = this.analyzeInformation(symbol, informationResult.results);
    
    // Log the decision
    this.decisionLog.push(decision);
    console.log(`   Decision: ${decision.action.toUpperCase()} ${decision.quantity} shares`);
    console.log(`   Reason: ${decision.reason}`);

    return decision;
  }

  /**
   * Analyze information and make a trading decision
   */
  private analyzeInformation(symbol: string, information: SearchResult[]): TradingDecision {
    // Simple sentiment analysis (in production, use proper NLP)
    const positiveKeywords = ['surge', 'partnership', 'growth', 'profit', 'bullish', 'upgrade'];
    const negativeKeywords = ['decline', 'loss', 'bearish', 'downgrade', 'risk'];

    let sentiment = 0;
    for (const article of information) {
      const text = `${article.title} ${article.description}`.toLowerCase();
      
      for (const keyword of positiveKeywords) {
        if (text.includes(keyword)) sentiment++;
      }
      for (const keyword of negativeKeywords) {
        if (text.includes(keyword)) sentiment--;
      }
    }

    // Make decision based on sentiment
    if (sentiment > 2 && this.cash >= 10000) {
      return {
        action: 'buy',
        symbol,
        quantity: 10,
        reason: `Positive sentiment (score: ${sentiment}) from ${information.length} articles`,
        informationUsed: information
      };
    } else if (sentiment < -2 && (this.portfolio[symbol] || 0) > 0) {
      return {
        action: 'sell',
        symbol,
        quantity: this.portfolio[symbol] || 0,
        reason: `Negative sentiment (score: ${sentiment}) from ${information.length} articles`,
        informationUsed: information
      };
    } else {
      return {
        action: 'hold',
        symbol,
        quantity: 0,
        reason: `Neutral sentiment (score: ${sentiment}) from ${information.length} articles`,
        informationUsed: information
      };
    }
  }

  /**
   * Execute a trading decision
   */
  executeDecision(decision: TradingDecision, price: number): void {
    if (decision.action === 'buy') {
      const cost = decision.quantity * price;
      if (this.cash >= cost) {
        this.portfolio[decision.symbol] = (this.portfolio[decision.symbol] || 0) + decision.quantity;
        this.cash -= cost;
        console.log(`   ✅ Bought ${decision.quantity} shares at $${price}`);
      }
    } else if (decision.action === 'sell') {
      const revenue = decision.quantity * price;
      this.portfolio[decision.symbol] = (this.portfolio[decision.symbol] || 0) - decision.quantity;
      this.cash += revenue;
      console.log(`   ✅ Sold ${decision.quantity} shares at $${price}`);
    }
  }

  /**
   * Advance to the next trading day
   */
  advanceDay(): void {
    this.currentDate = new Date(this.currentDate.getTime() + 24 * 60 * 60 * 1000);
  }

  /**
   * Get current portfolio value
   */
  getPortfolioValue(prices: Record<string, number>): number {
    let value = this.cash;
    for (const [symbol, quantity] of Object.entries(this.portfolio)) {
      value += quantity * (prices[symbol] || 0);
    }
    return value;
  }

  /**
   * Get decision log
   */
  getDecisionLog(): TradingDecision[] {
    return this.decisionLog;
  }
}

/**
 * Run a backtest with proper temporal filtering
 */
export async function runBacktest(
  startDate: Date,
  endDate: Date,
  symbols: string[]
): Promise<void> {
  console.log('='.repeat(80));
  console.log('BACKTESTING WITH TEMPORAL INTEGRITY (Fix for Issue #76)');
  console.log('='.repeat(80));
  console.log(`Start Date: ${startDate.toISOString().split('T')[0]}`);
  console.log(`End Date: ${endDate.toISOString().split('T')[0]}`);
  console.log(`Symbols: ${symbols.join(', ')}`);
  console.log('='.repeat(80));

  const agent = new TradingAgentWithTemporalIntegrity(startDate);

  // Simulate trading days
  let currentDate = new Date(startDate);
  while (currentDate <= endDate) {
    // Skip weekends (simplified)
    const dayOfWeek = currentDate.getDay();
    if (dayOfWeek !== 0 && dayOfWeek !== 6) {
      for (const symbol of symbols) {
        await agent.makeDecision(symbol);
        
        // Simulate price (in production, use historical data)
        const mockPrice = 100 + Math.random() * 50;
        const decision = agent.getDecisionLog()[agent.getDecisionLog().length - 1];
        agent.executeDecision(decision, mockPrice);
      }
    }

    agent.advanceDay();
    currentDate = new Date(currentDate.getTime() + 24 * 60 * 60 * 1000);
  }

  // Print results
  console.log('\n' + '='.repeat(80));
  console.log('BACKTEST RESULTS');
  console.log('='.repeat(80));
  
  const mockPrices: Record<string, number> = {};
  symbols.forEach(s => mockPrices[s] = 100 + Math.random() * 50);
  
  const finalValue = agent.getPortfolioValue(mockPrices);
  const initialValue = 100000;
  const returnPct = ((finalValue - initialValue) / initialValue * 100).toFixed(2);
  
  console.log(`Initial Capital: $${initialValue.toLocaleString()}`);
  console.log(`Final Value: $${finalValue.toLocaleString()}`);
  console.log(`Return: ${returnPct}%`);
  console.log(`Total Decisions: ${agent.getDecisionLog().length}`);
  console.log('='.repeat(80));
}

/**
 * Demonstrate the issue from GitHub #76
 */
export async function demonstrateIssue76(): Promise<void> {
  console.log('\n' + '='.repeat(80));
  console.log('DEMONSTRATING GITHUB ISSUE #76');
  console.log('='.repeat(80));

  const tradingDate = new Date('2025-10-06');
  
  // Simulate the exact scenario from the issue
  const mockSearchResults = [
    {
      url: 'https://example.com/article1',
      title: 'AMD Market Analysis - October 5',
      description: 'Analysis of AMD stock performance',
      publishTime: '2025-10-05T10:00:00.000Z',
    },
    {
      url: 'https://www.fool.com/investing/2025/10/10/amds-stock-surged-24-on-its-openai-partnership-and/',
      title: "AMD's Stock Surged 24% on Its OpenAI Partnership and Is Near an All-Time High",
      description: 'AMD has played second fiddle to Nvidia throughout the AI arms race.',
      publishTime: '2025-10-10T10:00:00.000Z', // 4 DAYS IN THE FUTURE!
    }
  ];

  console.log(`\nTrading Date: ${tradingDate.toISOString().split('T')[0]}`);
  console.log('\nSearch Results Retrieved:');
  mockSearchResults.forEach((result, i) => {
    const publishDate = new Date(result.publishTime);
    const daysFromTrading = (publishDate.getTime() - tradingDate.getTime()) / (1000 * 60 * 60 * 24);
    console.log(`\n${i + 1}. ${result.title}`);
    console.log(`   Published: ${result.publishTime}`);
    console.log(`   Days from trading date: ${daysFromTrading > 0 ? '+' : ''}${daysFromTrading.toFixed(1)}`);
  });

  // Validate temporal integrity
  console.log('\n' + '-'.repeat(80));
  console.log('TEMPORAL INTEGRITY VALIDATION:');
  console.log('-'.repeat(80));
  
  const validation = validateTemporalIntegrity(mockSearchResults, tradingDate);
  
  if (!validation.isValid) {
    console.log('❌ TEMPORAL INTEGRITY VIOLATION DETECTED!');
    console.log(`   Total items: ${validation.totalItems}`);
    console.log(`   Valid items: ${validation.validItems}`);
    console.log(`   Future items: ${validation.futureItems}`);
    console.log('\n   Future items details:');
    validation.futureItemDetails.forEach(detail => {
      console.log(`   - "${detail.item.title}"`);
      console.log(`     Published: ${detail.timestamp.toISOString()}`);
      console.log(`     Days in future: ${detail.daysInFuture}`);
    });
  } else {
    console.log('✅ All items are from the past - temporal integrity maintained');
  }

  console.log('\n' + '='.repeat(80));
  console.log('CONCLUSION:');
  console.log('='.repeat(80));
  console.log('The fix successfully detects and filters future information,');
  console.log('preventing lookahead bias in backtesting.');
  console.log('='.repeat(80));
}

// Example usage
if (import.meta.url === `file://${process.argv[1]}`) {
  // Demonstrate the issue
  demonstrateIssue76().catch(console.error);
  
  // Run a sample backtest
  // const startDate = new Date('2025-10-01');
  // const endDate = new Date('2025-10-10');
  // runBacktest(startDate, endDate, ['AMD', 'NVDA', 'MSFT']).catch(console.error);
}
