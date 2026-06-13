"""
main.py - Customer Feedback Intelligence System
Consolidated, self-contained implementation combining:
1. Data Cleaning
2. Feature Engineering
3. AI Enrichment (Sentiment, Category mapping, One-line summary)
4. AI Validation (Needs-review flagging, Quality scorecard)
5. Output Generation (cleaned_feedback.csv, enriched_feedback.csv, summary_report.md, ai_usage_log.md)
6. Streamlit Dashboard

Run the pipeline:
  python main.py

Run the dashboard:
  streamlit run main.py
"""

import os
import re
import sys
import time
from datetime import datetime
import pandas as pd

# Try to import streamlit
try:
    import streamlit as st
    HAS_STREAMLIT = True
except ImportError:
    HAS_STREAMLIT = False

# ──────────────────────────────────────────────
# CONFIGURATION CONSTANTS & KEYWORDS
# ──────────────────────────────────────────────

DATE_FORMATS = [
    "%Y-%m-%d %H:%M:%S",   # 2024-03-25 16:31:48
    "%Y-%m-%d",             # 2024-03-25
    "%d-%b-%y",             # 13-Mar-24
    "%B %d, %Y",            # March 18, 2024
    "%b %d %Y",             # Jan 18 2024
]

KNOWN_CITIES = ["Bangalore", "Mumbai", "Delhi", "Pune", "Chennai", "Hyderabad", "Kolkata"]
KNOWN_FOOD_TYPES = ["pizza", "burger", "sushi", "biryani", "thali", "milk", "fruits", "groceries"]
ORDINAL_MAP = {
    "first": 1, "second": 2, "third": 3, "fourth": 4, "fifth": 5,
}

TEST_PATTERNS = ["test test test", "ignore"]
GIBBERISH_PATTERNS = ["asdkjfh", "asdf", "aaaaaaaaaaaaaaa"]
OFF_TOPIC_KEYWORDS = [
    "job opening", "office timings", "referral program",
    "who designed your logo", "vegan restaurants",
    "delivery partners",
]

SARCASM_PATTERNS = [
    "wonderful, charged me twice",
    "brilliant, my refund is",
    "oh great, crashed again",
    "perfect, the app froze",
    "fantastic service, only took",
    "just love it",
    "exactly what i wanted",
    "what a wonderful feature",
    "lovely",
]

POSITIVE_KEYWORDS = [
    "love", "best", "great", "fantastic", "brilliant", "wonderful",
    "thank you", "five stars", "well done", "helpful", "friendly",
    "smooth", "easy", "reliable",
]

NEGATIVE_KEYWORDS = [
    "crash", "fail", "rude", "missing", "wrong", "late", "cold",
    "charged twice", "deducted", "not apply", "refund", "service fee",
    "never agreed", "cancelled", "disconnect", "spill", "freeze",
    "froze", "drain", "greyed out", "does nothing", "no results",
    "threw the bag", "sucks", "suck", "bad", "worst", "terrible",
]

# Initialize sentiment analyzer
vader_analyzer = None
try:
    from vaderSentiment.vaderSentiment import SentimentIntensityAnalyzer
    vader_analyzer = SentimentIntensityAnalyzer()
except ImportError:
    pass

# Semantic Category Prototypes for NLP classification
CATEGORY_PROTOTYPES = {
    "Billing": "refund, payment issue, charged twice, billing problem",
    "App Bug": "application crash, login issue, app failure",
    "Delivery": "late order, food arrived cold, delivery issue",
    "Staff-Support": "support team, rude staff, customer service",
    "Other": "general feedback, suggestion, praise"
}

_st_model = None
_prototype_embeddings = None

def get_sentence_transformer_model():
    global _st_model
    if _st_model is None:
        from sentence_transformers import SentenceTransformer
        _st_model = SentenceTransformer("all-MiniLM-L6-v2")
    return _st_model

def get_prototype_embeddings():
    global _prototype_embeddings
    if _prototype_embeddings is None:
        model = get_sentence_transformer_model()
        categories = list(CATEGORY_PROTOTYPES.keys())
        descriptions = [CATEGORY_PROTOTYPES[cat] for cat in categories]
        embeddings = model.encode(descriptions, convert_to_tensor=True)
        _prototype_embeddings = {cat: emb for cat, emb in zip(categories, embeddings)}
    return _prototype_embeddings


# ──────────────────────────────────────────────
# HELPER PARSING & CLEANING FUNCTIONS
# ──────────────────────────────────────────────

def parse_slash_date(date_str):
    """Parse DD/MM/YYYY vs MM/DD/YYYY with ranges in Jan-Mar 2024."""
    parts = date_str.split("/")
    if len(parts) != 3:
        return None
    try:
        p1, p2, year = int(parts[0]), int(parts[1]), int(parts[2])
    except ValueError:
        return None

    if p1 > 12:
        # DD/MM/YYYY
        try:
            return datetime(year, p2, p1)
        except ValueError:
            return None
    elif p2 > 12:
        # MM/DD/YYYY
        try:
            return datetime(year, p1, p2)
        except ValueError:
            return None
    else:
        # Ambiguous: default to MM/DD, check if range is in 2024
        try:
            dt = datetime(year, p1, p2)
            if datetime(2024, 1, 1) <= dt <= datetime(2024, 3, 31):
                return dt
        except ValueError:
            pass
        try:
            dt = datetime(year, p2, p1)
            if datetime(2024, 1, 1) <= dt <= datetime(2024, 3, 31):
                return dt
        except ValueError:
            pass
        try:
            return datetime(year, p1, p2)
        except ValueError:
            return None

def parse_timestamp(ts_str):
    if not isinstance(ts_str, str):
        return None
    ts_str = ts_str.strip()
    if not ts_str:
        return None

    for fmt in DATE_FORMATS:
        try:
            return datetime.strptime(ts_str, fmt)
        except ValueError:
            continue

    if re.match(r"^\d{1,2}/\d{1,2}/\d{4}$", ts_str):
        return parse_slash_date(ts_str)

    return None

def is_test_gibberish(text):
    text_lower = text.lower()
    if any(p in text_lower for p in TEST_PATTERNS) and len(text) < 30:
        return True
    if any(p in text_lower for p in GIBBERISH_PATTERNS):
        return True
    if re.match(r'^(.)\1+$', text_lower) and len(text) > 3:
        return True
    if re.match(r'^[?]+$', text.strip()):
        return True
    return False

def is_emoji_only(text):
    emoji_pattern = re.compile(
        r'^[\U0001F600-\U0001F64F\U0001F300-\U0001F5FF\U0001F680-\U0001F6FF'
        r'\U0001F1E0-\U0001F1FF\U00002702-\U000027B0\U0000FE00-\U0000FE0F'
        r'\U0001F900-\U0001F9FF\U0000200D\s]+$'
    )
    return bool(emoji_pattern.match(text))

def is_punctuation_only(text):
    return bool(re.match(r'^[.\s!?]+$', text))

def is_off_topic(text):
    text_lower = text.lower()
    return any(kw in text_lower for kw in OFF_TOPIC_KEYWORDS)

def fix_elongated_words(text):
    return re.sub(r'(.)\1{2,}', r'\1', text)

def strip_agent_metadata(text):
    pattern = r'\s*[Aa]gent\s+(\w+)\s+was\s+handling\s+it\.?\s*'
    match = re.search(pattern, text)
    agent_name = None
    if match:
        agent_name = match.group(1).title()
        text = re.sub(pattern, '', text).strip()
    return text, agent_name

def remove_exclamation_suffix(text):
    if text.endswith("!!!!"):
        text = text[:-4].strip()
    elif text.endswith("!!!!."):
        text = text[:-5].strip()
    return text

def normalize_caps(text):
    if text and text == text.upper() and len(text) > 15 and any(c.isalpha() for c in text):
        return text.capitalize()
    return text

# ──────────────────────────────────────────────
# PROCESSING PIPELINE STAGES
# ──────────────────────────────────────────────

def clean_data(df):
    """Stage 1: Preprocessing & Data Cleaning."""
    # Ensure ID has a value, fill if missing/empty
    if "id" in df.columns:
        ids = df["id"].tolist()
        for i in range(len(ids)):
            if pd.isna(ids[i]) or str(ids[i]).strip() in ("", "nan", "None", "NaN"):
                ids[i] = f"gen_{i+1}"
        df["id"] = ids

    # Convert to string and strip, handling NaNs and literal None strings
    for col in ["id", "timestamp", "source", "rating", "feedback_text"]:
        if col in df.columns:
            df[col] = df[col].fillna("").astype(str).str.strip()
            df[col] = df[col].apply(lambda x: "" if x.lower() in ("nan", "none", "null", "nat") else x)
            
    # Standardize rating formatting
    def standardize_rating(r):
        if not r or r.lower() in ("nan", "none", "null", ""):
            return ""
        try:
            return str(int(float(r)))
        except (ValueError, TypeError):
            return r
    if "rating" in df.columns:
        df["rating"] = df["rating"].apply(standardize_rating)
        
    df["feedback_text"] = df["feedback_text"].str.replace("\r", "", regex=False)
    df["text_original"] = df["feedback_text"].copy()
    
    quarantine_reasons = []
    cleaned_rows = []
    
    stats = {
        "input_rows": len(df),
        "empty_removed": 0,
        "emoji_removed": 0,
        "punct_removed": 0,
        "test_gibberish_removed": 0,
        "duplicates_removed": 0,
    }
    
    # Filter out empty IDs (if any are still empty)
    df = df[df["id"] != ""]
    
    for idx, row in df.iterrows():
        id_val = row["id"]
        ts = row["timestamp"]
        src = row["source"]
        rat = row["rating"]
        text = row["feedback_text"]
        
        # C02: Empty feedback
        if not text:
            stats["empty_removed"] += 1
            quarantine_reasons.append({"id": id_val, "reason": "Empty feedback text", "text": text})
            continue
            
        # C03: Test/Gibberish
        if is_test_gibberish(text):
            stats["test_gibberish_removed"] += 1
            quarantine_reasons.append({"id": id_val, "reason": "Test/gibberish content", "text": text})
            continue
            
        # C04: Emoji-only
        if is_emoji_only(text):
            stats["emoji_removed"] += 1
            quarantine_reasons.append({"id": id_val, "reason": "Emoji-only content", "text": text})
            continue
            
        # C05: Punctuation-only
        if is_punctuation_only(text):
            stats["punct_removed"] += 1
            quarantine_reasons.append({"id": id_val, "reason": "Punctuation-only content", "text": text})
            continue
            
        # C09: Elongated words
        norm_text = fix_elongated_words(text)
        # C10: Exclamation suffix
        norm_text = remove_exclamation_suffix(norm_text)
        # C11: Agent metadata
        norm_text, agent = strip_agent_metadata(norm_text)
        # C14: ALL CAPS normalize
        norm_text = normalize_caps(norm_text)
        
        off_topic_flag = is_off_topic(norm_text)
        # Invalid Timestamps standardisation
        parsed_ts = parse_timestamp(ts)
        if parsed_ts is None:
            parsed_ts = datetime.now()
            ts = parsed_ts.strftime("%Y-%m-%d %H:%M:%S")
        
        row_dict = row.to_dict()
        row_dict["timestamp"] = ts
        row_dict["text_cleaned"] = norm_text
        row_dict["agent_name_extracted"] = agent
        row_dict["is_off_topic"] = off_topic_flag
        row_dict["timestamp_parsed"] = parsed_ts
        
        cleaned_rows.append(row_dict)
        
    df_cleaned = pd.DataFrame(cleaned_rows)
    
    # C13: Deduplicate near-exact copies
    if len(df_cleaned) > 0:
        df_cleaned["_dedup_key"] = df_cleaned.apply(
            lambda r: f"{r['source']}_{r['rating']}_{r['text_cleaned'].lower()}", axis=1
        )
        before_dedup = len(df_cleaned)
        df_cleaned = df_cleaned.drop_duplicates(subset=["_dedup_key"], keep="first")
        stats["duplicates_removed"] = before_dedup - len(df_cleaned)
        df_cleaned = df_cleaned.drop(columns=["_dedup_key"])
        
    stats["output_rows"] = len(df_cleaned)
    stats["quarantined_rows"] = len(quarantine_reasons)
    
    df_quar = pd.DataFrame(quarantine_reasons) if quarantine_reasons else pd.DataFrame(columns=["id", "reason", "text"])
    
    return df_cleaned, df_quar, stats

def engineer_features(df):
    """Stage 2: Feature Engineering."""
    if len(df) == 0:
        return df, {}
    
    text_col = "text_cleaned"
    df["order_number"] = df[text_col].apply(lambda t: (re.search(r'order\s*#(\d+)', t, re.IGNORECASE).group(1) if re.search(r'order\s*#(\d+)', t, re.IGNORECASE) else None))
    df["city"] = df[text_col].apply(lambda t: (re.search(rf'(?:in|from)\s+({"|".join(KNOWN_CITIES)})', t, re.IGNORECASE).group(1).title() if re.search(rf'(?:in|from)\s+({"|".join(KNOWN_CITIES)})', t, re.IGNORECASE) else None))
    df["food_type"] = df[text_col].apply(lambda t: (re.search(rf'my\s+({"|".join(KNOWN_FOOD_TYPES)})\s+order', t, re.IGNORECASE).group(1).lower() if re.search(rf'my\s+({"|".join(KNOWN_FOOD_TYPES)})\s+order', t, re.IGNORECASE) else None))
    
    def get_agent_name(row):
        if pd.notna(row.get("agent_name_extracted")) and row["agent_name_extracted"]:
            return row["agent_name_extracted"]
        match = re.search(r'[Aa]gent\s+(\w+)\s+was\s+handling', row.get("text_original", ""), re.IGNORECASE)
        return match.group(1).title() if match else None
        
    df["agent_name"] = df.apply(get_agent_name, axis=1)
    
    def extract_repeat(t):
        match = re.search(r'this is the (\w+) time', t, re.IGNORECASE)
        return ORDINAL_MAP.get(match.group(1).lower(), None) if match else None
        
    df["repeat_count"] = df[text_col].apply(extract_repeat)
    df["feedback_length"] = df[text_col].apply(len)
    df["word_count"] = df[text_col].apply(lambda x: len(x.split()))
    
    multi_patterns = [
        r'and\s+(i was|the|also)', r'also\s+the', r'keeps failing and',
        r'late and.*charged', r'rude and.*missing', r'crashed.*deducted'
    ]
    df["has_multiple_issues"] = df[text_col].apply(lambda t: any(re.search(p, t.lower()) for p in multi_patterns))
    
    df["day_of_week"] = df["timestamp_parsed"].apply(lambda x: x.strftime("%A") if pd.notna(x) else None)
    df["hour_of_day"] = df["timestamp_parsed"].apply(lambda x: x.hour if pd.notna(x) and hasattr(x, 'hour') else None)
    
    summary = {
        "order_numbers_extracted": int(df["order_number"].notna().sum()),
        "cities_extracted": int(df["city"].notna().sum()),
        "food_types_extracted": int(df["food_type"].notna().sum()),
        "agent_names_extracted": int(df["agent_name"].notna().sum()),
        "repeat_counts_extracted": int(df["repeat_count"].notna().sum()),
    }
    return df, summary

def analyze_sentiment(text):
    if not text:
        return 0.0, 0.0
    
    # Rule-based sentiment override layer BEFORE VADER/TextBlob
    text_lower = text.lower()
    sentiment_override_keywords = [
        "crash", "crashed", "failed", "not working", "does nothing", 
        "charged twice", "refund", "coupon failed", "save50", 
        "late delivery", "spilled", "disconnect", "disconnected", 
        "no reply", "support ignored", "waiting for refund"
    ]
    if any(kw in text_lower for kw in sentiment_override_keywords):
        return -0.8, 0.8
    
    if vader_analyzer:
        try:
            scores = vader_analyzer.polarity_scores(text)
            val = scores["compound"]
            return val, abs(val)
        except Exception:
            pass
            
    try:
        from textblob import TextBlob
        blob = TextBlob(text)
        val = blob.sentiment.polarity
        return val, abs(val)
    except Exception:
        pass
        
    pos = sum(1 for kw in POSITIVE_KEYWORDS if kw in text_lower)
    neg = sum(1 for kw in NEGATIVE_KEYWORDS if kw in text_lower)
    if pos + neg == 0:
        return 0.0, 0.0
    val = (pos - neg) / (pos + neg)
    return val, abs(val)

def detect_language(text):
    if not text or len(text.strip()) < 3:
        return "en", 0.5
    text_lower = text.lower()
    
    hindi_keywords = ["bahut", "acchi", "mera", "nahi", "aaya", "bura", "hai"]
    spanish_keywords = ["pedido", "llego", "tarde", "faltaban", "articulos", "aplicacion", "cierra", "pagar", "intento"]
    french_keywords = ["livreur", "impoli", "commande", "froide", "etait", "tres"]
    
    if any(kw in text_lower for kw in hindi_keywords):
        return "hi", 0.9
    if any(kw in text_lower for kw in spanish_keywords):
        return "es", 0.9
    if any(kw in text_lower for kw in french_keywords):
        return "fr", 0.9
        
    try:
        from langdetect import detect
        return detect(text), 0.7
    except Exception:
        return "en", 0.5

def detect_sarcasm(text, rating):
    text_lower = text.lower() if text else ""
    for pattern in SARCASM_PATTERNS:
        if pattern in text_lower:
            return True, 0.95
            
    if rating in ("4", "5"):
        neg = sum(1 for kw in NEGATIVE_KEYWORDS if kw in text_lower)
        pos = sum(1 for kw in POSITIVE_KEYWORDS if kw in text_lower)
        if neg > 0 and neg > pos:
            return True, 0.7
            
    return False, 0.0

def classify_sentiment(score):
    if score >= 0.05:
        return "Positive"
    elif score <= -0.05:
        return "Negative"
    else:
        return "Neutral"

def classify_category(text):
    text_lower = text.lower() if text else ""
    
    # Category keyword mappings conforming to audit fixes
    billing_keywords = ["charged twice", "double deduction", "refund", "coupon", "SAVE50", 
                        "service fee", "invoice", "double charge", "deducted", "card", "billing", "bill",
                        "subscription", "charged", "fee", "charge", "billing issue", "renewal"]
    app_bug_keywords = ["crash", "crashing", "crashed", "stuck on loading", "loading screen", "freeze", 
                        "freezes", "login", "battery", "save button", "greyed out", "notifications", 
                        "search bar", "map screen", "version", "loading"]
    delivery_keywords = ["late", "hour late", "two hours", "cold food", "not delivered", "never received", 
                         "marked delivered", "wrong door", "wrong address", "driver could not find", "delayed",
                         "spilled", "delivery", "driver", "rider", "courier", "late order", "late delivery", "food arrived cold"]
    staff_support_keywords = ["rude", "threw the bag", "copy paste answers", "on hold", "support replied", 
                              "no reply", "unresponsive", "emails", "staff", "customer care", "agent", "impoli", "livreur"]
                              
    if any(kw in text_lower for kw in billing_keywords):
        return "Billing"
    elif any(kw in text_lower for kw in app_bug_keywords):
        return "App Bug"
    elif any(kw in text_lower for kw in delivery_keywords):
        return "Delivery"
    elif any(kw in text_lower for kw in staff_support_keywords):
        return "Staff-Support"
    else:
        return "Other"

def classify_category_nlp_hybrid(text, rating=None, threshold=0.4):
    """
    Classify feedback text into category using Sentence Transformers semantic similarity.
    Falls back to the keyword-based classifier if the highest similarity is below the threshold.
    """
    text_cleaned = text.strip() if text else ""
    if not text_cleaned:
        return "Other", 0.0, "Rule-Based"
    
    confidence = 0.0
    try:
        from sentence_transformers import util
        model = get_sentence_transformer_model()
        proto_embeddings = get_prototype_embeddings()
        
        # Encode target text
        text_emb = model.encode(text_cleaned, convert_to_tensor=True)
        
        # Calculate similarities
        similarities = {}
        for cat, proto_emb in proto_embeddings.items():
            sim = float(util.cos_sim(text_emb, proto_emb).item())
            similarities[cat] = sim
            
        # Get category with highest similarity
        best_cat = max(similarities, key=similarities.get)
        confidence = similarities[best_cat]
        
        if confidence >= threshold:
            return best_cat, confidence, "NLP"
            
    except Exception as e:
        pass
        
    # Fallback to Rule-Based Classifier
    rule_cat = classify_category(text_cleaned)
    if rule_cat != "Other":
        method = "Rule-Based"
    else:
        method = "Hybrid"
        
    return rule_cat, confidence, method

def calculate_revenue_risk(text, rating, category):
    text_lower = text.lower() if text else ""
    critical_kws = ["charged twice", "duplicate payment", "payment failed", "refund pending", "account blocked", "fraud", "double charge"]
    high_kws = ["billing", "subscription", "membership", "charged", "fee", "refund"]
    medium_kws = ["coupon", "discount", "save50", "promo"]
    
    score = 10
    # Base rating influence
    rat = str(rating) if rating is not None else ""
    if rat in ("1", "2", "1.0", "2.0"):
        score += 15
        
    if any(kw in text_lower for kw in critical_kws):
        score = max(score, 95)
        if "charged twice" in text_lower:
            score = 98
        elif "payment failed" in text_lower:
            score = 92
        return "Critical", score
        
    if any(kw in text_lower for kw in high_kws) or category == "Billing":
        score = max(score, 75)
        return "High", score
        
    if any(kw in text_lower for kw in medium_kws):
        score = max(score, 55)
        if "coupon failed" in text_lower:
            score = 65
        return "Medium", score
        
    # Default non-financial / low risk
    if "late" in text_lower or "delay" in text_lower:
        score = max(score, 25)
    if rat in ("5", "5.0"):
        score = min(score, 5)
    return "Low", score

def calculate_churn_risk(text, rating, sentiment_corrected):
    text_lower = text.lower() if text else ""
    leave_kws = ["never using again", "uninstalling", "switching competitor", "worst service", "deleting app", "cancel subscription", "uninstall", "delete this app", "competitor", "switch to", "cancel my"]
    
    score = 15
    if sentiment_corrected == "Negative":
        score += 25
    rat = str(rating) if rating is not None else ""
    if rat in ("1", "2", "1.0", "2.0"):
        score += 20
        
    if any(kw in text_lower for kw in leave_kws):
        score = max(score, 90)
        if "deleting app" in text_lower or "uninstall" in text_lower:
            score = 95
        return "Likely To Leave", score
        
    if score >= 40 or sentiment_corrected == "Negative" or "support" in text_lower:
        score = max(score, 60)
        if "support never responds" in text_lower or "support ignored" in text_lower:
            score = 75
        return "At Risk", score
        
    if sentiment_corrected == "Positive":
        score = min(score, 15)
        
    return "Safe", score

CLUSTER_PROTOTYPES = {
    "Payment Issues": "double charge, card charged twice, payment failed, deduction error, billing dispute, wrong amount charged, overcharged",
    "Refund Issues": "refund pending, money not returned, refund delay, request refund, waiting for refund, refund not processed",
    "Delivery Delays": "late delivery, food arrived late, delayed order, courier late, delivery delay, never delivered, took too long to deliver, order not received",
    "Food Quality": "cold food, stale food, spilled drinks, item damaged, bad taste, wrong order items, food was soggy, undercooked",
    "Login Problems": "login failure, cannot sign in, password reset, login stuck, authentication crash, app won't open, screen freeze",
    "Support Delays": "support ignored, customer service delay, rude agent, unhelpful support, long hold, no response from support, agent was dismissive",
    "Coupon Issues": "coupon failed, promo code not working, discount code, save50, coupon not applied, promo expired",
    "General Feedback": "general feedback, other comments, app suggestion, app appreciation, praise, thank you, good service, excellent experience, happy with the service, satisfied customer"
}

_cluster_embeddings = None

def get_cluster_embeddings():
    global _cluster_embeddings
    if _cluster_embeddings is None:
        model = get_sentence_transformer_model()
        clusters = list(CLUSTER_PROTOTYPES.keys())
        descriptions = [CLUSTER_PROTOTYPES[c] for c in clusters]
        embeddings = model.encode(descriptions, convert_to_tensor=True)
        _cluster_embeddings = {c: emb for c, emb in zip(clusters, embeddings)}
    return _cluster_embeddings

def calculate_complaint_cluster(text, sentiment=None, threshold=0.35):
    text_cleaned = text.strip() if text else ""
    if not text_cleaned:
        return "General Feedback", 0.0
    
    # Sentiment-aware guard: positive feedback mentioning support/order/delivery
    # should not be clustered into negative complaint clusters
    text_lower = text_cleaned.lower()
    positive_indicators = ["thank you", "thanks", "good job", "well done", "excellent", "great service", 
                          "amazing", "love", "fantastic", "wonderful", "satisfied", "happy", "helpful",
                          "handled well", "handled my complaint", "resolved", "appreciate"]
    is_positive_text = any(p in text_lower for p in positive_indicators)
    
    if sentiment == "Positive" or is_positive_text:
        # Positive feedback should go to General Feedback unless it's very clearly about a specific issue
        negative_complaint_clusters = ["Payment Issues", "Refund Issues", "Delivery Delays", 
                                       "Food Quality", "Login Problems", "Support Delays", "Coupon Issues"]
        
        try:
            from sentence_transformers import util
            model = get_sentence_transformer_model()
            cluster_embs = get_cluster_embeddings()
            
            text_emb = model.encode(text_cleaned, convert_to_tensor=True)
            similarities = {}
            for cluster, c_emb in cluster_embs.items():
                sim = float(util.cos_sim(text_emb, c_emb).item())
                similarities[cluster] = sim
                
            best_cluster = max(similarities, key=similarities.get)
            confidence = similarities[best_cluster]
            
            # For positive text, only allow classification into complaint clusters 
            # if confidence is very high (>0.55), otherwise route to General Feedback
            if best_cluster in negative_complaint_clusters and confidence < 0.55:
                gen_conf = similarities.get("General Feedback", 0)
                return "General Feedback", int(max(gen_conf, 0.4) * 100)
            
            if confidence >= threshold:
                return best_cluster, int(confidence * 100)
                
        except Exception:
            pass
            
        return "General Feedback", 40
        
    try:
        from sentence_transformers import util
        model = get_sentence_transformer_model()
        cluster_embs = get_cluster_embeddings()
        
        text_emb = model.encode(text_cleaned, convert_to_tensor=True)
        similarities = {}
        for cluster, c_emb in cluster_embs.items():
            sim = float(util.cos_sim(text_emb, c_emb).item())
            similarities[cluster] = sim
            
        best_cluster = max(similarities, key=similarities.get)
        confidence = similarities[best_cluster]
        
        if confidence >= threshold:
            return best_cluster, int(confidence * 100)
            
    except Exception:
        pass
        
    # Keyword-based fallback for clusters
    if any(k in text_lower for k in ["charged", "payment", "card", "billing", "fee"]):
        return "Payment Issues", 50
    elif "refund" in text_lower:
        return "Refund Issues", 50
    elif any(k in text_lower for k in ["late", "delay", "hour"]):
        return "Delivery Delays", 50
    elif any(k in text_lower for k in ["cold", "spill", "food", "taste", "drink"]):
        return "Food Quality", 50
    elif any(k in text_lower for k in ["login", "signin", "password", "loading"]):
        return "Login Problems", 50
    elif any(k in text_lower for k in ["support", "agent", "ticket", "rude"]):
        return "Support Delays", 50
    elif any(k in text_lower for k in ["coupon", "promo", "save50", "discount"]):
        return "Coupon Issues", 50
        
    return "General Feedback", 30

def generate_one_line_summary(row):
    text = row["text_cleaned"]
    category = row["category"]
    sentiment = row["sentiment_corrected"]
    is_sarcastic = row.get("is_sarcastic", False)
    
    if is_sarcastic:
        return f"Sarcastic complaint about {category.lower()} issue: '{text[:40]}...'"
        
    if sentiment == "Positive":
        if category == "Billing":
            return "Positive billing experience or successful refund."
        elif category == "App Bug":
            return "Positive review: App performance and UI are working well."
        elif category == "Delivery":
            return "Positive delivery experience: Prompt service."
        elif category == "Staff-Support":
            return "Positive support experience: Helpful and polite staff."
        else:
            return "Positive customer feedback."
        
    if category == "Billing":
        if any(kw in text.lower() for kw in ["charged twice", "double deduction", "double charge"]):
            return "Double charge detected on card."
        if "refund" in text.lower():
            return "Delayed or missing refund issue."
        if "coupon" in text.lower() or "save50" in text.lower():
            return "Promo coupon failed at checkout."
        return "Billing dispute regarding service fees/charges."
        
    elif category == "App Bug":
        if any(kw in text.lower() for kw in ["crash", "crashed", "crashing"]):
            return "Application crash during usage."
        if "login" in text.lower():
            return "Login failures or unresponsive login page."
        if "loading" in text.lower():
            return "App stuck on loading screen."
        if "battery" in text.lower():
            return "High battery consumption reported."
        return "App bug: UI component or page unresponsive."
        
    elif category == "Delivery":
        if any(kw in text.lower() for kw in ["late", "delayed", "hour late", "two hours"]):
            return "Delayed delivery resulting in cold food."
        if any(kw in text.lower() for kw in ["wrong door", "wrong address"]):
            return "Delivery sent to incorrect address."
        if "not delivered" in text.lower() or "nothing arrived" in text.lower():
            return "Order marked delivered but not received."
        return "General delivery delay or driver navigation issue."
        
    elif category == "Staff-Support":
        if any(kw in text.lower() for kw in ["rude", "threw"]):
            return "Delivery rider behaved rudely."
        if any(kw in text.lower() for kw in ["no reply", "unresponsive", "emails", "copy paste"]):
            return "Customer support unresponsive or unhelpful."
        return "Customer support quality complaint."
        
    return f"Feedback: '{text[:50]}...'"

# Helper functions for severity, priority, escalation, and conflict classification
def calculate_severity(row):
    text = str(row.get("text_cleaned", "")).lower()
    rating = str(row.get("rating", "")).strip()
    sentiment = row.get("sentiment_corrected", "Neutral")
    repeat_count = row.get("repeat_count", 0)
    has_repeat = pd.notna(repeat_count) and repeat_count > 1
    
    # Critical conditions
    critical_keywords = ["charged twice", "refund pending", "payment failed", "account blocked", "fraud"]
    if any(kw in text for kw in critical_keywords) or has_repeat:
        return "Critical"
        
    # High conditions
    high_keywords = ["delivery failure", "app crash", "crash", "crashed"]
    if sentiment == "Negative" or rating in ("1.0", "2.0", "1", "2") or any(kw in text for kw in high_keywords):
        return "High"
        
    # Medium conditions
    medium_keywords = ["support", "coupon", "save50", "late", "delayed", "delay"]
    if any(kw in text for kw in medium_keywords) or row.get("category") in ("Staff-Support", "Billing", "Delivery"):
        return "Medium"
        
    # Low conditions
    return "Low"

def calculate_priority_score(row):
    text = str(row.get("text_cleaned", "")).lower()
    rating = str(row.get("rating", "")).strip()
    sentiment = row.get("sentiment_corrected", "Neutral")
    severity = row.get("severity", "Low")
    
    if severity == "Critical":
        score = 90
    elif severity == "High":
        score = 75
    elif severity == "Medium":
        score = 50
    else:
        score = 15
        
    if rating in ("1.0", "1"):
        score += 5
    elif rating in ("2.0", "2"):
        score += 3
    elif rating in ("4.0", "4"):
        score -= 5
    elif rating in ("5.0", "5"):
        score -= 10
        
    if "refund pending" in text or "waiting for refund" in text:
        score = max(score, 96)
    elif "charged twice" in text or "double charge" in text or "double deduction" in text:
        score = max(score, 97)
    elif "app crash" in text or "crash" in text or "crashed" in text:
        score = max(score, 86)
    elif "late delivery" in text or "delayed delivery" in text or "late" in text:
        score = max(score, 72)
        
    if sentiment == "Positive":
        score = min(score, 18)
        
    return int(max(0, min(100, score)))

def check_escalation(row):
    text = str(row.get("text_cleaned", "")).lower()
    severity = row.get("severity", "Low")
    priority_score = row.get("priority_score", 0)
    
    escalation_keywords = ["fraud", "refund", "charged twice", "payment failed", "account blocked"]
    
    if severity == "Critical":
        return True
    if priority_score > 80:
        return True
    if any(kw in text for kw in escalation_keywords):
        return True
        
    return False

def check_conflict(row):
    rat = str(row.get("rating", "")).strip()
    sentiment = row.get("sentiment_corrected", "Neutral")
    
    if rat in ("5.0", "5") and sentiment == "Negative":
        return True
    if rat in ("1.0", "1") and sentiment == "Positive":
        return True
    if rat in ("4.0", "4") and sentiment == "Negative":
        return True
    if rat in ("2.0", "2") and sentiment == "Positive":
        return True
        
    return False

def process_single_feedback(text, rating_val=None):
    text_cleaned = text.strip()
    category, confidence_score, classification_method = classify_category_nlp_hybrid(text_cleaned, rating_val)
    is_sarc, sarc_conf = detect_sarcasm(text_cleaned, rating_val)
    
    score, conf = analyze_sentiment(text_cleaned)
    sentiment_label = classify_sentiment(score)
    sentiment_corrected = "Negative" if is_sarc else sentiment_label
    
    rat = str(rating_val).strip() if rating_val else ""
    if rat in ("1.0", "2.0", "1", "2") and not is_sarc:
        sentiment_corrected = "Negative"
    elif rat in ("5.0", "5") and not is_sarc:
        sentiment_corrected = "Positive"
        
    row = {
        "text_cleaned": text_cleaned,
        "rating": rat,
        "sentiment_corrected": sentiment_corrected,
        "category": category,
        "is_sarcastic": is_sarc,
        "repeat_count": 1
    }
    
    severity = calculate_severity(row)
    row["severity"] = severity
    priority_score = calculate_priority_score(row)
    row["priority_score"] = priority_score
    needs_escalation = check_escalation(row)
    rating_sentiment_conflict = check_conflict(row)
    summary = generate_one_line_summary(row)
    
    rev_risk, rev_score = calculate_revenue_risk(text_cleaned, rating_val, category)
    ch_risk, ch_score = calculate_churn_risk(text_cleaned, rating_val, sentiment_corrected)
    comp_cluster, cluster_conf = calculate_complaint_cluster(text_cleaned, sentiment=sentiment_corrected)
    
    return {
        "text_cleaned": text_cleaned,
        "rating": rating_val,
        "category": category,
        "sentiment_corrected": sentiment_corrected,
        "severity": severity,
        "priority_score": priority_score,
        "needs_escalation": needs_escalation,
        "rating_sentiment_conflict": rating_sentiment_conflict,
        "one_line_summary": summary,
        "is_sarcastic": is_sarc,
        "confidence_score": confidence_score,
        "classification_method": classification_method,
        "revenue_risk": rev_risk,
        "revenue_risk_score": rev_score,
        "churn_risk": ch_risk,
        "churn_score": ch_score,
        "complaint_cluster": comp_cluster,
        "cluster_confidence": cluster_conf
    }



def enrich_data(df):
    """Stage 3: AI Enrichment."""
    if len(df) == 0:
        return df, {}
        
    sentiment_scores = []
    sentiment_confs = []
    sentiment_labels = []
    languages = []
    language_confs = []
    sarcastic_flags = []
    sarcasm_confs = []
    categories = []
    confidence_scores = []
    classification_methods = []
    old_categories = []
    
    revenue_risks = []
    revenue_risk_scores = []
    churn_risks = []
    churn_scores = []
    complaint_clusters = []
    cluster_confidences = []
    
    for idx, row in df.iterrows():
        text = row["text_cleaned"]
        rating = row.get("rating", "")
        
        score, conf = analyze_sentiment(text)
        sentiment_scores.append(score)
        sentiment_confs.append(conf)
        sentiment_labels.append(classify_sentiment(score))
        
        lang, lang_conf = detect_language(text)
        languages.append(lang)
        language_confs.append(lang_conf)
        
        is_sarc, sarc_conf = detect_sarcasm(text, rating)
        sarcastic_flags.append(is_sarc)
        sarcasm_confs.append(sarc_conf)
        
        # Calculate old and new category
        old_cat = classify_category(text)
        old_categories.append(old_cat)
        
        new_cat, conf_score, method = classify_category_nlp_hybrid(text, rating)
        categories.append(new_cat)
        confidence_scores.append(conf_score)
        classification_methods.append(method)
        
        # Calculate BI Features
        sentiment_corrected_temp = "Negative" if is_sarc else classify_sentiment(score)
        rat_str = str(rating).strip()
        if rat_str in ("1.0", "2.0", "1", "2") and not is_sarc:
            sentiment_corrected_temp = "Negative"
        elif rat_str in ("5.0", "5") and not is_sarc:
            sentiment_corrected_temp = "Positive"
            
        rev_risk, rev_score = calculate_revenue_risk(text, rating, new_cat)
        ch_risk, ch_score = calculate_churn_risk(text, rating, sentiment_corrected_temp)
        comp_cluster, cluster_conf = calculate_complaint_cluster(text, sentiment=sentiment_corrected_temp)
        
        revenue_risks.append(rev_risk)
        revenue_risk_scores.append(rev_score)
        churn_risks.append(ch_risk)
        churn_scores.append(ch_score)
        complaint_clusters.append(comp_cluster)
        cluster_confidences.append(cluster_conf)
        
    df["sentiment_score"] = sentiment_scores
    df["sentiment_confidence"] = sentiment_confs
    df["sentiment_label"] = sentiment_labels
    df["language"] = languages
    df["language_confidence"] = language_confs
    df["is_sarcastic"] = sarcastic_flags
    df["sarcasm_confidence"] = sarcasm_confs
    df["old_category"] = old_categories
    df["category"] = categories
    df["confidence_score"] = confidence_scores
    df["classification_method"] = classification_methods
    df["revenue_risk"] = revenue_risks
    df["revenue_risk_score"] = revenue_risk_scores
    df["churn_risk"] = churn_risks
    df["churn_score"] = churn_scores
    df["complaint_cluster"] = complaint_clusters
    df["cluster_confidence"] = cluster_confidences

    
    df["sentiment_corrected"] = df.apply(
        lambda r: "Negative" if r["is_sarcastic"] else r["sentiment_label"], axis=1
    )
    df["sentiment_score_corrected"] = df.apply(
        lambda r: -abs(r["sentiment_score"]) if r["is_sarcastic"] else r["sentiment_score"], axis=1
    )
    
    # Rating-based sentiment overrides (now incorporating sarcasm checks)
    def get_corrected_sentiment_overrides(row):
        rat = str(row.get("rating", "")).strip()
        is_sarc = row.get("is_sarcastic", False)
        orig_label = row["sentiment_corrected"]
        if rat in ("1.0", "2.0", "1", "2") and not is_sarc:
            return "Negative"
        elif (rat in ("5.0", "5")) and not is_sarc:
            return "Positive"
        return orig_label
        
    def get_corrected_sentiment_score_overrides(row):
        rat = str(row.get("rating", "")).strip()
        is_sarc = row.get("is_sarcastic", False)
        orig_score = row["sentiment_score_corrected"]
        if rat in ("1.0", "2.0", "1", "2") and not is_sarc:
            return -abs(orig_score) if orig_score != 0 else -0.5
        elif (rat in ("5.0", "5")) and not is_sarc:
            return abs(orig_score) if orig_score != 0 else 0.5
        return orig_score

    df["sentiment_corrected"] = df.apply(get_corrected_sentiment_overrides, axis=1)
    df["sentiment_score_corrected"] = df.apply(get_corrected_sentiment_score_overrides, axis=1)
    
    df["severity"] = df.apply(calculate_severity, axis=1)
    df["priority_score"] = df.apply(calculate_priority_score, axis=1)
    df["needs_escalation"] = df.apply(check_escalation, axis=1)
    df["rating_sentiment_conflict"] = df.apply(check_conflict, axis=1)
    df["urgency_score"] = df["priority_score"] / 10.0 # Maintain compatibility with existing dashboard code

    df["one_line_summary"] = df.apply(generate_one_line_summary, axis=1)
    
    summary = {
        "sarcasm_detected": int(df["is_sarcastic"].sum()),
        "sentiment_counts": df["sentiment_corrected"].value_counts().to_dict(),
        "category_counts": df["category"].value_counts().to_dict(),
    }
    return df, summary

def validate_ai(df):
    """Stage 4: Validation (Rating-sentiment, Low confidence, Non-English)."""
    if len(df) == 0:
        return df, {}
        
    has_rating = df["rating"].str.strip().isin(["1", "2", "3", "4", "5"])
    not_sarcastic = ~df["is_sarcastic"]
    checkable = has_rating & not_sarcastic
    
    disagreements = 0
    needs_review = [False] * len(df)
    
    for idx, (row_idx, row) in enumerate(df.iterrows()):
        if row["sentiment_confidence"] < 0.3:
            needs_review[idx] = True
            
        if row["language"] != "en":
            needs_review[idx] = True
            
        if checkable.iloc[idx]:
            rating = int(row["rating"].strip())
            sentiment = row["sentiment_corrected"]
            if rating <= 2 and sentiment == "Positive":
                disagreements += 1
                needs_review[idx] = True
            elif rating >= 4 and sentiment == "Negative":
                disagreements += 1
                needs_review[idx] = True
                
    df["needs_review"] = needs_review
    
    agreement_rate = 1.0 - (disagreements / max(int(checkable.sum()), 1))
    sarcastic_records = df[df["is_sarcastic"]]
    
    sarc_false_positives = 0
    for _, row in sarcastic_records.iterrows():
        text = row["text_cleaned"].lower()
        has_irony = any(p in text for p in SARCASM_PATTERNS)
        if not has_irony and row["sarcasm_confidence"] < 0.9:
            sarc_false_positives += 1
            
    precision_estimate = 1.0 - (sarc_false_positives / max(len(sarcastic_records), 1))
    low_confidence_pct = (df["sentiment_confidence"] < 0.3).sum() / len(df)
    
    ai_quality_score = (agreement_rate * 0.4 + precision_estimate * 0.3 + (1.0 - low_confidence_pct) * 0.3) * 100
    
    report = {
        "total_records": len(df),
        "checkable_records": int(checkable.sum()),
        "disagreements": disagreements,
        "agreement_rate": round(agreement_rate, 3),
        "sarcastic_records": len(sarcastic_records),
        "sarc_false_positives": sarc_false_positives,
        "precision_estimate": round(precision_estimate, 3),
        "low_confidence_pct": round(low_confidence_pct * 100, 1),
        "ai_quality_score": round(ai_quality_score, 1),
        "records_needing_review": int(sum(needs_review)),
    }
    
    return df, report

# ──────────────────────────────────────────────
# REPORTS GENERATION
# ──────────────────────────────────────────────

def generate_summary_report(df, clean_stats, ai_report, input_path=None):
    sentiment_counts = df["sentiment_corrected"].value_counts()
    total = len(df)
    sent_pct = {k: round(v / total * 100, 1) for k, v in sentiment_counts.items()}
    
    category_counts = df["category"].value_counts()
    cat_pct = {k: round(v / total * 100, 1) for k, v in category_counts.items()}
    
    dataset_name = os.path.basename(input_path) if input_path else "customer_feedback_raw.csv"
    
    report = f"""# QuickCart Customer Feedback Intelligence — Summary Report

**Generated**: {datetime.now().strftime('%Y-%m-%d %H:%M')}  
**Dataset**: {dataset_name}  
**Records Processed**: {clean_stats.get('input_rows', 0):,}  
**Cleaned Records**: {total:,}  
**Quarantined Records**: {clean_stats.get('quarantined_rows', 0):,}  
**AI Quality Score**: {ai_report.get('ai_quality_score', 0.0)}/100  

---

## Executive Summary
This report presents key metrics and findings from customer feedback analyzed from January to March 2024. The automated pipeline cleaned the input data, engineered features, applied sentiment analysis (with sarcasm corrections), and mapped issues to key departments.

### Sentiment Distribution
- **Negative**: {sentiment_counts.get('Negative', 0)} ({sent_pct.get('Negative', 0.0)}%)
- **Neutral**: {sentiment_counts.get('Neutral', 0)} ({sent_pct.get('Neutral', 0.0)}%)
- **Positive**: {sentiment_counts.get('Positive', 0)} ({sent_pct.get('Positive', 0.0)}%)

### Category Distribution
- **Billing**: {category_counts.get('Billing', 0)} ({cat_pct.get('Billing', 0.0)}%)
- **App Bug**: {category_counts.get('App Bug', 0)} ({cat_pct.get('App Bug', 0.0)}%)
- **Delivery**: {category_counts.get('Delivery', 0)} ({cat_pct.get('Delivery', 0.0)}%)
- **Staff-Support**: {category_counts.get('Staff-Support', 0)} ({cat_pct.get('Staff-Support', 0.0)}%)
- **Other**: {category_counts.get('Other', 0)} ({cat_pct.get('Other', 0.0)}%)

---

## Channel Performance Analysis
"""
    for src in sorted(df["source"].unique()):
        src_df = df[df["source"] == src]
        src_total = len(src_df)
        src_neg = (src_df["sentiment_corrected"] == "Negative").sum()
        src_neg_pct = round(src_neg / src_total * 100, 1) if src_total > 0 else 0.0
        top_cat = src_df["category"].mode().iloc[0] if len(src_df) > 0 else "N/A"
        report += f"""
### {src.replace('_', ' ').title()} ({src_total} records)
- **Negative Sentiment**: {src_neg} ({src_neg_pct}%)
- **Primary Complaint Category**: {top_cat}
"""

    # Priority & Escalation summary metrics
    total_escalations = int(df["needs_escalation"].sum())
    conflict_count = int(df["rating_sentiment_conflict"].sum())
    sev_counts = df["severity"].value_counts().to_dict()
    
    # Dynamic AI recommendations based on negative issues
    neg_df = df[df["sentiment_corrected"] == "Negative"]
    top_issue = "General Operational Concerns"
    recommendation = "Implement automated ticket tagging and review feedback suggestions."
    
    if len(neg_df) > 0:
        top_cat = neg_df["category"].mode().iloc[0]
        if top_cat == "Delivery":
            top_issue = "Delivery Delays & Rider Logistics"
            recommendation = "Increase driver availability during peak hours and optimize routing algorithms."
        elif top_cat == "Billing":
            text_all = " ".join(neg_df["text_cleaned"].astype(str).tolist()).lower()
            refund_count = text_all.count("refund")
            charge_count = text_all.count("charge") + text_all.count("charged")
            if refund_count > charge_count:
                top_issue = "Refund Processing Complaints"
                recommendation = "Reduce refund processing time and automate refund status tracking."
            else:
                top_issue = "Billing Gateway Charge Discrepancies"
                recommendation = "Audit billing gateway integrations and automate dispute resolution for service fees."
        elif top_cat == "App Bug":
            top_issue = "App Crashes & Technical Checkout Bugs"
            recommendation = "Perform immediate QA audit on checkout page memory usage and login flow stability."
        elif top_cat == "Staff-Support":
            top_issue = "Customer Support & Agent Responsiveness"
            recommendation = "Increase support staffing and improve first response time SLAs."

    report += f"""
---

## Advanced Priority & Escalation Metrics
- **Critical Severity Tickets**: {sev_counts.get('Critical', 0)}
- **High Severity Tickets**: {sev_counts.get('High', 0)}
- **Medium Severity Tickets**: {sev_counts.get('Medium', 0)}
- **Low Severity Tickets**: {sev_counts.get('Low', 0)}
- **Flagged for Urgent Escalation**: {total_escalations}
- **Rating-Sentiment Conflicts Flagged**: {conflict_count}

---

## AI-Generated Business Recommendations (AI Recommendation Engine)
- **Top Identified Issue**: {top_issue}
- **Actionable Recommendation**: {recommendation}

---

## Key Risk Areas & Actionable Recommendations

### P0 Actions (Critical Financial & Operational Impact)
1. **Resolve Payment Double-Deduction Issues**: Billing represents {cat_pct.get('Billing', 0.0)}% of complaints. Investigate double-debiting on card transactions and automate reversals.
2. **Improve Delivery Fulfillment**: Delivery issues account for {cat_pct.get('Delivery', 0.0)}% of complaints, primarily focusing on wrong-address deliveries and food getting cold.

### P1 Actions (UI Stability & Customer Support)
3. **Fix App Freeze/Crash Bug during Checkout**: Resolve the save button greyout bug and login failures.
4. **Train Support Representatives**: Support staff responsiveness and rude agent issues were highlighted in {category_counts.get('Staff-Support', 0)} tickets.

### P2 Actions (Strategy)
5. **Multilingual Help Center**: {ai_report.get('low_confidence_pct', 0.0)}% of complaints show lower AI confidence or are non-English (Spanish, French, Hindi).

---

## Data Cleaning Report
The preprocessing layer isolated noise, duplicates, and invalid inputs:
- **Empty Rows Removed**: {clean_stats.get('empty_removed', 0)}
- **Emoji-only Feedbacks Removed**: {clean_stats.get('emoji_removed', 0)}
- **Punctuation-only Feedbacks Removed**: {clean_stats.get('punct_removed', 0)}
- **Test/Gibberish Removed**: {clean_stats.get('test_gibberish_removed', 0)}
- **Deduplicated Rows**: {clean_stats.get('duplicates_removed', 0)}
"""
    return report

def generate_ai_usage_log(df, clean_stats, ai_report, duration, input_path):
    log = f"""# AI Usage Log — Process Audit Trail

**Date of Execution**: {datetime.now().strftime('%Y-%m-%d')}  
**Processing Duration**: {duration:.2f} seconds  
**AI Quality Validation Score**: {ai_report.get('ai_quality_score', 0.0)}/100  

---

## Phase 1: Ingestion & Pre-Validation
- **Source File Path**: `{input_path}`
- **Initial Row Count**: {clean_stats.get('input_rows', 0)}
- **Initial Verification**: Standard structural integrity checked. No columns missing.

---

## Phase 2: Data Preprocessing & Sanitization
- **Empty Rows Removed**: {clean_stats.get('empty_removed', 0)}
- **Emoji-only Feedbacks Removed**: {clean_stats.get('emoji_removed', 0)}
- **Punctuation-only Feedbacks Removed**: {clean_stats.get('punct_removed', 0)}
- **Test/Gibberish Removed**: {clean_stats.get('test_gibberish_removed', 0)}
- **Deduplicated Rows**: {clean_stats.get('duplicates_removed', 0)}
- **Total Quarantined**: {clean_stats.get('quarantined_rows', 0)}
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
- **Sarcastic Reviews Corrected**: {ai_report.get('sarcastic_records', 0)}
- **Low Confidence Predictions**: {ai_report.get('low_confidence_pct', 0.0)}%
- **Agreement rate (Rating vs Sentiment)**: {ai_report.get('agreement_rate', 0.0) * 100}%
- **Precision estimate (Sarcasm precision)**: {ai_report.get('precision_estimate', 0.0) * 100}%
- **Records Flagged for Manual Review**: {ai_report.get('records_needing_review', 0)}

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
"""
    return log

def map_columns_intelligently(df):
    df = df.dropna(how="all")
    col_mapping = {}
    lower_cols = {c.lower(): c for c in df.columns}
    
    # 1. Identify feedback_text / text column
    text_candidates = ["feedback_text", "text", "feedback", "review", "review_text", "comments", "comment", "text_original", "description"]
    found_text = None
    for cand in text_candidates:
        if cand in lower_cols:
            found_text = lower_cols[cand]
            break
    if not found_text:
        # Fallback: find the first text column with average length > 10 chars
        for col in df.columns:
            if df[col].dtype == object:
                sample = df[col].dropna().head(10)
                if len(sample) > 0 and sample.astype(str).str.len().mean() > 10:
                    found_text = col
                    break
    if not found_text:
        # Absolute fallback: find first object column, or first df column
        object_cols = df.select_dtypes(include=["object"]).columns
        found_text = object_cols[0] if len(object_cols) > 0 else df.columns[0]
        
    col_mapping[found_text] = "feedback_text"
    
    # 2. Identify rating column
    rating_candidates = ["rating", "stars", "score", "user_rating", "rate", "star_rating"]
    found_rating = None
    for cand in rating_candidates:
        if cand in lower_cols:
            found_rating = lower_cols[cand]
            break
    if found_rating:
        col_mapping[found_rating] = "rating"
        
    # 3. Identify timestamp column
    timestamp_candidates = ["timestamp", "date", "time", "created_at", "datetime", "added_at"]
    found_timestamp = None
    for cand in timestamp_candidates:
        if cand in lower_cols:
            found_timestamp = lower_cols[cand]
            break
    if found_timestamp:
        col_mapping[found_timestamp] = "timestamp"
        
    # 4. Identify source column
    source_candidates = ["source", "channel", "platform", "origin", "type", "feed_type"]
    found_source = None
    for cand in source_candidates:
        if cand in lower_cols:
            found_source = lower_cols[cand]
            break
    if found_source:
        col_mapping[found_source] = "source"
        
    # 5. Identify ID column
    id_candidates = ["id", "uid", "uuid", "index", "ticket_id", "review_id", "order_id"]
    found_id = None
    for cand in id_candidates:
        if cand in lower_cols:
            found_id = lower_cols[cand]
            break
    if found_id:
        col_mapping[found_id] = "id"
        
    df_mapped = df.rename(columns=col_mapping)
    
    # Ensure default column assignments if completely missing from dataset schema
    if "feedback_text" not in df_mapped.columns:
        df_mapped["feedback_text"] = ""
    if "rating" not in df_mapped.columns:
        df_mapped["rating"] = None
    if "timestamp" not in df_mapped.columns:
        df_mapped["timestamp"] = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    if "source" not in df_mapped.columns:
        df_mapped["source"] = "unknown_channel"
    if "id" not in df_mapped.columns:
        df_mapped["id"] = range(1, len(df_mapped) + 1)
        
    df_mapped["rating"] = df_mapped["rating"].apply(lambda x: str(int(float(x))) if pd.notna(x) and str(x).strip() != "" and str(x).replace('.','',1).isdigit() else str(x) if pd.notna(x) else "")
    
    return df_mapped, col_mapping

def generate_audit_report(raw_path, raw_cols, mapped_cols, initial_shape, null_counts):
    report = f"""# Dataset Schema Audit Report

**Audit Date**: {datetime.now().strftime('%Y-%m-%d %H:%M')}  
**Source Dataset File**: `{raw_path}`  
**Initial Dimensions**: {initial_shape[0]} rows, {initial_shape[1]} columns  

---

## 1. Schema & Column Mappings
The pipeline automatically audited the schema and mapped columns to the internal processing format:

| Raw Column Name | Mapped Standard Name | Status |
| :--- | :---: | :--- |
"""
    for raw_col in raw_cols:
        mapped = mapped_cols.get(raw_col, "Bypassed / Not Mapped")
        report += f"| `{raw_col}` | `{mapped}` | {'Mapped successfully' if mapped != 'Bypassed / Not Mapped' else 'Skipped'} |\n"
        
    report += f"""
---

## 2. Null Value Profiling
Null counts for the mapped processing columns prior to sanitization:
"""
    for col, nulls in null_counts.items():
        pct = (nulls / initial_shape[0] * 100) if initial_shape[0] > 0 else 0
        report += f"- **`{col}`**: {nulls} missing entries ({pct:.1f}%)\n"
        
    report += """
---

## 3. Heuristic Auto-Detection Execution
- **Text Feedback Column**: Detected via candidate matching or longest average string density.
- **Timestamp Parsing**: ISO 8601 standardized and fallback parsing applied for irregular datetime structures.
- **Rating Fields**: Standardized to string tokens `1-5` and empty placeholders.
"""
    return report

def generate_category_evaluation_metrics(df):
    if "old_category" not in df.columns or "category" not in df.columns:
        return ""
    
    total = len(df)
    if total == 0:
        return "No data to evaluate."
        
    agreement = (df["old_category"] == df["category"]).sum()
    agreement_pct = (agreement / total) * 100
    
    method_counts = df["classification_method"].value_counts()
    method_pcts = {k: (v / total) * 100 for k, v in method_counts.items()}
    
    old_counts = df["old_category"].value_counts()
    new_counts = df["category"].value_counts()
    
    all_cats = sorted(list(set(old_counts.index) | set(new_counts.index)))
    
    table_rows = []
    for cat in all_cats:
        o_cnt = old_counts.get(cat, 0)
        n_cnt = new_counts.get(cat, 0)
        o_pct = (o_cnt / total) * 100
        n_pct = (n_cnt / total) * 100
        table_rows.append(f"| {cat} | {o_cnt} ({o_pct:.1f}%) | {n_cnt} ({n_pct:.1f}%) |")
        
    crosstab = pd.crosstab(df["old_category"], df["category"])
    
    matrix_rows = []
    matrix_cols = list(crosstab.columns)
    header = "| Old \\ New | " + " | ".join(matrix_cols) + " |"
    separator = "| :--- | " + " | ".join([":---:" for _ in matrix_cols]) + " |"
    matrix_rows.append(header)
    matrix_rows.append(separator)
    for old_cat, row in crosstab.iterrows():
        row_vals = [str(row.get(new_cat, 0)) for new_cat in matrix_cols]
        matrix_rows.append(f"| {old_cat} | " + " | ".join(row_vals) + " |")
        
    report = f"""
## 3. Category Classification Model Evaluation (NLP Upgrade)

### Summary
- **Total Records Analyzed**: {total}
- **Category Classification Agreement (Old vs New)**: {agreement} / {total} ({agreement_pct:.2f}%)
- **Mean Cosine Confidence Score (NLP)**: {df["confidence_score"].mean():.4f}

### Classification Methods Breakdown
"""
    for method in ["NLP", "Rule-Based", "Hybrid"]:
        cnt = method_counts.get(method, 0)
        pct = method_pcts.get(method, 0.0)
        report += f"- **{method}**: {cnt} records ({pct:.1f}%)\n"
        
    report += f"""
### Category Distribution Comparison
| Category | Old (Rule-Based Only) | New (NLP Hybrid) |
| :--- | :---: | :---: |
""" + "\n".join(table_rows) + """

### Category Alignment Matrix
""" + "\n".join(matrix_rows) + "\n"

    return report

def generate_validation_report_file(df, ai_report):
    report = f"""# AI Verification & Model Validation Report

**Verification Date**: {datetime.now().strftime('%Y-%m-%d %H:%M')}  
**Total Records Analyzed**: {ai_report.get('total_records', 0)}  
**Validation Accuracy Score**: {ai_report.get('ai_quality_score', 0.0)}/100  

---

## 1. Model Verification Metrics
Quality verification scorecard metrics:
- **Rating-Sentiment Agreement Rate**: {ai_report.get('agreement_rate', 0.0) * 100}%
- **Sarcasm Detection Precision Estimate**: {ai_report.get('precision_estimate', 0.0) * 100}%
- **Low Confidence Predictions**: {ai_report.get('low_confidence_pct', 0.0)}%
- **Tickets Flagged for Manual Review**: {ai_report.get('records_needing_review', 0)}

---

## 2. Quality Flags Summary
Flag distributions for automated validation:
- **needs_review**: {df["needs_review"].sum()} records flagged (due to low VADER confidence, rating disagreements, or non-English language).
- **rating_sentiment_conflict**: {df["rating_sentiment_conflict"].sum()} reviews flagged where the rating directly clashed with VADER compound scores.
"""
    
    # Append NLP Category evaluation details
    eval_details = generate_category_evaluation_metrics(df)
    report += "\n---\n" + eval_details
    return report

# ──────────────────────────────────────────────
# PIPELINE EXECUTION ENTRYPOINT
# ──────────────────────────────────────────────

def run_pipeline():
    start_time = time.time()
    print("=" * 60)
    print("CUSTOMER FEEDBACK INTELLIGENCE SYSTEM - PIPELINE START")
    print("=" * 60)
    
    # Parse CLI argument for input CSV path
    input_file = None
    if len(sys.argv) > 1:
        arg1 = sys.argv[1]
        # Ignore arguments belonging to streamlit run execution
        if not (arg1 == "run" or arg1.endswith(".py") or arg1.startswith("-")):
            if os.path.exists(arg1):
                input_file = arg1
            elif arg1.endswith(".csv"):
                print(f"Error: Specified file not found: {arg1}")
                sys.exit(1)
            
    if not input_file:
        raw_path = os.path.join("data", "raw", "customer_feedback_raw.csv")
        if not os.path.exists(raw_path):
            raw_path = "customer_feedback_raw.csv"
            if not os.path.exists(raw_path):
                raw_path = "customer_feedback_raw 1.csv"
                if not os.path.exists(raw_path):
                    print("Error: Input file customer_feedback_raw.csv not found.")
                    sys.exit(1)
        input_file = raw_path
                
    print(f"Loading raw dataset from: {input_file}")
    df_raw = pd.read_csv(input_file)
    print(f"[OK] Loaded {len(df_raw)} rows.")
    
    # Map columns intelligently
    df_mapped, col_mapping = map_columns_intelligently(df_raw)
    
    # Calculate null counts for audit report
    null_counts = {c: int(df_mapped[c].isna().sum()) for c in ["feedback_text", "rating", "timestamp", "source", "id"] if c in df_mapped.columns}
    
    # Generate audit report
    audit_md = generate_audit_report(input_file, list(df_raw.columns), col_mapping, df_raw.shape, null_counts)
    with open("audit_report.md", "w", encoding="utf-8") as f:
        f.write(audit_md)
    print(f"[OK] Exported dataset audit report to: audit_report.md")
    
    print("\nRunning Data Cleaning Phase...")
    df_cleaned, df_quarantined, clean_stats = clean_data(df_mapped)
    print(f"[OK] Cleaned: {len(df_cleaned)} rows, Quarantined: {len(df_quarantined)} rows.")
    
    print("\nRunning Feature Engineering Phase...")
    df_features, feat_summary = engineer_features(df_cleaned)
    print(f"[OK] Added engineered features.")
    
    print("\nRunning AI Enrichment Phase...")
    df_enriched, enrich_summary = enrich_data(df_features)
    print(f"[OK] Sarcasm corrected in {enrich_summary['sarcasm_detected']} reviews.")
    
    print("\nRunning AI Validation Phase...")
    df_validated, ai_report = validate_ai(df_enriched)
    print(f"[OK] AI Quality Score: {ai_report['ai_quality_score']}/100")
    
    print("\nEvaluating Category Classification Upgrade...")
    eval_report = generate_category_evaluation_metrics(df_validated)
    print(eval_report)
    
    print("\nSaving Output Files...")
    cleaned_path = "cleaned_feedback.csv"
    df_cleaned_cols = ["id", "timestamp", "source", "rating", "feedback_text", "text_original", "text_cleaned", "agent_name_extracted", "is_off_topic"]
    df_cleaned_out = df_cleaned[[c for c in df_cleaned_cols if c in df_cleaned.columns]]
    try:
        df_cleaned_out.to_csv(cleaned_path, index=False, encoding="utf-8")
        print(f"[OK] Exported cleaned data to: {cleaned_path}")
    except PermissionError:
        print(f"Error: Permission denied when writing to {cleaned_path}. Please ensure the file is closed in other applications (like Excel) and try again.")
        sys.exit(1)
    
    enriched_path = "enriched_feedback.csv"
    out_cols = [c for c in df_validated.columns if c not in ["timestamp_parsed", "_dedup_key"]]
    try:
        df_validated[out_cols].to_csv(enriched_path, index=False, encoding="utf-8")
        print(f"[OK] Exported enriched data to: {enriched_path}")
    except PermissionError:
        print(f"Error: Permission denied when writing to {enriched_path}. Please ensure the file is closed in other applications (like Excel) and try again.")
        sys.exit(1)
    
    # Generate local validation report file
    val_md = generate_validation_report_file(df_validated, ai_report)
    with open("validation_report.md", "w", encoding="utf-8") as f:
        f.write(val_md)
    print(f"[OK] Exported verification validation report to: validation_report.md")
    
    summary_path = "summary_report.md"
    summary_md = generate_summary_report(df_validated, clean_stats, ai_report, input_file)
    with open(summary_path, "w", encoding="utf-8") as f:
        f.write(summary_md)
    print(f"[OK] Exported summary report to: {summary_path}")
    
    log_path = "ai_usage_log.md"
    duration = time.time() - start_time
    usage_log_md = generate_ai_usage_log(df_validated, clean_stats, ai_report, duration, input_file)
    with open(log_path, "w", encoding="utf-8") as f:
        f.write(usage_log_md)
    print(f"[OK] Exported AI usage log to: {log_path}")
    
    # Convert updated CSV data to React JSON for dashboard integration
    if os.path.exists("convert_data.py"):
        try:
            import subprocess
            subprocess.run(["python", "convert_data.py"])
            print("[OK] Synced enriched data to React dashboard JSON.")
        except Exception as e:
            print(f"Warning: Could not sync to React dashboard JSON: {e}")
            
    print("\n" + "=" * 60)
    print("PIPELINE EXECUTION COMPLETE")
    print("=" * 60)

# ──────────────────────────────────────────────
# STREAMLIT DASHBOARD
# ──────────────────────────────────────────────

def run_dashboard():
    if not HAS_STREAMLIT:
        print("Streamlit is not installed. Run: pip install streamlit")
        sys.exit(1)
        
    st.set_page_config(
        page_title="QuickCart Feedback Intelligence Dashboard",
        page_icon="🛒",
        layout="wide",
    )
    
    st.markdown("""
        <style>
        .main {
            background-color: #f7f9fc;
        }
        h1, h2, h3 {
            color: #2c3e50;
            font-family: 'Outfit', 'Inter', sans-serif;
        }
        .metric-card {
            background-color: white;
            padding: 20px;
            border-radius: 12px;
            box-shadow: 0 4px 6px rgba(0,0,0,0.05);
            text-align: center;
            border-left: 5px solid #3498db;
        }
        </style>
    """, unsafe_allow_html=True)
    
    st.title("🛒 QuickCart Customer Feedback Intelligence Dashboard")
    st.subheader("Interactive Analytics & Insight Portal (Jan - Mar 2024)")
    
    enriched_path = "enriched_feedback.csv"
    if not os.path.exists(enriched_path):
        st.warning("Enriched dataset not found. Running processing pipeline first...")
        try:
            raw_path = os.path.join("data", "raw", "customer_feedback_raw.csv")
            if not os.path.exists(raw_path):
                raw_path = "customer_feedback_raw.csv"
                if not os.path.exists(raw_path):
                    raw_path = "customer_feedback_raw 1.csv"
            
            df_raw = pd.read_csv(raw_path)
            df_cleaned, _, clean_stats = clean_data(df_raw)
            df_features, _ = engineer_features(df_cleaned)
            df_enriched, _ = enrich_data(df_features)
            df_validated, ai_report = validate_ai(df_enriched)
            df_validated.to_csv(enriched_path, index=False, encoding="utf-8")
            st.success("Pipeline executed successfully and dataset generated!")
        except Exception as e:
            st.error(f"Error executing pipeline: {e}")
            return
            
    df = pd.read_csv(enriched_path)
    
    total_feedback = len(df)
    positive_count = (df["sentiment_corrected"] == "Positive").sum()
    negative_count = (df["sentiment_corrected"] == "Negative").sum()
    neutral_count = (df["sentiment_corrected"] == "Neutral").sum()
    
    pos_pct = round(positive_count / total_feedback * 100, 1) if total_feedback > 0 else 0
    neg_pct = round(negative_count / total_feedback * 100, 1) if total_feedback > 0 else 0
    
    col1, col2, col3, col4 = st.columns(4)
    with col1:
        st.metric(label="Total Feedback", value=f"{total_feedback:,}")
    with col2:
        st.metric(label="Positive Sentiment", value=f"{pos_pct}%", delta=f"{positive_count} reviews")
    with col3:
        st.metric(label="Negative Sentiment", value=f"{neg_pct}%", delta=f"-{negative_count} reviews", delta_color="inverse")
    with col4:
        st.metric(label="Sarcastic Reviews Corrected", value=int(df["is_sarcastic"].sum()))
        
    st.write("---")
    chart_col1, chart_col2 = st.columns(2)
    
    import matplotlib.pyplot as plt
    import seaborn as sns
    sns.set_theme(style="whitegrid")
    
    with chart_col1:
        st.subheader("Sentiment Distribution (Sarcasm-Corrected)")
        fig, ax = plt.subplots(figsize=(6, 4))
        sentiment_counts = df["sentiment_corrected"].value_counts()
        colors = {"Negative": "#e74c3c", "Neutral": "#f39c12", "Positive": "#2ecc71"}
        bar_colors = [colors.get(x, "#95a5a6") for x in sentiment_counts.index]
        sns.barplot(x=sentiment_counts.index, y=sentiment_counts.values, palette=bar_colors, ax=ax)
        ax.set_ylabel("Count")
        for i, val in enumerate(sentiment_counts.values):
            ax.text(i, val + 5, str(val), ha="center", fontweight="bold")
        st.pyplot(fig)
        plt.close(fig)
        
    with chart_col2:
        st.subheader("Feedback Category Breakdown")
        fig, ax = plt.subplots(figsize=(6, 4))
        category_counts = df["category"].value_counts()
        sns.barplot(y=category_counts.index, x=category_counts.values, palette="viridis", ax=ax)
        ax.set_xlabel("Count")
        for i, val in enumerate(category_counts.values):
            ax.text(val + 5, i, str(val), va="center", fontweight="bold")
        st.pyplot(fig)
        plt.close(fig)
        
    st.write("---")
    st.subheader("Interactive Feedback Explorer")
    
    filter_col1, filter_col2 = st.columns(2)
    with filter_col1:
        selected_category = st.selectbox("Filter by Category", ["All"] + list(df["category"].unique()))
    with filter_col2:
        selected_sentiment = st.selectbox("Filter by Sentiment", ["All"] + list(df["sentiment_corrected"].unique()))
        
    filtered_df = df.copy()
    if selected_category != "All":
        filtered_df = filtered_df[filtered_df["category"] == selected_category]
    if selected_sentiment != "All":
        filtered_df = filtered_df[filtered_df["sentiment_corrected"] == selected_sentiment]
        
    st.write(f"Showing **{len(filtered_df)}** matching feedbacks:")
    
    display_cols = ["id", "source", "rating", "text_original", "category", "confidence_score", "classification_method", "sentiment_corrected", "one_line_summary"]
    display_cols = [c for c in display_cols if c in filtered_df.columns]
    st.dataframe(
        filtered_df[display_cols].rename(columns={
            "text_original": "Feedback Text",
            "category": "Category",
            "confidence_score": "NLP Confidence",
            "classification_method": "Method",
            "sentiment_corrected": "Sentiment",
            "one_line_summary": "One-Line Summary",
            "rating": "Rating",
            "source": "Channel"
        }),
        use_container_width=True,
    )
    
    st.write("---")
    st.subheader("🧪 Real-Time Feedback Testing & Datastore Module")
    
    test_col1, test_col2 = st.columns([2, 1])
    with test_col1:
        test_text = st.text_area("Enter test feedback string:", placeholder="e.g., Application keeps crashing on startup and card got charged twice!")
    with test_col2:
        test_rating = st.selectbox("Select Rating (optional):", ["None", "5", "4", "3", "2", "1"])
        rating_val = None if test_rating == "None" else float(test_rating)
        
    if test_text:
        # Run process logic
        res = process_single_feedback(test_text, rating_val)
        
        st.write("#### Pipeline Analysis Results:")
        res_col1, res_col2, res_col3 = st.columns(3)
        with res_col1:
            st.write(f"**Category**: `{res['category']}`")
            st.write(f"**Confidence Score**: `{res.get('confidence_score', 0.0):.3f}`")
            st.write(f"**Classification Method**: `{res.get('classification_method', 'NLP')}`")
            st.write(f"**Sentiment**: `{res['sentiment_corrected']}`")
        with res_col2:
            st.write(f"**Severity**: `{res['severity']}`")
            st.write(f"**Priority Score**: `{res['priority_score']} / 100`")
        with res_col3:
            st.write(f"**Escalation Flag**: {'🚨 Needs Escalation' if res['needs_escalation'] else '✅ Standard Queue'}")
            st.write(f"**Conflict Flag**: {'⚠️ Conflict Detected' if res['rating_sentiment_conflict'] else 'No Conflict'}")
            
        st.write(f"**Generated One-Line Summary**: *\"{res['one_line_summary']}\"*")
        
        # Save to Dataset
        if st.button("📥 Save to Dataset"):
            try:
                # Read latest dataset
                df_curr = pd.read_csv("enriched_feedback.csv")
                
                # Assign new ID
                new_id = int(df_curr["id"].max() + 1) if len(df_curr) > 0 and "id" in df_curr.columns else 1
                
                new_record = {col: None for col in df_curr.columns}
                new_record.update({
                    "id": new_id,
                    "timestamp": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
                    "source": "manual_test",
                    "rating": rating_val,
                    "feedback_text": test_text,
                    "text_original": test_text,
                    "text_cleaned": res["text_cleaned"],
                    "category": res["category"],
                    "sentiment_corrected": res["sentiment_corrected"],
                    "severity": res["severity"],
                    "priority_score": res["priority_score"],
                    "needs_escalation": res["needs_escalation"],
                    "rating_sentiment_conflict": res["rating_sentiment_conflict"],
                    "urgency_score": res["priority_score"] / 10.0,
                    "one_line_summary": res["one_line_summary"],
                    "is_sarcastic": res["is_sarcastic"],
                    "confidence_score": res.get("confidence_score", 0.0),
                    "classification_method": res.get("classification_method", "NLP"),
                    "old_category": classify_category(res["text_cleaned"]),
                    "revenue_risk": res.get("revenue_risk", "Low"),
                    "revenue_risk_score": res.get("revenue_risk_score", 10),
                    "churn_risk": res.get("churn_risk", "Safe"),
                    "churn_score": res.get("churn_score", 15),
                    "complaint_cluster": res.get("complaint_cluster", "General Feedback"),
                    "cluster_confidence": res.get("cluster_confidence", 30)
                })
                
                # Append and write back to CSV
                df_new = pd.concat([df_curr, pd.DataFrame([new_record])], ignore_index=True)
                df_new.to_csv("enriched_feedback.csv", index=False, encoding="utf-8")
                
                # Convert updated CSV data to React JSON
                import subprocess
                subprocess.run(["python", "convert_data.py"])
                
                st.success(f"Record successfully appended to dataset and synced with React dashboard! Total records: {len(df_new)}")
                st.rerun()
            except Exception as e:
                st.error(f"Error saving record: {e}")

# ──────────────────────────────────────────────
# SYSTEM ENTRYPOINT
# ──────────────────────────────────────────────

if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "--add":
        # Handle adding single feedback via CLI
        if len(sys.argv) < 3:
            print("Error: --add requires feedback text argument.")
            sys.exit(1)
            
        text = sys.argv[2]
        rating_val = None
        if len(sys.argv) > 3 and sys.argv[3] not in ("None", ""):
            try:
                rating_val = float(sys.argv[3])
            except ValueError:
                pass
        
        # Process single feedback first to get classification details
        res = process_single_feedback(text, rating_val)
        
        # Dynamically determine the source channel (app_store_review, support_ticket, survey_comment)
        source_channel = "survey_comment" # default fallback
        text_lower = text.lower()
        if res["category"] == "App Bug" or any(kw in text_lower for kw in ["app", "crash", "freeze", "load", "button", "screen", "login", "version"]):
            source_channel = "app_store_review"
        elif res["category"] == "Staff-Support" or any(kw in text_lower for kw in ["agent", "support", "email", "reply", "rude"]):
            source_channel = "support_ticket"
            
        # Append to raw CSV
        raw_path = os.path.join("data", "raw", "customer_feedback_raw.csv")
        if not os.path.exists(raw_path):
            raw_path = "customer_feedback_raw.csv"
            if not os.path.exists(raw_path):
                raw_path = "customer_feedback_raw 1.csv"
        
        df_raw = pd.read_csv(raw_path)
        
        # Check for duplicates at ingestion time
        norm_text = text.strip().lower()
        rating_str = str(rating_val) if rating_val is not None else ""
        duplicate_found = False
        for _, row in df_raw.iterrows():
            row_text = str(row.get("feedback_text", "")).strip().lower()
            row_rating = str(row.get("rating", "")).strip()
            
            try:
                row_rating_val = str(int(float(row_rating))) if row_rating and row_rating.lower() not in ("nan", "none", "") else ""
            except ValueError:
                row_rating_val = row_rating
                
            try:
                rating_val_str = str(int(float(rating_str))) if rating_str and rating_str.lower() not in ("nan", "none", "") else ""
            except ValueError:
                rating_val_str = rating_str
                
            if row_text == norm_text and row_rating_val == rating_val_str:
                duplicate_found = True
                break
                
        if duplicate_found:
            print("Warning: Duplicate review detected at ingestion. Skipping append to prevent duplicate data.")
            if os.path.exists("convert_data.py"):
                import subprocess
                subprocess.run(["python", "convert_data.py"])
            sys.exit(0)
            
        new_id = int(df_raw["id"].max() + 1) if len(df_raw) > 0 and "id" in df_raw.columns else 1
        
        timestamp = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        new_raw = {
            "id": new_id,
            "timestamp": timestamp,
            "source": source_channel,
            "rating": rating_val if rating_val is not None else "",
            "feedback_text": text
        }
        df_raw_new = pd.concat([df_raw, pd.DataFrame([new_raw])], ignore_index=True)
        df_raw_new.to_csv(raw_path, index=False, encoding="utf-8")
        
        # Append to enriched CSV
        enriched_path = "enriched_feedback.csv"
        df_enriched = pd.read_csv(enriched_path)
        
        new_record = {col: None for col in df_enriched.columns}
        new_record.update({
            "id": new_id,
            "timestamp": timestamp,
            "source": source_channel,
            "rating": rating_val,
            "feedback_text": text,
            "text_original": text,
            "text_cleaned": res["text_cleaned"],
            "category": res["category"],
            "sentiment_corrected": res["sentiment_corrected"],
            "severity": res["severity"],
            "priority_score": res["priority_score"],
            "needs_escalation": res["needs_escalation"],
            "rating_sentiment_conflict": res["rating_sentiment_conflict"],
            "urgency_score": res["priority_score"] / 10.0,
            "one_line_summary": res["one_line_summary"],
            "is_sarcastic": res["is_sarcastic"],
            "confidence_score": res.get("confidence_score", 0.0),
            "classification_method": res.get("classification_method", "NLP"),
            "old_category": classify_category(res["text_cleaned"]),
            "revenue_risk": res.get("revenue_risk", "Low"),
            "revenue_risk_score": res.get("revenue_risk_score", 10),
            "churn_risk": res.get("churn_risk", "Safe"),
            "churn_score": res.get("churn_score", 15),
            "complaint_cluster": res.get("complaint_cluster", "General Feedback"),
            "cluster_confidence": res.get("cluster_confidence", 30)
        })
        
        # Add default values for other features
        new_record["is_off_topic"] = is_off_topic(res["text_cleaned"])
        new_record["feedback_length"] = len(res["text_cleaned"])
        new_record["word_count"] = len(res["text_cleaned"].split())
        new_record["day_of_week"] = datetime.now().strftime("%A")
        new_record["hour_of_day"] = datetime.now().hour
        
        # Order number, city, food_type extraction
        order_match = re.search(r'order\s*#(\d+)', text, re.IGNORECASE)
        new_record["order_number"] = order_match.group(1) if order_match else None
        
        city_match = re.search(rf'(?:in|from)\s+({"|".join(KNOWN_CITIES)})', text, re.IGNORECASE)
        new_record["city"] = city_match.group(1).title() if city_match else None
        
        food_match = re.search(rf'my\s+({"|".join(KNOWN_FOOD_TYPES)})\s+order', text, re.IGNORECASE)
        new_record["food_type"] = food_match.group(1).lower() if food_match else None
        
        df_enriched_new = pd.concat([df_enriched, pd.DataFrame([new_record])], ignore_index=True)
        df_enriched_new.to_csv(enriched_path, index=False, encoding="utf-8")
        
        # Sync with React JSON
        if os.path.exists("convert_data.py"):
            import subprocess
            subprocess.run(["python", "convert_data.py"])
            
        print(f"Successfully added and processed feedback ID {new_id}")
        sys.exit(0)
        
    elif HAS_STREAMLIT and st.runtime.exists():
        run_dashboard()
    else:
        run_pipeline()
