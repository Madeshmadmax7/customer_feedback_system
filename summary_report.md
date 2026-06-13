# QuickCart Customer Feedback Intelligence — Summary Report

**Generated**: 2026-06-13 12:59  
**Dataset**: customer_feedback_raw.csv  
**Records Processed**: 1,834  
**Cleaned Records**: 1,697  
**Quarantined Records**: 66  
**AI Quality Score**: 78.4/100  

---

## Executive Summary
This report presents key metrics and findings from customer feedback analyzed from January to March 2024. The automated pipeline cleaned the input data, engineered features, applied sentiment analysis (with sarcasm corrections), and mapped issues to key departments.

### Sentiment Distribution
- **Negative**: 1113 (65.6%)
- **Neutral**: 98 (5.8%)
- **Positive**: 486 (28.6%)

### Category Distribution
- **Billing**: 299 (17.6%)
- **App Bug**: 293 (17.3%)
- **Delivery**: 406 (23.9%)
- **Staff-Support**: 206 (12.1%)
- **Other**: 493 (29.1%)

---

## Channel Performance Analysis

### App Store Review (620 records)
- **Negative Sentiment**: 418 (67.4%)
- **Primary Complaint Category**: Other

### React Dashboard (20 records)
- **Negative Sentiment**: 14 (70.0%)
- **Primary Complaint Category**: App Bug

### Support Ticket (537 records)
- **Negative Sentiment**: 352 (65.5%)
- **Primary Complaint Category**: Other

### Survey Comment (520 records)
- **Negative Sentiment**: 329 (63.3%)
- **Primary Complaint Category**: Other

---

## Advanced Priority & Escalation Metrics
- **Critical Severity Tickets**: 181
- **High Severity Tickets**: 972
- **Medium Severity Tickets**: 142
- **Low Severity Tickets**: 402
- **Flagged for Urgent Escalation**: 311
- **Rating-Sentiment Conflicts Flagged**: 56

---

## AI-Generated Business Recommendations (AI Recommendation Engine)
- **Top Identified Issue**: Delivery Delays & Rider Logistics
- **Actionable Recommendation**: Increase driver availability during peak hours and optimize routing algorithms.

---

## Key Risk Areas & Actionable Recommendations

### P0 Actions (Critical Financial & Operational Impact)
1. **Resolve Payment Double-Deduction Issues**: Billing represents 17.6% of complaints. Investigate double-debiting on card transactions and automate reversals.
2. **Improve Delivery Fulfillment**: Delivery issues account for 23.9% of complaints, primarily focusing on wrong-address deliveries and food getting cold.

### P1 Actions (UI Stability & Customer Support)
3. **Fix App Freeze/Crash Bug during Checkout**: Resolve the save button greyout bug and login failures.
4. **Train Support Representatives**: Support staff responsiveness and rude agent issues were highlighted in 206 tickets.

### P2 Actions (Strategy)
5. **Multilingual Help Center**: 41.6% of complaints show lower AI confidence or are non-English (Spanish, French, Hindi).

---

## Data Cleaning Report
The preprocessing layer isolated noise, duplicates, and invalid inputs:
- **Empty Rows Removed**: 25
- **Emoji-only Feedbacks Removed**: 4
- **Punctuation-only Feedbacks Removed**: 0
- **Test/Gibberish Removed**: 37
- **Deduplicated Rows**: 71
