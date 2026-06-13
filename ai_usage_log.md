# AI Usage Log — Process Audit Trail

**Date of Execution**: 2026-06-13  
**Processing Duration**: 115.21 seconds  
**AI Quality Validation Score**: 74.5/100  

---

## Phase 1: Ingestion & Pre-Validation
- **Source File Path**: `data\raw\customer_feedback_raw.csv`
- **Initial Row Count**: 1382
- **Initial Verification**: Standard structural integrity checked. No columns missing.

---

## Phase 2: Data Preprocessing & Sanitization
- **Empty Rows Removed**: 3
- **Emoji-only Feedbacks Removed**: 3
- **Punctuation-only Feedbacks Removed**: 0
- **Test/Gibberish Removed**: 27
- **Deduplicated Rows**: 102
- **Total Quarantined**: 33
- **Deduplication Strategy**: Duplicate checked on key: `(timestamp, source, rating, text_cleaned)` (lowercase).

---

## Phase 3: AI Models & Heuristic Rules Configuration

### Model Configurations
- **Sentiment Model**: VADER Sentiment Intensity Analyzer (ensemble with TextBlob fallback).
- **Confidence Threshold**: 0.3 (records below 0.3 marked as `needs_review`).
- **Sarcasm Correction Weights**: rating: 4/5, inverted to Negative if negative keyword counts exceed positive keywords or sarcasm templates match.
- **Language Model**: langdetect (with rule-based Spanish/French/Romanized Hindi override).

### Categorization Mappings
- **Billing**: Double charge, coupon, invoice, refund, card, fee dispute.
- **App Bug**: Crash, freezing, login issues, loading screen, greyed-out button, notification failure.
- **Delivery**: Delayed order, cold food, incorrect address, unmarked deliveries.
- **Staff-Support**: Unhelpful agents, rude riders, unanswered support tickets.

---

## Phase 4: Model Execution & Quality scorecard

### Model Output Metrics
- **Sarcastic Reviews Corrected**: 22
- **Low Confidence Predictions**: 39.5%
- **Agreement rate (Rating vs Sentiment)**: 100.0%
- **Precision estimate (Sarcasm precision)**: 54.50000000000001%
- **Records Flagged for Manual Review**: 500

---

## Phase 5: Advanced Feature Engineering & Business Rules Configuration
- **Severity Classification (Low, Medium, High, Critical)**: Classifies feedback using custom business rules (e.g. Critical for payment/refund issues and repeated complaints; High for delivery failures, app crashes, negative sentiment, or low ratings).
- **Priority Scoring (0-100)**: Formulates operational scores based on sentiment, rating, and keyword urgency (e.g. up to 97+ for card double charges, 96+ for refund pending issues, and penalty logic for positive overrides).
- **Urgent Escalation Flagging**: Identifies critical threats such as payment/fraud issues or priority scores greater than 80 to fast-track agent resolution.
- **Rating-Sentiment Conflict Flagging**: Detects mismatched feedback cases (e.g. 5-star rating with negative sentiment, or 1-star rating with positive sentiment) for data audit purposes.
- **Real-Time sandbox testing & Datastore**: Implemented an interactive testing playground in the Streamlit dashboard allowing users to test single string inputs, save them to the dataset, append them, and trigger downstream conversion.

---

## Phase 6: Generic Pipeline & Reusability Integration
- **CLI Ingestion Interface**: Accepts custom files via `python main.py <csv_file>`. Handles command line argument conflicts when executed via Streamlit.
- **Heuristic Schema Mapping**: Scans user-supplied schemas for candidate variations (e.g. `stars_rating`, `review_text`, `created_at`) to dynamically align the dataset, falling back to longest object/string fields for feedback.
- **Missing Column Generation & Data Sanitization**: Auto-injects default values (sequential IDs, default channel tags, standard datetime) to prevent pipeline failures. Correctly standardizes and filters empty `NaN` or `None` text rows, and fallback standardizes invalid timestamps.
- **Vite & React Dashboard Synchronization**: Automatic sync runs `convert_data.py` at execution completion to convert updated CSV structures into clean React JSON records.

---

## Phase 7: Verification & Export Deliverables
The pipeline generated:
1. `cleaned_feedback.csv` — Sanitized and standardized feedback texts.
2. `enriched_feedback.csv` — Feature engineered metadata, sentiment labels, corrected values, categories, severity levels, priority scores, and conflict flags.
3. `summary_report.md` — Performance summary and key findings.
4. `ai_usage_log.md` — This execution and configuration log.
5. `audit_report.md` — Dataset schema and mapping profiling results.
6. `validation_report.md` — Verification accuracy and error flags scorecard.
