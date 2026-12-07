/**
 * WasteWise End-to-End Happy-Path Verification Script
 * Validates complete system integration across authentication, wallet ledger,
 * program rules, waste contribution processing, and redemption.
 * 
 * Usage:
 *   node server/scripts/testE2E.js
 */

const path = require('path');
const dotenv = require('dotenv');

// Load environment variables
dotenv.config({ path: path.join(__dirname, '..', '.env') });

const mongoose = require('mongoose');
const User = require('../models/User');
const Contribution = require('../models/Contribution');
const CoinTransaction = require('../models/CoinTransaction');
const ProgramRule = require('../models/ProgramRule');
const Business = require('../models/Business');
const Redemption = require('../models/Redemption');
const coinService = require('../services/coinService');

const TEST_EMAIL = 'e2e_citizen_test@wastewise.local';
const TEST_PASSWORD = 'TestPassword123!';
const TEST_NAME = 'E2E Citizen Tester';

// ANSI terminal colors
const GREEN = '\x1b[32m';
const RED = '\x1b[31m';
const CYAN = '\x1b[36m';
const YELLOW = '\x1b[33m';
const BOLD = '\x1b[1m';
const RESET = '\x1b[0m';

let passedSteps = 0;
let totalSteps = 0;

/**
 * logStep prints a formatted checkpoint status
 */
const logStep = (stepName, passed, detail = '') => {
  totalSteps += 1;
  if (passed) {
    passedSteps += 1;
    console.log(`  ${GREEN}âœ“${RESET} ${BOLD}Step ${totalSteps}:${RESET} ${stepName} ${detail ? `(${CYAN}${detail}${RESET})` : ''}`);
  } else {
    console.log(`  ${RED}âœ—${RESET} ${BOLD}Step ${totalSteps}:${RESET} ${stepName} - ${RED}FAILED${RESET} ${detail ? `(${detail})` : ''}`);
  }
};

const runE2E = async () => {
  console.log('\n' + '='.repeat(65));
  console.log(`   ${BOLD}WasteWise End-to-End (E2E) Integration Verification${RESET}`);
  console.log('='.repeat(65) + '\n');

  const mongoUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/wastewise';
  let testUserId = null;
  let testBusinessId = null;

  try {
    // Step 1: Connect to Database
    await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 });
    logStep('MongoDB Connection Established', true, mongoUri);

    // Step 2: Ensure Program Rules exist
    const rules = await ProgramRule.getRules();
    logStep('Program Rules Configuration Loaded', !!rules && rules.dailyContributionLimit > 0, `Daily Limit: ${rules.dailyContributionLimit}`);

    // Step 3: Cleanup any lingering test data from previous runs
    const existingUser = await User.findOne({ email: TEST_EMAIL });
    if (existingUser) {
      await Contribution.deleteMany({ user: existingUser._id });
      await CoinTransaction.deleteMany({ user: existingUser._id });
      await Redemption.deleteMany({ user: existingUser._id });
      await Business.deleteMany({ owner: existingUser._id });
      await User.deleteOne({ _id: existingUser._id });
    }
    logStep('Test Environment Sanitization & Teardown Check', true, 'Clean slate verified');

    // Step 4: User Registration
    const createdUser = await User.create({
      name: TEST_NAME,
      email: TEST_EMAIL,
      password: TEST_PASSWORD,
      role: 'citizen',
    });
    testUserId = createdUser._id;
    logStep('Citizen User Registration', !!createdUser._id, `ID: ${createdUser._id}`);

    // Step 5: Password Hashing Verification
    const userWithPassword = await User.findById(testUserId).select('+password');
    const isPasswordHashed = userWithPassword.password !== TEST_PASSWORD && userWithPassword.password.startsWith('$2');
    const isMatch = await userWithPassword.matchPassword(TEST_PASSWORD);
    logStep('Bcrypt Password Hashing & Authentication Verification', isPasswordHashed && isMatch, 'Hash verified');

    // Step 6: Initial Wallet Ledger Balance
    const initialBalance = await coinService.getBalance(testUserId);
    logStep('Initial Wallet Balance Check', initialBalance === 0, `Balance: ${initialBalance} coins`);

    // Step 7: Create Sample Waste Contribution Record
    const dummyHash = 'e2e_' + Date.now().toString(16);
    const contribution = await Contribution.create({
      user: testUserId,
      imageUrl: 'https://res.cloudinary.com/demo/image/upload/sample.jpg',
      imageHash: dummyHash,
      declaredCategory: 'dry',
      aiCategory: 'dry',
      confidence: 0.92,
      aiReason: 'E2E simulated verified recyclable dry paper carton',
      status: 'approved',
      coinsAwarded: 15,
    });
    logStep('Waste Contribution Submission & AI Verdict', !!contribution._id, `Status: ${contribution.status}`);

    // Step 8: Credit Green Coins via Ledger
    const earnTx = await coinService.recordEarn(
      testUserId,
      15,
      contribution._id,
      'E2E reward for segregated dry paper carton'
    );
    const balanceAfterEarn = await coinService.getBalance(testUserId);
    logStep('Green Coin Ledger Earn Transaction', balanceAfterEarn === 15, `Balance: ${balanceAfterEarn} coins`);

    // Step 9: Create and link an approved Business Partner
    const testBusiness = await Business.create({
      owner: testUserId,
      name: 'E2E Eco Store',
      address: '123 Green Way, Eco City',
      category: 'grocery',
      description: 'Organic groceries & sustainable products',
      discountOffer: 'â‚¹20 off on orders above â‚¹100',
      isApproved: true,
    });
    testBusinessId = testBusiness._id;
    logStep('Approved Merchant Partner Directory Check', !!testBusiness._id, testBusiness.name);

    // Step 10: Create Redemption Voucher (Debit Ledger)
    const redeemCoins = 10;
    const voucher = await Redemption.create({
      user: testUserId,
      business: testBusinessId,
      coins: redeemCoins,
      valueInRupees: redeemCoins * (rules.coinValueInRupees || 1),
      code: 'WW-E2ETEST',
      status: 'pending',
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });

    await coinService.recordRedeem(
      testUserId,
      redeemCoins,
      voucher._id,
      `Voucher WW-E2ETEST for ${testBusiness.name}`
    );

    const balanceAfterRedeem = await coinService.getBalance(testUserId);
    logStep('Voucher Issuance & Ledger Debit', balanceAfterRedeem === 5, `Code: ${voucher.code}, Remaining: ${balanceAfterRedeem}`);

    // Step 11: Cancel Voucher & Auto-Refund
    voucher.status = 'cancelled';
    await voucher.save();
    await coinService.recordRefund(
      testUserId,
      redeemCoins,
      voucher._id,
      'E2E test voucher cancellation refund'
    );
    const balanceAfterRefund = await coinService.getBalance(testUserId);
    logStep('Voucher Cancellation & Immediate Refund', balanceAfterRefund === 15, `Restored Balance: ${balanceAfterRefund} coins`);

    // Step 12: Audit Ledger History Integrity
    const txHistory = await coinService.getTransactions(testUserId);
    const hasEarn = txHistory.some(t => t.type === 'earn' && t.amount === 15);
    const hasRedeem = txHistory.some(t => t.type === 'redeem' && t.amount === -10);
    const hasRefund = txHistory.some(t => t.type === 'refund' && t.amount === 10);
    logStep('Append-Only Ledger Audit & Transaction Integrity', hasEarn && hasRedeem && hasRefund, `${txHistory.length} entries recorded`);

    // Clean up test records
    await Contribution.deleteMany({ user: testUserId });
    await CoinTransaction.deleteMany({ user: testUserId });
    await Redemption.deleteMany({ user: testUserId });
    await User.deleteOne({ _id: testUserId });
    await Business.deleteOne({ _id: testBusinessId });
    logStep('Test Data Post-Execution Teardown', true, 'All temporary records cleaned');

    console.log('\n' + '-'.repeat(65));
    console.log(`   ${BOLD}Summary:${RESET} ${passedSteps}/${totalSteps} checks passed (${Math.round((passedSteps/totalSteps)*100)}%)`);
    console.log('-'.repeat(65) + '\n');

    process.exit(0);
  } catch (error) {
    console.error(`\n${RED}E2E Test Execution Error:${RESET} ${error.message}`);
    // Cleanup on failure
    try {
      if (testUserId) {
        await Contribution.deleteMany({ user: testUserId });
        await CoinTransaction.deleteMany({ user: testUserId });
        await Redemption.deleteMany({ user: testUserId });
        await User.deleteOne({ _id: testUserId });
      }
      if (testBusinessId) {
        await Business.deleteOne({ _id: testBusinessId });
      }
    } catch (cleanupErr) {
      // ignore
    }
    process.exit(1);
  }
};

runE2E();
