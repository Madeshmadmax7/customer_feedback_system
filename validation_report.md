# AI Verification & Model Validation Report

**Verification Date**: 2026-06-13 15:52  
**Total Records Analyzed**: 1247  
**Validation Accuracy Score**: 74.5/100  

---

## 1. Model Verification Metrics
Quality verification scorecard metrics:
- **Rating-Sentiment Agreement Rate**: 100.0%
- **Sarcasm Detection Precision Estimate**: 54.50000000000001%
- **Low Confidence Predictions**: 39.5%
- **Tickets Flagged for Manual Review**: 500

---

## 2. Quality Flags Summary
Flag distributions for automated validation:
- **needs_review**: 500 records flagged (due to low VADER confidence, rating disagreements, or non-English language).
- **rating_sentiment_conflict**: 22 reviews flagged where the rating directly clashed with VADER compound scores.

---

## 3. Category Classification Model Evaluation (NLP Upgrade)

### Summary
- **Total Records Analyzed**: 1247
- **Category Classification Agreement (Old vs New)**: 1195 / 1247 (95.83%)
- **Mean Cosine Confidence Score (NLP)**: 0.3745

### Classification Methods Breakdown
- **NLP**: 503 records (40.3%)
- **Rule-Based**: 507 records (40.7%)
- **Hybrid**: 237 records (19.0%)

### Category Distribution Comparison
| Category | Old (Rule-Based Only) | New (NLP Hybrid) |
| :--- | :---: | :---: |
| App Bug | 245 (19.6%) | 258 (20.7%) |
| Billing | 240 (19.2%) | 219 (17.6%) |
| Delivery | 340 (27.3%) | 375 (30.1%) |
| Other | 241 (19.3%) | 237 (19.0%) |
| Staff-Support | 181 (14.5%) | 158 (12.7%) |

### Category Alignment Matrix
| Old \ New | App Bug | Billing | Delivery | Other | Staff-Support |
| :--- | :---: | :---: | :---: | :---: | :---: |
| App Bug | 241 | 0 | 4 | 0 | 0 |
| Billing | 15 | 219 | 6 | 0 | 0 |
| Delivery | 0 | 0 | 340 | 0 | 0 |
| Other | 2 | 0 | 2 | 237 | 0 |
| Staff-Support | 0 | 0 | 23 | 0 | 158 |
