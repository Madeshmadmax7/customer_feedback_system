# QuickCart Customer Feedback Intelligence — Summary Report

**Generated**: 2026-06-13 15:52  
**Dataset**: customer_feedback_raw.csv  
**Records Processed**: 1,382  
**Cleaned Records**: 1,247  
**Quarantined Records**: 33  
**AI Quality Score**: 74.5/100  

---

## Executive Summary
This report presents key metrics and findings from customer feedback analyzed from January to March 2024. The automated pipeline cleaned the input data, engineered features, applied sentiment analysis (with sarcasm corrections), and mapped issues to key departments.

### Sentiment Distribution
- **Negative**: 862 (69.1%)
- **Neutral**: 78 (6.3%)
- **Positive**: 307 (24.6%)

### Category Distribution
- **Billing**: 219 (17.6%)
- **App Bug**: 258 (20.7%)
- **Delivery**: 375 (30.1%)
- **Staff-Support**: 158 (12.7%)
- **Other**: 237 (19.0%)

---

## Channel Performance Analysis

### App Store Review (437 records)
- **Negative Sentiment**: 311 (71.2%)
- **Primary Complaint Category**: Delivery

### React Dashboard (3 records)
- **Negative Sentiment**: 2 (66.7%)
- **Primary Complaint Category**: Other

### Support Ticket (403 records)
- **Negative Sentiment**: 276 (68.5%)
- **Primary Complaint Category**: Delivery

### Survey Comment (404 records)
- **Negative Sentiment**: 273 (67.6%)
- **Primary Complaint Category**: Delivery

---

## Advanced Priority & Escalation Metrics
- **Critical Severity Tickets**: 166
- **High Severity Tickets**: 733
- **Medium Severity Tickets**: 124
- **Low Severity Tickets**: 224
- **Flagged for Urgent Escalation**: 253
- **Rating-Sentiment Conflicts Flagged**: 22

---

## AI-Generated Business Recommendations (AI Recommendation Engine)
- **Top Identified Issue**: Delivery Delays & Rider Logistics
- **Actionable Recommendation**: Increase driver availability during peak hours and optimize routing algorithms.

---

## Key Risk Areas & Actionable Recommendations

### P0 Actions (Critical Financial & Operational Impact)
1. **Resolve Payment Double-Deduction Issues**: Billing represents 17.6% of complaints. Investigate double-debiting on card transactions and automate reversals.
2. **Improve Delivery Fulfillment**: Delivery issues account for 30.1% of complaints, primarily focusing on wrong-address deliveries and food getting cold.

### P1 Actions (UI Stability & Customer Support)
3. **Fix App Freeze/Crash Bug during Checkout**: Resolve the save button greyout bug and login failures.
4. **Train Support Representatives**: Support staff responsiveness and rude agent issues were highlighted in 158 tickets.

### P2 Actions (Strategy)
5. **Multilingual Help Center**: 39.5% of complaints show lower AI confidence or are non-English (Spanish, French, Hindi).

---

## Data Cleaning Report
The preprocessing layer isolated noise, duplicates, and invalid inputs:
- **Empty Rows Removed**: 3
- **Emoji-only Feedbacks Removed**: 3
- **Punctuation-only Feedbacks Removed**: 0
- **Test/Gibberish Removed**: 27
- **Deduplicated Rows**: 102
