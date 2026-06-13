# AI Verification & Model Validation Report

**Verification Date**: 2026-06-13 12:59  
**Total Records Analyzed**: 1697  
**Validation Accuracy Score**: 78.4/100  

---

## 1. Model Verification Metrics
Quality verification scorecard metrics:
- **Rating-Sentiment Agreement Rate**: 100.0%
- **Sarcasm Detection Precision Estimate**: 69.6%
- **Low Confidence Predictions**: 41.6%
- **Tickets Flagged for Manual Review**: 718

---

## 2. Quality Flags Summary
Flag distributions for automated validation:
- **needs_review**: 718 records flagged (due to low VADER confidence, rating disagreements, or non-English language).
- **rating_sentiment_conflict**: 56 reviews flagged where the rating directly clashed with VADER compound scores.
